import { NextRequest } from 'next/server';
import { escapeHtml } from '@/lib/escapeHtml';
import { buildScopes } from '@/lib/living-consensus/build-scene';
import { civicSceneVotes } from '@/server/read/civic-scene';

/**
 * GET /zero, /en/zero - the zero-DOM surface (docs/ZERO_DOM.md §9).
 *
 * The whole document: html, an empty head, a body with one module script.
 * The script removes itself and appends the one canvas every pixel is drawn on.
 * Off unless ZERO_DOM_ENABLED is "true", never indexed, not linked from the site.
 */

export const dynamic = 'force-dynamic';

interface Manifest {
  readonly app: string;
  readonly font: string;
}

const notFound = () => new Response('Not found', { status: 404 });

/** The renderer's WebSocket URL, when it is one a browser can open: ws(s), a host, no credentials or fragment. */
function rendererUrl(raw: string | undefined): URL | null {
  try {
    const url = new URL(raw?.trim() ?? '');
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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ locale: string }> }
): Promise<Response> {
  const service = rendererUrl(process.env.ZERO_DOM_DIFFUSION_URL);
  if (process.env.ZERO_DOM_ENABLED !== 'true' || !service) return notFound();
  const { locale } = await params;
  const origin = request.nextUrl.origin;
  const manifest = await fetch(new URL('/zero-dom/manifest.json', origin), { cache: 'no-store' })
    .then((response) => (response.ok ? (response.json() as Promise<Manifest>) : null))
    .catch(() => null);
  if (!manifest) return notFound();

  const scene = await civicSceneVotes();
  const municipality = scene.isOk() ? (buildScopes(scene.value)[0]?.id ?? '') : '';
  const config = new URLSearchParams({
    service: service.href,
    locale,
    municipality,
    font: `/zero-dom/${manifest.font}`,
  });
  const src = `/zero-dom/${manifest.app}?${config.toString()}`;
  const lang = locale === 'en' ? 'en' : 'he';
  const dir = lang === 'he' ? 'rtl' : 'ltr';
  const document = `<!doctype html><html lang="${lang}" dir="${dir}"><head></head><body><script type="module" src="${escapeHtml(src)}"></script></body></html>`;

  return new Response(document, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': [
        "default-src 'none'",
        "script-src 'self'",
        "font-src 'self'",
        `connect-src 'self' ${service.origin}`,
        "base-uri 'none'",
        "form-action 'none'",
        "frame-ancestors 'none'",
      ].join('; '),
    },
  });
}
