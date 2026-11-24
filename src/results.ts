export interface ModeScore {
  found: number;
  correct: number;
  incorrect: number;
  latencyMs: number;
  perCallMs: number[];
  outgoingRequests: number; // real network requests during extraction — must be 0
  localFetches: number; // data:/blob: decoded in-browser
}

export interface ResultRow {
  photo: string;
  groundTruth: 'exif' | 'manual' | 'none';
  full?: ModeScore;
  tiles?: ModeScore;
  missed: string;
  attacker?: {
    grounding: string;
    model: string;
    thinking: string;
    precision: string;
    radiusMeters: number | null;
    distanceM: number | null; // only computed when the photo has EXIF GPS
    latencyMs: number;
    cluesSent: number;
  };
}

const fmt = (s?: ModeScore) => (s ? `${s.found} (✓${s.correct} ✗${s.incorrect})` : '—');
const ms = (n?: number) => (n === undefined ? '—' : `${(n / 1000).toFixed(1)}s`);

export function buildMarkdownTable(rows: ResultRow[]): string {
  const head =
    '| Photo | Truth | Clues full (✓/✗) | Clues tiles (✓/✗) | Missed | Attacker precision | Distance error | Latency full | Latency tiles | Latency attacker | Net reqs |\n' +
    '|---|---|---|---|---|---|---|---|---|---|---|';
  const body = rows.map((r) =>
    [
      r.photo,
      r.groundTruth ?? 'none',
      fmt(r.full),
      fmt(r.tiles),
      r.missed || '—',
      r.attacker ? `${r.attacker.precision} (${r.attacker.grounding})` : '—',
      r.attacker?.distanceM != null ? `${r.attacker.distanceM.toLocaleString('en-US')} m` : '—',
      ms(r.full?.latencyMs),
      ms(r.tiles?.latencyMs),
      ms(r.attacker?.latencyMs),
      `${(r.full?.outgoingRequests ?? 0) + (r.tiles?.outgoingRequests ?? 0)}`,
    ].join(' | '),
  );
  return [head, ...body.map((b) => `| ${b} |`)].join('\n');
}
