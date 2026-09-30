/**
 * The patch bench (docs/RTD_ENGINES.md §8a): does a small frame painted at
 * its offset agree with the whole frame it lies over, and how fast is it?
 *
 * It captures the app's own render requests through a pass-through socket
 * (the page is pointed at it, its CSP widened to it), then asks the renderer
 * for each captured frame twice and for patches cut from the same guide at
 * their offsets, and reports the time of each and how far a patch's
 * luminance departs from the frame's, by distance from the patch's edge,
 * beside two bare crops of the frame's own paper. Image work runs in the
 * browser, as the e2e helpers do it.
 *
 *   ZERO_DOM_DIFFUSION_URL=ws://127.0.0.1:8790/ws node scripts/patch-bench.mjs
 *
 * PATCHES: `w x h @ x,y` list within each frame, `;`-separated.
 * FRAMES: how many captured frames to measure (the first of each material first).
 * MARGIN: the context painted around a patch and cropped back, px on the latent grid.
 */

import { chromium } from '@playwright/test';
import WebSocket, { WebSocketServer } from 'ws';

const SERVICE = process.env.ZERO_DOM_DIFFUSION_URL ?? 'ws://127.0.0.1:8790/ws';
const PAGE = process.env.RTD_URL ?? 'http://localhost:3200/zero';
const PATCHES = (
  process.env.PATCHES ?? '256x128@64,64;256x128@64,64;512x256@600,1200;1024x512@96,96'
)
  .split(';')
  .map((spec) => {
    const [size, at] = spec.split('@');
    const [w, h] = size.split('x').map(Number);
    const [x, y] = at.split(',').map(Number);
    return { x, y, w, h };
  });
const FRAMES = Number(process.env.FRAMES ?? 2);
const MARGIN = Number(process.env.MARGIN ?? 64);
const BANDS = [0, 8, 16, 32, 64, 128, Infinity];
const origin = new URL(PAGE).origin;

const pack = (header, payload) => {
  const json = Buffer.from(JSON.stringify(header));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(json.length);
  return Buffer.concat([length, json, payload]);
};
const unpack = (message) => {
  const bytes = Buffer.from(message);
  const length = bytes.readUInt32BE(0);
  return {
    header: JSON.parse(bytes.subarray(4, 4 + length).toString('utf8')),
    payload: bytes.subarray(4 + length),
  };
};

// Capture: every render request the page makes, passed through unchanged.
const captured = [];
const proxy = new WebSocketServer({ port: 0, host: '127.0.0.1' });
await new Promise((resolve) => proxy.once('listening', resolve));
proxy.on('connection', (client) => {
  const upstream = new WebSocket(SERVICE, { origin });
  const waiting = [];
  upstream.on('open', () => waiting.splice(0).forEach((message) => upstream.send(message)));
  client.on('message', (message) => {
    const { header, payload } = unpack(message);
    if (header.type === 'render') captured.push({ header, guide: payload });
    if (upstream.readyState === WebSocket.OPEN) upstream.send(message);
    else waiting.push(message);
  });
  upstream.on('message', (message) => client.send(message));
  client.on('close', () => upstream.close());
});
const proxied = `ws://127.0.0.1:${proxy.address().port}/ws`;

const browser = await chromium.launch({ channel: 'chrome', headless: false });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.route(/\/zero$/, async (route) => {
  const response = await route.fetch();
  const body = (await response.text()).replace(
    /service=[^&"]+/,
    `service=${encodeURIComponent(proxied)}`
  );
  const headers = { ...response.headers() };
  headers['content-security-policy'] = (headers['content-security-policy'] ?? '').replace(
    /connect-src 'self' [^;]+/,
    `connect-src 'self' ${proxied.replace('/ws', '')}`
  );
  await route.fulfill({ response, body, headers });
});
await page.goto(PAGE);
await page.waitForFunction((wanted) => (globalThis.__rtd?.keyframes ?? 0) >= wanted, FRAMES + 3, {
  timeout: 180_000,
});
const workbench = await browser.newPage();
// The page stops asking before the bench does: the renderer paints one request at a time.
await page.close();
for (const client of proxy.clients) client.terminate();
proxy.close();
await new Promise((resolve) => setTimeout(resolve, 3000));

// Measure: straight to the service, one request at a time.
const socket = new WebSocket(SERVICE, { origin });
await new Promise((resolve) => socket.once('open', resolve));
let revision = 1 << 20;
const ask = (header, png) =>
  new Promise((resolve, reject) => {
    const of = ++revision;
    const started = performance.now();
    const answer = (message) => {
      const reply = unpack(message);
      if (reply.header.revision !== of) return;
      socket.off('message', answer);
      if (reply.header.type === 'frame')
        resolve({ jpeg: reply.payload, ms: performance.now() - started });
      else reject(new Error(JSON.stringify(reply.header)));
    };
    socket.on('message', answer);
    socket.send(pack({ ...header, revision: of }, png));
  });
const b64 = (bytes) => bytes.toString('base64');
const cropPng = (png, rect) =>
  workbench.evaluate(
    async ({ data, rect: { x, y, w, h } }) => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${data}`)).blob()
      );
      const canvas = new OffscreenCanvas(w, h);
      canvas.getContext('2d').drawImage(bitmap, -x, -y);
      const blob = await canvas.convertToBlob({ type: 'image/png' });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let text = '';
      for (const byte of bytes) text += String.fromCharCode(byte);
      return btoa(text);
    },
    { data: b64(png), rect }
  );
const departure = (frameJpeg, patchJpeg, rect, bands, inset = { x: 0, y: 0 }) =>
  workbench.evaluate(
    async ({ frame, patch, rect: { x, y, w, h }, bands, inset }) => {
      const pixels = async (data, left, top) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/jpeg;base64,${data}`)).blob()
        );
        const canvas = new OffscreenCanvas(w, h);
        const context = canvas.getContext('2d');
        context.drawImage(bitmap, -left, -top);
        return context.getImageData(0, 0, w, h).data;
      };
      const [a, b] = await Promise.all([pixels(frame, x, y), pixels(patch, inset.x, inset.y)]);
      const lum = (d, i) => (d[i] + d[i + 1] + d[i + 2]) / 3;
      const sums = bands.slice(1).map(() => ({ sum: 0, count: 0 }));
      for (let row = 0; row < h; row += 1) {
        for (let column = 0; column < w; column += 1) {
          const edge = Math.min(column, row, w - 1 - column, h - 1 - row);
          const band = bands.findIndex((from, k) => edge >= from && edge < (bands[k + 1] ?? 1e9));
          const i = (row * w + column) * 4;
          sums[band].sum += Math.abs(lum(a, i) - lum(b, i));
          sums[band].count += 1;
        }
      }
      return sums.map(({ sum, count }) => (count ? sum / count : null));
    },
    {
      frame: b64(frameJpeg),
      patch: b64(patchJpeg),
      rect,
      bands: bands.map((v) => (v === Infinity ? 1e9 : v)),
      inset,
    }
  );

const byMaterial = new Map();
for (const request of captured) {
  const material = request.header.scene.split(':')[1];
  if (request.header.scene.startsWith('overlay:') || byMaterial.has(material)) continue;
  byMaterial.set(material, request);
}
const chosen = [
  ...byMaterial.values(),
  ...captured.filter((r) => !r.header.scene.startsWith('overlay:')),
]
  .filter((request, at, all) => all.indexOf(request) === at)
  .slice(0, FRAMES);

for (const { header, guide } of chosen) {
  const [width, height] = header.size;
  const first = await ask(header, guide);
  const again = await ask(header, guide);
  const repeat = await departure(first.jpeg, again.jpeg, { x: 0, y: 0, w: width, h: height }, [
    0,
    Infinity,
  ]);
  console.log(
    `\n${header.scene}  ${width}x${height}: ${first.ms.toFixed(0)} ms, again ${again.ms.toFixed(0)} ms; repeat |dL| ${repeat[0].toFixed(3)}`
  );
  // A patch as the plan paints it, and with a margin of context painted
  // around it and cropped back.
  for (const rect of PATCHES) {
    if (rect.x + rect.w > width || rect.y + rect.h > height) continue;
    for (const [name, margin] of [
      ['as planned', 0],
      [`${MARGIN} px context`, MARGIN],
    ]) {
      const x = Math.max(0, rect.x - margin);
      const y = Math.max(0, rect.y - margin);
      const grown = {
        x,
        y,
        w: Math.min(width, rect.x + rect.w + margin) - x,
        h: Math.min(height, rect.y + rect.h + margin) - y,
      };
      const png = Buffer.from(await cropPng(guide, grown), 'base64');
      const patch = await ask(
        {
          ...header,
          size: [grown.w, grown.h],
          offset: [header.offset[0] + grown.x, header.offset[1] + grown.y],
          scene: `${header.scene}:p=${grown.x},${grown.y},${grown.w},${grown.h}`,
        },
        png
      );
      const bands = await departure(first.jpeg, patch.jpeg, rect, BANDS, {
        x: rect.x - grown.x,
        y: rect.y - grown.y,
      });
      const cells = bands
        .map((value, k) =>
          value === null ? null : `[${BANDS[k]}, ${BANDS[k + 1]}) ${value.toFixed(1)}`
        )
        .filter(Boolean)
        .join('  ');
      console.log(
        `  patch ${rect.w}x${rect.h} @${rect.x},${rect.y}, ${name}: ${patch.ms.toFixed(0)} ms; |dL| ${cells}`
      );
    }
  }
}
socket.close();
await browser.close();
