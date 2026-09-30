/**
 * The live texture (docs/REAL_TIME_DIFFUSION_UI.md §13.2a): the model's
 * texture of the viewport as it stands, asked again as soon as the last one
 * lands - the site's `texture` request, on a connection of its own - so the
 * live print's dot fields churn at the model's rate. Each texture is kept
 * with the document rect it was asked of; the newest two crossfade over the
 * stream's own interval. Under reduced motion one is asked only when the
 * viewport has moved off the last, at a still phase.
 */

import { LIVE_PERIOD_S, type Screen } from '@sync/print/screen';
import type { Rect } from '../layout';
import { openFrameChannel } from './channel';
import type { ShownTexture } from './riso';

/** How the stream runs this frame: asking back to back, only when moved, or not at all. */
export type StreamMode = 'live' | 'still' | 'off';

export interface TextureStreamOptions {
  readonly url: string;
  /** The composite downsampled to `width` across, rows top first. */
  readonly sample: (
    width: number
  ) => Promise<{ rgba: Uint8Array; width: number; height: number } | null>;
  /** Hands a landed texture to the presenter's slot. */
  readonly upload: (slot: 0 | 1, bitmap: ImageBitmap) => void;
}

export interface TextureStream {
  /** Asks for the next texture when the channel is free and the mode wants one. */
  pump(mode: StreamMode, screen: Screen | null, style: string, viewport: Rect, now: number): void;
  /** The textures held, newest first, and the newest's share of their crossfade at `now`. */
  shown(now: number): { readonly textures: readonly ShownTexture[]; readonly mix: number };
  /** Forgets the textures: a look without a live print shows none. */
  clear(): void;
  /** Textures landed so far. */
  readonly landed: () => number;
}

interface Held extends ShownTexture {
  readonly at: number;
}

/** Unanswered past this, a texture is given up and the next asked: the model's own rate is far under it. */
const TEXTURE_DEADLINE_MS = 2000;
/** JPEG's quality for the page sent: the service reads a model-width frame's lightness. */
const JPEG_QUALITY = 0.9;

const sameRect = (a: Rect, b: Rect) =>
  a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

export function startTextureStream({ url, sample, upload }: TextureStreamOptions): TextureStream {
  let held: Held[] = [];
  let asked: { rect: Rect; generation: number } | null = null;
  let generation = 0;
  let landed = 0;
  let encoding = false;

  const channel = openFrameChannel({
    url,
    onIdle: () => undefined,
    onFailed: () => {
      asked = null;
    },
    onFrame: (_scene, png) => {
      const request = asked;
      asked = null;
      if (request?.generation !== generation) return;
      void createImageBitmap(new Blob([png as BlobPart], { type: 'image/png' })).then((bitmap) => {
        if (request.generation !== generation) {
          bitmap.close();
          return;
        }
        const slot: 0 | 1 = held[0]?.slot === 0 ? 1 : 0;
        upload(slot, bitmap);
        bitmap.close();
        held = [{ slot, rect: request.rect, at: performance.now() }, ...held].slice(0, 2);
        landed += 1;
      });
    },
  });

  return {
    pump(mode, screen, style, viewport, now) {
      const terms = screen?.texture;
      if (mode === 'off' || !terms || asked || encoding || !channel.idle()) return;
      if (mode === 'still' && held[0] && sameRect(held[0].rect, viewport)) return;
      encoding = true;
      const request = { rect: viewport, generation };
      void sample(terms.width)
        .then((page) => {
          if (!page) throw new Error('nothing composed yet');
          const canvas = new OffscreenCanvas(page.width, page.height);
          const context = canvas.getContext('2d');
          if (!context) throw new Error('2D canvas is unavailable');
          context.putImageData(
            new ImageData(new Uint8ClampedArray(page.rgba), page.width, page.height),
            0,
            0
          );
          return canvas.convertToBlob({ type: 'image/jpeg', quality: JPEG_QUALITY });
        })
        .then((blob) => blob.arrayBuffer())
        .then((bytes) => {
          encoding = false;
          if (request.generation !== generation || !channel.idle()) return;
          asked = request;
          channel.ask({
            scene: `texture@${String(now)}`,
            header: {
              type: 'texture',
              style,
              phase: mode === 'live' ? now / 1000 / LIVE_PERIOD_S : 0,
              contract: terms.contract,
            },
            payload: new Uint8Array(bytes),
            deadlineMs: TEXTURE_DEADLINE_MS,
          });
        })
        .catch(() => {
          encoding = false;
        });
    },
    shown(now) {
      const [newest, older] = held;
      if (!newest) return { textures: [], mix: 1 };
      if (!older) return { textures: [newest], mix: 1 };
      const interval = Math.max(1, newest.at - older.at);
      return { textures: [newest, older], mix: Math.min(1, Math.max(0, (now - newest.at) / interval)) };
    },
    clear() {
      generation += 1;
      held = [];
      asked = null;
    },
    landed: () => landed,
  };
}
