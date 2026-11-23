import exifr from 'exifr';

export interface Gps {
  lat: number;
  lng: number;
}

/** Reads EXIF GPS locally. Never sent anywhere. */
export async function readGps(file: File): Promise<Gps | null> {
  try {
    const g = await exifr.gps(file);
    if (g && Number.isFinite(g.latitude) && Number.isFinite(g.longitude)) {
      return { lat: g.latitude, lng: g.longitude };
    }
  } catch {
    /* no EXIF */
  }
  return null;
}
