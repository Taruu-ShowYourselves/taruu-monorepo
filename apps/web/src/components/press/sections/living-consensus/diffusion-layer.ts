/**
 * The generated frame's display: a canvas under the procedural ink that
 * crossfades each new frame in over the last (spec §15.6) - never a hard cut.
 */

import { DIFFUSION } from '@/lib/living-consensus/params';
import type { Viewport } from '@/lib/living-consensus/domain';

/** What fades out: a frame, or a still of a crossfade a newer frame interrupted. */
type Outgoing = ImageBitmap | OffscreenCanvas;

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * How one frame is drawn onto the canvas. By default it is stretched over the
 * whole canvas; a caller whose page moves under the frame (Site Diffusion's
 * motion compensation) places it itself, and `repaint` redraws it as it moves.
 * Drawing honours the context's alpha, so frames still crossfade.
 */
export type FrameDraw = (
  context: Context2D,
  image: Outgoing,
  width: number,
  height: number
) => void;

const stretch: FrameDraw = (context, image, width, height) =>
  context.drawImage(image, 0, 0, width, height);

const release = (image: Outgoing | null): void => {
  if (image instanceof ImageBitmap) image.close();
};

export class DiffusionLayer {
  /** @param fadeMs how long a new frame takes to fade in; the field's own by default. */
  constructor(private readonly fadeMs: number = DIFFUSION.crossfadeMs) {}

  private context: CanvasRenderingContext2D | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private previous: Outgoing | null = null;
  private current: ImageBitmap | null = null;
  private previousDraw: FrameDraw = stretch;
  private currentDraw: FrameDraw = stretch;
  private fadeStart = 0;
  private raf = 0;

  mount(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
  }

  resize(viewport: Viewport): void {
    if (!this.canvas) return;
    // The frame is a 640-px image: a backing store past 1x the field buys nothing.
    this.canvas.width = viewport.width;
    this.canvas.height = viewport.height;
    this.paint(this.progress(performance.now()));
  }

  /**
   * Fades `bitmap` in over what is on screen now. A frame that lands mid-fade
   * fades from the blend as it stands - a still of it - so the picture never
   * jumps. The layer owns every bitmap it is given and closes each it lets go.
   */
  show(bitmap: ImageBitmap, instant: boolean, draw: FrameDraw = stretch): void {
    const now = performance.now();
    const fading = this.previous !== null && this.progress(now) < 1;
    const outgoing = instant ? null : fading ? this.still(now) : this.current;
    release(this.previous);
    if (outgoing !== this.current) this.current?.close();
    // A still is already placed; a whole frame keeps the placement it was shown with.
    this.previousDraw = outgoing === this.current ? this.currentDraw : stretch;
    this.previous = outgoing;
    this.current = bitmap;
    this.currentDraw = draw;
    this.fadeStart = now;
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  /** Redraws what is on screen now - for a caller whose frames are placed against a moving page. */
  repaint(): void {
    this.paint(this.progress(performance.now()));
  }

  clear(): void {
    release(this.previous);
    this.current?.close();
    this.previous = null;
    this.current = null;
    this.previousDraw = stretch;
    this.currentDraw = stretch;
    this.context?.clearRect(0, 0, this.canvas?.width ?? 0, this.canvas?.height ?? 0);
  }

  destroy(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.clear();
    this.context = null;
    this.canvas = null;
  }

  private progress(time: number): number {
    return Math.min(1, Math.max(0, (time - this.fadeStart) / this.fadeMs));
  }

  private tick = (time: number) => {
    this.raf = 0;
    const t = this.progress(time);
    this.paint(t);
    if (t < 1) {
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    // The fade is over: the outgoing image will never be drawn again.
    release(this.previous);
    this.previous = null;
  };

  /** The blend at `time`, drawn once into a canvas of its own; null when nothing shows. */
  private still(time: number): OffscreenCanvas | null {
    const canvas = this.canvas;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return null;
    const still = new OffscreenCanvas(canvas.width, canvas.height);
    const context = still.getContext('2d');
    if (!context) return null;
    this.compose(context, still.width, still.height, this.progress(time));
    return still;
  }

  private paint(t: number): void {
    const context = this.context;
    const canvas = this.canvas;
    if (!context || !canvas) return;
    this.compose(context, canvas.width, canvas.height, t);
  }

  private compose(context: Context2D, width: number, height: number, t: number): void {
    context.clearRect(0, 0, width, height);
    if (this.previous && t < 1) {
      context.globalAlpha = 1;
      this.previousDraw(context, this.previous, width, height);
    }
    if (this.current) {
      context.globalAlpha = this.previous ? t : 1;
      this.currentDraw(context, this.current, width, height);
    }
    context.globalAlpha = 1;
  }
}
