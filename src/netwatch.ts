/**
 * Privacy proof for the spike: counts every outgoing fetch/XHR/beacon while a
 * "watch" window is open (e.g. during on-device extraction). Must be 0.
 * Dev localhost requests (Vite HMR) are ignored.
 */
let active = 0;
let seen: string[] = [];

function record(url: string | URL) {
  if (!active) return;
  const u = new URL(String(url), location.href);
  if (u.origin === location.origin) return;
  seen.push(u.origin + u.pathname);
}

let installed = false;
export function installNetWatch() {
  if (installed) return;
  installed = true;
  const origFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    record(input instanceof Request ? input.url : input);
    return origFetch(input, init);
  };
  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    record(url);
    // @ts-expect-error passthrough of overloaded signature
    return origOpen.call(this, method, url, ...rest);
  };
  const origBeacon = navigator.sendBeacon?.bind(navigator);
  if (origBeacon) {
    navigator.sendBeacon = (url, data) => {
      record(url);
      return origBeacon(url, data);
    };
  }
}

export async function watchNetwork<T>(fn: () => Promise<T>): Promise<{ value: T; requests: string[] }> {
  active++;
  const start = seen.length;
  try {
    const value = await fn();
    return { value, requests: seen.slice(start) };
  } finally {
    active--;
    if (!active) seen = [];
  }
}
