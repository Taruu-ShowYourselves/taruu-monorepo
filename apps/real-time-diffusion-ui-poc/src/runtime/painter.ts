/**
 * The painter (docs/REAL_TIME_DIFFUSION_UI.md §7): guide painting, the
 * channel to the renderer and keyframe decoding, in a Worker, so a frame's
 * sketch and encode never take the main thread past the frame gap. The main
 * thread hands it the page's box tree and orders frames; keyframes come back
 * as ImageBitmaps, transferred.
 */

import type { Laid } from '../layout';
import type { Direction } from '../text';
import type { FontFile, PrintPalette } from '../tokens';
import type { GuideState } from '../paint/guide';
import type { Patch } from './damage';
import type { PlannedFrame } from './frames';

export interface PainterInit {
  readonly type: 'init';
  readonly service: string;
  readonly fonts: Readonly<Record<FontFile, string>>;
  readonly direction: Direction;
  readonly zoom: number;
}

/** An overlay root's tree, laid out in viewport model px (§13.6). */
export interface PainterOverlay {
  readonly id: string;
  readonly laid: Laid;
}

export interface PainterPage {
  readonly type: 'page';
  readonly laid: Laid;
  readonly overlays: readonly PainterOverlay[];
  readonly generation: number;
}

export interface PainterOrder {
  readonly type: 'order';
  readonly frame: PlannedFrame;
  readonly style: string;
  /** What the frame prints with: its surface's paper, the ink, the red. */
  readonly palette: PrintPalette;
  readonly phase: number;
  /** The hovered choice the sketch prints, for a variant (§13.5). */
  readonly state: GuideState;
  /** Whether the keyframe is printed line-only through the separation (§13.2a); else shown as painted. */
  readonly print: boolean;
  readonly deadlineMs: number;
  readonly generation: number;
  /**
   * A patch over a painting the worker holds (docs/RTD_ENGINES.md §8a): only
   * the patch's rect is sketched and painted, at the base's phase, then laid
   * over the base under its feather; the whole frame comes back.
   */
  readonly patch?: { readonly base: string; readonly patch: Patch };
}

/** A painting the worker holds, known under a new key too: its section changed nowhere it reaches. */
export interface PainterAlias {
  readonly type: 'alias';
  readonly from: string;
  readonly to: string;
}

/** The picture plates, once read (§13.7): bitmaps in the guide's ink, by source. */
export interface PainterPictures {
  readonly type: 'pictures';
  readonly pictures: ReadonlyMap<string, ImageBitmap>;
}

export type ToPainter = PainterInit | PainterPage | PainterOrder | PainterPictures | PainterAlias;

export type FromPainter =
  | { readonly type: 'ready' }
  | { readonly type: 'idle' }
  | {
      readonly type: 'frame';
      readonly key: string;
      readonly generation: number;
      readonly bitmap: ImageBitmap;
    }
  | { readonly type: 'failed'; readonly key: string };

export interface Painter {
  /** Ready, nothing in flight. */
  idle(): boolean;
  page(laid: Laid, overlays: readonly PainterOverlay[], generation: number): void;
  order(order: Omit<PainterOrder, 'type'>): void;
  alias(from: string, to: string): void;
  pictures(pictures: ReadonlyMap<string, ImageBitmap>): void;
}

export interface PainterOptions {
  readonly url: string;
  readonly init: Omit<PainterInit, 'type'>;
  /** The picture plates read at boot, handed to the worker after its init. */
  readonly pictures?: ReadonlyMap<string, ImageBitmap>;
  readonly onFrame: (key: string, generation: number, bitmap: ImageBitmap) => void;
  readonly onFailed: (key: string) => void;
  readonly onIdle: () => void;
}

export function startPainter({
  url,
  init,
  pictures,
  onFrame,
  onFailed,
  onIdle,
}: PainterOptions): Painter {
  const worker = new Worker(url, { type: 'module' });
  let ready = false;
  let busy = false;
  worker.onmessage = ({ data }: MessageEvent<FromPainter>) => {
    switch (data.type) {
      case 'ready':
        ready = true;
        onIdle();
        break;
      case 'idle':
        busy = false;
        onIdle();
        break;
      case 'frame':
        busy = false;
        onFrame(data.key, data.generation, data.bitmap);
        onIdle();
        break;
      case 'failed':
        busy = false;
        onFailed(data.key);
        onIdle();
        break;
    }
  };
  worker.postMessage({ type: 'init', ...init } satisfies PainterInit);
  const send = {
    pictures(plates: ReadonlyMap<string, ImageBitmap>) {
      worker.postMessage({ type: 'pictures', pictures: plates } satisfies PainterPictures, [
        ...plates.values(),
      ]);
    },
  };
  if (pictures && pictures.size > 0) send.pictures(pictures);
  return {
    ...send,
    idle: () => ready && !busy,
    page(laid, overlays, generation) {
      worker.postMessage({ type: 'page', laid, overlays, generation } satisfies PainterPage);
    },
    order(order) {
      busy = true;
      worker.postMessage({ type: 'order', ...order } satisfies PainterOrder);
    },
    alias(from, to) {
      worker.postMessage({ type: 'alias', from, to } satisfies PainterAlias);
    },
  };
}
