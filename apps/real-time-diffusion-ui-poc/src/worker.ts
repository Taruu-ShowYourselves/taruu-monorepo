/**
 * The paint worker (docs/REAL_TIME_DIFFUSION_UI.md §7): draws each ordered
 * frame's guide from the page's box tree, sends it to the renderer over the
 * channel, decodes the keyframe and hands the bitmap to the main thread.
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
      void createImageBitmap(new Blob([jpeg as BlobPart], { type: 'image/jpeg' }))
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
  const { rect, paint: size, space, section } = order.frame;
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
  }
};
