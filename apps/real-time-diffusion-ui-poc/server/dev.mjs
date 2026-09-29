#!/usr/bin/env node
/**
 * The one-origin dev server (docs/REAL_TIME_DIFFUSION_UI.md §2): answers
 * /zero and /en/zero with the zero-DOM document and /zero-dom/* from the
 * bundle, and forwards everything else - requests and WebSocket upgrades - to
 * the site's dev server, so the canvas shares the site's origin.
 *
 *   RTD_PORT                 this server's port (3200)
 *   RTD_UPSTREAM             the site's dev server (http://localhost:3000)
 *   ZERO_DOM_DIFFUSION_URL   the renderer's ws(s) URL; read from
 *                            apps/web/.dev.vars when the environment lacks it
 */
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { bundle, out, root } from './bundle.mjs';

const port = Number(process.env.RTD_PORT ?? 3200);
const upstream = new URL(process.env.RTD_UPSTREAM ?? 'http://localhost:3000');

/** A value from apps/web/.dev.vars, never printed. */
async function devVar(name) {
  try {
    const text = await readFile(path.resolve(root, '..', 'web', '.dev.vars'), 'utf8');
    const line = text.split('\n').find((row) => row.startsWith(`${name}=`));
    return (
      line
        ?.slice(name.length + 1)
        .trim()
        .replace(/^"|"$/g, '') ?? null
    );
  } catch {
    return null;
  }
}

/** The renderer's WebSocket URL, when a browser can open it: ws(s), a host, no credentials or fragment. */
function rendererUrl(raw) {
  try {
    const url = new URL(raw ?? '');
    const usable =
      (url.protocol === 'ws:' || url.protocol === 'wss:') &&
      url.hostname !== '' &&
      url.username === '' &&
      url.password === '' &&
      url.hash === '';
    return usable ? url : null;
  } catch {
    return null;
  }
}

const service = rendererUrl(
  process.env.ZERO_DOM_DIFFUSION_URL ?? (await devVar('ZERO_DOM_DIFFUSION_URL'))
);
if (!service) {
  console.error('[rtd] ZERO_DOM_DIFFUSION_URL is not a usable ws(s) URL');
  process.exit(1);
}

let manifest = null;
await bundle({
  watch: true,
  onBuild: (built) => {
    manifest = built;
    console.log(`[rtd] ${built.app}`);
  },
});

const escapeHtml = (text) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );

function document(locale) {
  const config = new URLSearchParams({
    service: service.href,
    locale,
    heebo: `/zero-dom/${manifest.fonts.heebo}`,
    assistant: `/zero-dom/${manifest.fonts.assistant}`,
    plex: `/zero-dom/${manifest.fonts.plex}`,
    plexBold: `/zero-dom/${manifest.fonts.plexBold}`,
    worker: `/zero-dom/${manifest.worker}`,
  });
  const src = `/zero-dom/${manifest.app}?${config.toString()}`;
  const lang = locale === 'en' ? 'en' : 'he';
  const dir = lang === 'he' ? 'rtl' : 'ltr';
  return {
    body: `<!doctype html><html lang="${lang}" dir="${dir}"><head></head><body><script type="module" src="${escapeHtml(src)}"></script></body></html>`,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': [
        "default-src 'none'",
        "script-src 'self' 'wasm-unsafe-eval'",
        "worker-src 'self'",
        "font-src 'self'",
        // `data:`: the layout engine ships its wasm inline and instantiates it
        // from a data URL - no network is opened by it.
        // The service's socket, and its catalogue beside it over http.
        `connect-src 'self' data: ${service.origin} ${service.origin.replace(/^ws/, 'http')}`,
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'none'",
      ].join('; '),
    },
  };
}

const TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.ttf': 'font/ttf',
  '.json': 'application/json',
};

async function serveAsset(name, response) {
  const file = path.join(out, path.basename(name));
  try {
    const bytes = await readFile(file);
    response.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control':
        name === 'manifest.json' ? 'no-store' : 'public, max-age=31536000, immutable',
    });
    response.end(bytes);
  } catch {
    response.writeHead(404).end('Not found');
  }
}

function proxy(request, response) {
  const forwarded = http.request(
    {
      host: upstream.hostname,
      port: upstream.port,
      method: request.method,
      path: request.url,
      headers: { ...request.headers, host: upstream.host },
    },
    (answer) => {
      response.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(response);
    }
  );
  forwarded.on('error', () => {
    if (!response.headersSent) response.writeHead(502);
    response.end('The site is not running');
  });
  // A client that leaves mid-answer resets its socket: drop the upstream leg, never throw.
  request.on('error', () => forwarded.destroy());
  response.on('error', () => forwarded.destroy());
  request.pipe(forwarded);
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url ?? '/', `http://localhost:${port}`);
  const zero = /^\/(en\/)?zero\/?$/.exec(url.pathname);
  if (zero && request.method === 'GET') {
    if (!manifest) {
      response.writeHead(503, { 'Retry-After': '1' }).end('Building');
      return;
    }
    const { body, headers } = document(zero[1] ? 'en' : 'he');
    response.writeHead(200, headers).end(body);
    return;
  }
  if (url.pathname.startsWith('/zero-dom/')) {
    void serveAsset(url.pathname.slice('/zero-dom/'.length), response);
    return;
  }
  proxy(request, response);
});

// WebSocket upgrades (the site's HMR) pass through to the upstream.
server.on('upgrade', (request, socket, head) => {
  const forwarded = http.request({
    host: upstream.hostname,
    port: upstream.port,
    method: request.method,
    path: request.url,
    headers: { ...request.headers, host: upstream.host },
  });
  forwarded.on('upgrade', (answer, upstreamSocket, upstreamHead) => {
    const lines = [`HTTP/1.1 101 Switching Protocols`];
    for (const [name, value] of Object.entries(answer.headers)) lines.push(`${name}: ${value}`);
    socket.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (upstreamHead.length) socket.write(upstreamHead);
    // Either leg reset (a tab closed, the site's HMR restarted) closes the other; an
    // unhandled socket error would take the whole dev server down.
    upstreamSocket.on('error', () => socket.destroy());
    socket.on('error', () => upstreamSocket.destroy());
    upstreamSocket.pipe(socket).pipe(upstreamSocket);
  });
  socket.on('error', () => forwarded.destroy());
  forwarded.on('error', () => socket.destroy());
  forwarded.on('response', () => socket.destroy());
  if (head.length) forwarded.write(head);
  forwarded.end();
});

server.listen(port, () => {
  console.log(`[rtd] http://localhost:${port}/zero -> ${upstream.origin}`);
});
