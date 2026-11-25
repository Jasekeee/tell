import type { Gps } from '../exif';

export interface Sample {
  id: string;
  src: string;
  title: string;
  blurb: string;
  alt: string;
  credit: string;
  /** Public camera location of a public photo, used as its ground truth. Never user data. */
  gps: Gps | null;
}

export const SAMPLES: Sample[] = [
  {
    id: 'door',
    src: '/samples/front-door.jpg',
    title: 'First day of school',
    blurb: 'A front door, a house number, a school bag. Tap to check it.',
    alt: 'Illustration: a teal front door numbered 27, a Larkspur Lane street plate, and a yellow school backpack with a St Aldwyn’s Primary crest on the step',
    credit: 'Sample illustration made for Tell. The house, street and school are fictional.',
    gps: null,
  },
  {
    id: 'e02',
    src: '/samples/zlin-street-sign.jpg',
    title: 'Street corner, Zlín',
    blurb: 'A real public photo with a known camera location.',
    alt: 'Street sign reading Třída Tomáše Bati, Zlín-město, and a yellow house number plate 32 on a stone wall',
    credit: 'Photo: “Zlín, třída Tomáše Bati, název ulice a orientační číslo” by ŠJů, CC BY 4.0, Wikimedia Commons. Its camera location is public on Commons.',
    gps: { lat: 49.2254956, lng: 17.6690283 },
  },
];
