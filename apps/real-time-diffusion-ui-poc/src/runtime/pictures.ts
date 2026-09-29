/**
 * Reading the picture plates (docs/REAL_TIME_DIFFUSION_UI.md §13.7, bench30):
 * the site's illustrations fetched once at boot and turned into the guide's
 * ink - a bitmap whose green channel is the picture's lightness and whose red
 * and blue are full, so multiplied onto the guide it clears the glyph
 * channel by the picture's darkness. Sized to the widest plate the page
 * prints; a read that fails leaves its plate out (it prints as a hatch block).
 */

/** ITU-R BT.601 luma, as PIL's `L` conversion weighs it - what bench30 measured with. */
const LUMA_601 = { r: 0.299, g: 0.587, b: 0.114 } as const;
const CHANNELS = 4;
const FULL = 255;

/** A picture as the guide's ink: R and B full, G its luma. */
export function toGuideInk(pixels: Uint8ClampedArray): void {
  for (let at = 0; at < pixels.length; at += CHANNELS) {
    const r = pixels[at] ?? 0;
    const g = pixels[at + 1] ?? 0;
    const b = pixels[at + 2] ?? 0;
    pixels[at] = FULL;
    pixels[at + 1] = Math.round(LUMA_601.r * r + LUMA_601.g * g + LUMA_601.b * b);
    pixels[at + 2] = FULL;
    pixels[at + 3] = FULL;
  }
}

/** The bitmap's size at no more than `maxWidth` wide, its aspect kept. */
export const plateSize = (
  source: { readonly width: number; readonly height: number },
  maxWidth: number
): { readonly width: number; readonly height: number } => {
  const scale = Math.min(1, maxWidth / source.width);
  return {
    width: Math.max(1, Math.round(source.width * scale)),
    height: Math.max(1, Math.round(source.height * scale)),
  };
};

function asGuideInk(bitmap: ImageBitmap, maxWidth: number): ImageBitmap {
  const { width, height } = plateSize(bitmap, maxWidth);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  context.drawImage(bitmap, 0, 0, width, height);
  const image = context.getImageData(0, 0, width, height);
  toGuideInk(image.data);
  context.putImageData(image, 0, 0);
  bitmap.close();
  return canvas.transferToImageBitmap();
}

/** The plates at `srcs`, read on the page's origin; the ones that could not be read are left out. */
export async function readPictures(
  srcs: readonly string[],
  maxWidth: number,
  signal?: AbortSignal
): Promise<Map<string, ImageBitmap>> {
  const plates = await Promise.all(
    srcs.map(async (src): Promise<readonly [string, ImageBitmap] | null> => {
      try {
        const response = await fetch(src, signal ? { signal } : {});
        if (!response.ok) return null;
        const bitmap = await createImageBitmap(await response.blob());
        return [src, asGuideInk(bitmap, maxWidth)];
      } catch {
        return null;
      }
    })
  );
  return new Map(plates.filter((plate): plate is readonly [string, ImageBitmap] => plate !== null));
}
