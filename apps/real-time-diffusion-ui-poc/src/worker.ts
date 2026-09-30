/**
 * The paint worker (docs/REAL_TIME_DIFFUSION_UI.md §7): draws each ordered
 * frame's guide from the page's box tree, sends it to the renderer over the
 * channel, decodes the keyframe and hands the bitmap to the main thread. It
 * keeps the paintings it made, so a patch is laid over its base here and the
 * whole frame goes back (docs/RTD_ENGINES.md §8a).
 */

import type { Laid } from './layout';
import { drawGuide, type SheetFactory } from './paint';
import { openFrameChannel, type FrameChannel } from './runtime/channel';
import { browserMeasurer } from './runtime/measure';
import type {
  FromPainter,
  PainterInit,
  PainterOrder,
  PainterOverlay,
  ToPainter,
} from './runtime/painter';
import type { Patch } from './runtime/damage';
import { RUNTIME } from './runtime/limits';
import { cached, type Direction, type Measurer } from './text';
import { fontFaces, paperInk } from './tokens';

// A module worker: the DOM lib types the global as a Window, so the worker scope is named here.
declare const self: Worker & { readonly fonts: FontFaceSet };

const send = (message: FromPainter, transfer: Transferable[] = []) => {
  self.postMessage(message, transfer);
};

let measurer: Measurer | null = null;
let direction: Direction = 'rtl';
let zoom = 1;
let page: { laid: Laid; overlays: readonly PainterOverlay[]; generation: number } | null = null;
let channel: FrameChannel | null = null;
let pictures: ReadonlyMap<string, ImageBitmap> = new Map();
const inFlight = new Map<string, PainterOrder>();

/** A painting as the worker keeps it: the renderer's keyframe, or a patch of one laid over its base. */
type Painting =
  | { readonly jpeg: Blob }
  | { readonly base: Painting; readonly jpeg: Blob; readonly patch: Patch };
/**
 * By key, least recently made first. Twice what the presenter can hold: a
 * base is kept while the frame it underlies stays on screen, and one not
 * here is painted whole.
 */
const paintings = new Map<string, Painting>();
const keep = (key: string, painting: Painting) => {
  paintings.delete(key);
  paintings.set(key, painting);
  for (const old of paintings.keys()) {
    if (paintings.size <= 2 * RUNTIME.present.layersMax) break;
    paintings.delete(old);
  }
};

/**
 * Draws a painting at the frame's origin: its base, then the patch over it,
 * weighted from none at a blending edge to whole a feather in - a convex
 * blend of the two keyframes, bare paper under the ramp.
 */
async function drawPainting(
  context: OffscreenCanvasRenderingContext2D,
  painting: Painting
): Promise<void> {
  if ('base' in painting) await drawPainting(context, painting.base);
  const bitmap = await createImageBitmap(painting.jpeg);
  if (!('base' in painting)) {
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return;
  }
  const { rect, feathers } = painting.patch;
  const layer = new OffscreenCanvas(rect.width, rect.height);
  const sheet = layer.getContext('2d');
  if (!sheet) throw new Error('2D canvas is unavailable');
  sheet.drawImage(bitmap, 0, 0);
  bitmap.close();
  sheet.globalCompositeOperation = 'destination-in';
  // Each blending edge's ramp multiplies the patch's weight: none at the edge, whole a feather in.
  const ramp = (x0: number, y0: number, x1: number, y1: number) => {
    const gradient = sheet.createLinearGradient(x0, y0, x1, y1);
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(1, 'rgba(0,0,0,1)');
    sheet.fillStyle = gradient;
    sheet.fillRect(0, 0, rect.width, rect.height);
  };
  if (feathers.left > 0) ramp(0, 0, feathers.left, 0);
  if (feathers.right > 0) ramp(rect.width, 0, rect.width - feathers.right, 0);
  if (feathers.top > 0) ramp(0, 0, 0, feathers.top);
  if (feathers.bottom > 0) ramp(0, rect.height, 0, rect.height - feathers.bottom);
  context.drawImage(layer, rect.x, rect.y);
}

/** A painting as the bitmap the main thread uploads: the keyframe decoded, a patch laid over its base. */
async function bitmapOf(painting: Painting, width: number, height: number): Promise<ImageBitmap> {
  if (!('base' in painting)) return createImageBitmap(painting.jpeg);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  await drawPainting(context, painting);
  return canvas.transferToImageBitmap();
}

async function loadFonts(fonts: PainterInit['fonts']): Promise<void> {
  for (const face of fontFaces(fonts)) self.fonts.add(await face.load());
}

async function init(message: PainterInit): Promise<void> {
  await loadFonts(message.fonts);
  measurer = cached(browserMeasurer());
  direction = message.direction;
  zoom = message.zoom;
  channel = openFrameChannel({
    url: message.service,
    onIdle: () => {
      if (inFlight.size === 0) send({ type: 'ready' });
    },
    onFailed: (key) => {
      inFlight.delete(key);
      send({ type: 'failed', key });
    },
    onFrame: (key, jpeg) => {
      const order = inFlight.get(key);
      inFlight.delete(key);
      if (!order) return;
      const blob = new Blob([jpeg as BlobPart], { type: 'image/jpeg' });
      const base = order.patch ? paintings.get(order.patch.base) : undefined;
      if (order.patch && !base) {
        send({ type: 'failed', key });
        return;
      }
      const painting: Painting =
        order.patch && base ? { base, jpeg: blob, patch: order.patch.patch } : { jpeg: blob };
      keep(key, painting);
      void bitmapOf(painting, order.frame.paint.width, order.frame.paint.height)
        .then((bitmap) => {
          send({ type: 'frame', key, generation: order.generation, bitmap }, [bitmap]);
        })
        .catch(() => {
          send({ type: 'failed', key });
        });
    },
  });
}

/** A scratch sheet for a knockout: transparent, drawable onto the guide. */
const scratchSheet: SheetFactory = (width, height) => {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  return { context, image: canvas };
};

async function paint(order: PainterOrder): Promise<void> {
  if (!page || !measurer || !channel || page.generation !== order.generation) {
    send({ type: 'failed', key: order.frame.key });
    return;
  }
  if (order.patch && !paintings.has(order.patch.base)) {
    send({ type: 'failed', key: order.frame.key });
    return;
  }
  const { space, section } = order.frame;
  // A patch sketches only its own rect, at the frame's scale (a patched frame is painted at its own).
  const patched = order.patch?.patch.rect;
  const rect = patched
    ? {
        x: order.frame.rect.x + patched.x,
        y: order.frame.rect.y + patched.y,
        width: patched.width,
        height: patched.height,
      }
    : order.frame.rect;
  const size = patched ? { width: patched.width, height: patched.height } : order.frame.paint;
  // An overlay root's frame is drawn from its own tree, in viewport space.
  const tree =
    space === 'viewport' ? page.overlays.find(({ id }) => id === section)?.laid : page.laid;
  if (!tree) {
    send({ type: 'failed', key: order.frame.key });
    return;
  }
  const sheet = new OffscreenCanvas(size.width, size.height);
  const context = sheet.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  // A frame at a lower scale: the sketch is drawn smaller than its rect.
  context.scale(size.width / rect.width, size.height / rect.height);
  drawGuide(
    context,
    tree,
    rect,
    {
      measurer,
      direction,
      zoom,
      sheet: scratchSheet,
      pictures,
      paperInk: paperInk(order.frame.surface),
    },
    order.state
  );
  const blob = await sheet.convertToBlob({ type: 'image/png' });
  const png = new Uint8Array(await blob.arrayBuffer());
  inFlight.set(order.frame.key, order);
  channel.send({
    scene: order.frame.key,
    style: order.style,
    palette: order.palette,
    size: [size.width, size.height],
    offset: [rect.x, rect.y],
    phase: order.phase,
    png,
    deadlineMs: order.deadlineMs,
  });
}

self.onmessage = ({ data }: MessageEvent<ToPainter>) => {
  switch (data.type) {
    case 'init':
      void init(data).catch((error: unknown) => {
        console.error('[rtd worker]', error);
      });
      break;
    case 'page':
      page = { laid: data.laid, overlays: data.overlays, generation: data.generation };
      break;
    case 'pictures':
      pictures = data.pictures;
      break;
    case 'order':
      void paint(data).catch(() => {
        send({ type: 'failed', key: data.frame.key });
      });
      break;
    case 'alias': {
      const painting = paintings.get(data.from);
      if (painting) keep(data.to, painting);
      break;
    }
  }
};
