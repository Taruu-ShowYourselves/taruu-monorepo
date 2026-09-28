/**
 * The paint worker (docs/REAL_TIME_DIFFUSION_UI.md §7): draws each ordered
 * frame's guide from the page's box tree, sends it to the renderer over the
 * channel, decodes the keyframe and hands the bitmap to the main thread.
 */

import type { Laid } from './layout';
import { drawGuide } from './paint';
import { openFrameChannel, type FrameChannel } from './runtime/channel';
import { browserMeasurer } from './runtime/measure';
import type { FromPainter, PainterInit, PainterOrder, ToPainter } from './runtime/painter';
import { cached, type Direction, type Measurer } from './text';
import { press } from './tokens';

// A module worker: the DOM lib types the global as a Window, so the worker scope is named here.
declare const self: Worker & { readonly fonts: FontFaceSet };

const send = (message: FromPainter, transfer: Transferable[] = []) => {
  self.postMessage(message, transfer);
};

let measurer: Measurer | null = null;
let direction: Direction = 'rtl';
let zoom = 1;
let page: { laid: Laid; generation: number } | null = null;
let channel: FrameChannel | null = null;
const inFlight = new Map<string, PainterOrder>();

async function loadFonts(fonts: PainterInit['fonts']): Promise<void> {
  const faces = [
    new FontFace(press.fonts.display, `url(${fonts.heebo})`, { weight: '100 900' }),
    new FontFace(press.fonts.body, `url(${fonts.assistant})`, { weight: '200 800' }),
  ];
  for (const face of faces) self.fonts.add(await face.load());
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

async function paint(order: PainterOrder): Promise<void> {
  if (!page || !measurer || !channel || page.generation !== order.generation) {
    send({ type: 'failed', key: order.frame.key });
    return;
  }
  const { rect } = order.frame;
  const sheet = new OffscreenCanvas(rect.width, rect.height);
  const context = sheet.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  drawGuide(context, page.laid, rect, { measurer, direction, zoom });
  const blob = await sheet.convertToBlob({ type: 'image/png' });
  const png = new Uint8Array(await blob.arrayBuffer());
  inFlight.set(order.frame.key, order);
  channel.send({
    scene: order.frame.key,
    style: order.style,
    size: [rect.width, rect.height],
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
      page = { laid: data.laid, generation: data.generation };
      break;
    case 'order':
      void paint(data).catch(() => {
        send({ type: 'failed', key: data.frame.key });
      });
      break;
  }
};
