/**
 * Hiding clues. Each hidden cell is painted with one flat neutral grey: no blur, no mosaic,
 * so nothing of the original colour or texture survives (a blurred blue blob still says
 * "blue street sign"). The canvas re-encode also drops every EXIF field, including GPS.
 */
import { GRID, cellRC } from './regions';

export const HIDDEN_FILL = '#5f6361'; // neutral grey, the same in both themes

export async function renderHidden(file: File, hidden: Set<number>, quality = 0.92): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(bmp, 0, 0);
    ctx.fillStyle = HIDDEN_FILL;
    for (const i of hidden) {
      const { row, col } = cellRC(i);
      // integer edges, overlapping by a pixel, so no seams of the original show between cells
      const x0 = Math.floor((col * bmp.width) / GRID), x1 = Math.ceil(((col + 1) * bmp.width) / GRID);
      const y0 = Math.floor((row * bmp.height) / GRID), y1 = Math.ceil(((row + 1) * bmp.height) / GRID);
      ctx.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2);
    }
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not save the image.'))), 'image/jpeg', quality));
  } finally {
    bmp.close();
  }
}

export async function hiddenFile(file: File, hidden: Set<number>): Promise<File> {
  const blob = await renderHidden(file, hidden);
  return new File([blob], 'tell-hidden.jpg', { type: 'image/jpeg' });
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
