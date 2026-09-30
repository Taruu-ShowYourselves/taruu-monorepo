/**
 * The benches' way to the renderer (docs/RTD_ENGINES.md §8a): the wire's
 * framing, the app's own render requests captured through a pass-through
 * socket - the page pointed at it, its CSP widened to it - and a client that
 * asks the service one request at a time, straight.
 */

import { chromium } from '@playwright/test';
import WebSocket, { WebSocketServer } from 'ws';

export const SERVICE = process.env.ZERO_DOM_DIFFUSION_URL ?? 'ws://127.0.0.1:8790/ws';
export const PAGE = process.env.RTD_URL ?? 'http://localhost:3200/zero';
export const ORIGIN = new URL(PAGE).origin;

/** A message: its header's length, the header as JSON, the payload. */
export const pack = (header, payload) => {
  const json = Buffer.from(JSON.stringify(header));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(json.length);
  return Buffer.concat([length, json, payload]);
};

export const unpack = (message) => {
  const bytes = Buffer.from(message);
  const length = bytes.readUInt32BE(0);
  return {
    header: JSON.parse(bytes.subarray(4, 4 + length).toString('utf8')),
    payload: bytes.subarray(4 + length),
  };
};

/**
 * The app at `viewport`, every render request it makes passed through
 * unchanged and kept, with a browser for the bench's own image work.
 * `stop` closes the page and the pass-through, so the bench asks alone.
 */
export async function capture({ viewport = { width: 1440, height: 900 }, url = PAGE } = {}) {
  const captured = [];
  const proxy = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise((resolve) => proxy.once('listening', resolve));
  proxy.on('connection', (client) => {
    const upstream = new WebSocket(SERVICE, { origin: ORIGIN });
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
  const page = await browser.newPage({ viewport });
  await page.route(/\/zero(\/en)?(\?[^#]*)?$/, async (route) => {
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
  await page.goto(url);
  const workbench = await browser.newPage();
  return {
    browser,
    page,
    workbench,
    captured,
    async stop() {
      // The page stops asking before the bench does: the renderer paints one request at a time.
      await page.close();
      for (const client of proxy.clients) client.terminate();
      proxy.close();
      await new Promise((resolve) => setTimeout(resolve, 3000));
    },
  };
}

/** A client of the service: `ask` sends a request and resolves with its frame's JPEG and the time it took. */
export async function service() {
  const socket = new WebSocket(SERVICE, { origin: ORIGIN });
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
  return { ask, close: () => socket.close() };
}
