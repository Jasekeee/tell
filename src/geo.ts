/** Great-circle distance in meters between two WGS84 points (haversine). Runs locally only. */
export function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Parses a pasted location: "39.2715, -76.8299" or Wikimedia Commons style
 * "39° 16′ 17.4″ N, 76° 49′ 47.6″ W" (also accepts ' and " and missing seconds).
 */
export function parseLatLng(input: string): { lat: number; lng: number } | null {
  const s = input.trim();
  const dec = s.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (dec) return valid(Number(dec[1]), Number(dec[2]));
  const part = String.raw`(\d+(?:\.\d+)?)\s*°\s*(?:(\d+(?:\.\d+)?)\s*[′']\s*)?(?:(\d+(?:\.\d+)?)\s*[″"]\s*)?([NSEW])`;
  const dms = s.match(new RegExp(`^${part}\\s*,?\\s*${part}$`, 'i'));
  if (!dms) return null;
  const toDec = (d: string, m: string | undefined, sec: string | undefined, h: string) => {
    const v = Number(d) + Number(m ?? 0) / 60 + Number(sec ?? 0) / 3600;
    return /[SW]/i.test(h) ? -v : v;
  };
  const a = { v: toDec(dms[1], dms[2], dms[3], dms[4]), h: dms[4].toUpperCase() };
  const b = { v: toDec(dms[5], dms[6], dms[7], dms[8]), h: dms[8].toUpperCase() };
  const latFirst = 'NS'.includes(a.h) && 'EW'.includes(b.h);
  const lngFirst = 'EW'.includes(a.h) && 'NS'.includes(b.h);
  if (latFirst) return valid(a.v, b.v);
  if (lngFirst) return valid(b.v, a.v);
  return null;
}

function valid(lat: number, lng: number) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}
