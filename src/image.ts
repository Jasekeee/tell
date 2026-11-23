/**
 * Local image normalisation. Gemini Nano on-device accepts only JPEG/PNG inline
 * data, so every photo is decoded and re-encoded as JPEG on a canvas here.
 */
export interface ImagePart {
  label: string; // "full" or "tile r0c1" etc.
  base64: string; // JPEG, no data: prefix
  width: number;
  height: number;
}

const MAX_EDGE = 1024;

async function decode(file: File): Promise<ImageBitmap> {
  try {
    // imageOrientation "from-image" applies EXIF rotation.
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(
      `This browser can't decode "${file.name}" (${file.type || 'unknown type'}). Export it as JPEG and try again.`,
    );
  }
}

function encode(
  bmp: ImageBitmap,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  label: string,
): ImagePart {
  const scale = Math.min(1, MAX_EDGE / Math.max(sw, sh));
  const w = Math.round(sw * scale);
  const h = Math.round(sh * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return { label, base64: dataUrl.slice(dataUrl.indexOf(',') + 1), width: w, height: h };
}

export async function fullImage(file: File): Promise<ImagePart> {
  const bmp = await decode(file);
  try {
    return encode(bmp, 0, 0, bmp.width, bmp.height, 'full');
  } finally {
    bmp.close();
  }
}

/** 2x2 crops cut from the ORIGINAL resolution, so small text gets ~4x the pixels. */
export async function tiles2x2(file: File): Promise<ImagePart[]> {
  const bmp = await decode(file);
  try {
    const tw = bmp.width / 2;
    const th = bmp.height / 2;
    const out: ImagePart[] = [];
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        out.push(encode(bmp, c * tw, r * th, tw, th, `tile r${r}c${c}`));
      }
    }
    return out;
  } finally {
    bmp.close();
  }
}
