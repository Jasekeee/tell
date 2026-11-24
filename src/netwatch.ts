/**
 * Privacy proof for the spike: records every fetch/XHR/beacon/WebSocket started while a "watch"
 * window is open (e.g. during on-device extraction).
 *
 * - `network`: http(s)/ws(s) to another origin. These really leave the browser and MUST be 0.
 * - `local`: data:/blob: URLs. These are resolved inside the browser and never touch the network.
 *   (The Firebase SDK itself does fetch("data:image/jpeg;base64,…") to turn the photo into an
 *   ImageBitmap for Chrome's on-device model.) They are logged as proof, not counted.
 *   Verified Nov 24: with the browser forced offline, a data: fetch still succeeds and https fails.
 * - Same-origin requests (Vite dev server/HMR on localhost) are ignored.
 */
export type RequestKind = 'network' | 'local';
export interface ObservedRequest {
  kind: RequestKind;
  api: 'fetch' | 'xhr' | 'beacon' | 'websocket';
  url: string; // summarised: never the full data: payload
}

let active = 0;
let seen: ObservedRequest[] = [];

export function classifyUrl(raw: string, baseHref: string): { kind: RequestKind | 'same-origin'; url: string } {
  let u: URL;
  try {
    u = new URL(raw, baseHref);
  } catch {
    return { kind: 'network', url: `unparseable: ${raw.slice(0, 80)}` };
  }
  if (u.protocol === 'data:') {
    const comma = raw.indexOf(',');
    const header = raw.slice(5, comma > 0 ? comma : 60); // e.g. "image/jpeg;base64"
    const kb = Math.round((raw.length - comma - 1) / 1024);
    return { kind: 'local', url: `data:${header} (${kb} KB, decoded in-browser)` };
  }
  if (u.protocol === 'blob:') return { kind: 'local', url: `blob: object URL (in-browser)` };
  if (u.origin === new URL(baseHref).origin) return { kind: 'same-origin', url: u.pathname };
  return { kind: 'network', url: u.origin + u.pathname };
}

function record(api: ObservedRequest['api'], url: string | URL) {
  if (!active) return;
  const c = classifyUrl(String(url), location.href);
  if (c.kind === 'same-origin') return;
  const entry: ObservedRequest = { kind: c.kind, api, url: c.url };
  seen.push(entry);
  console.info(`[netwatch] ${entry.kind.toUpperCase()} ${api}: ${entry.url}`);
}

let installed = false;
export function installNetWatch() {
  if (installed) return;
  installed = true;
  const origFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    record('fetch', input instanceof Request ? input.url : input);
    return origFetch(input, init);
  };
  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    record('xhr', url);
    // @ts-expect-error passthrough of overloaded signature
    return origOpen.call(this, method, url, ...rest);
  };
  const origBeacon = navigator.sendBeacon?.bind(navigator);
  if (origBeacon) {
    navigator.sendBeacon = (url, data) => {
      record('beacon', url);
      return origBeacon(url, data);
    };
  }
  const OrigWS = window.WebSocket;
  window.WebSocket = class extends OrigWS {
    constructor(url: string | URL, protocols?: string | string[]) {
      record('websocket', url);
      super(url, protocols);
    }
  };
}

export async function watchNetwork<T>(
  fn: () => Promise<T>,
): Promise<{ value: T; network: ObservedRequest[]; local: ObservedRequest[] }> {
  active++;
  const start = seen.length;
  try {
    const value = await fn();
    const mine = seen.slice(start);
    return { value, network: mine.filter((r) => r.kind === 'network'), local: mine.filter((r) => r.kind === 'local') };
  } finally {
    active--;
    if (!active) seen = [];
  }
}
