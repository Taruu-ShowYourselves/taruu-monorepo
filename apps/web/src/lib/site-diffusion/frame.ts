import { SITE_DIFFUSION } from './params';

export interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * The frame sent for a capture of `source` px: its own aspect, no wider than
 * `frameMaxWidth` (a high-density capture comes down to about CSS px), no side
 * past `frameMaxSide`.
 */
export function frameSize(source: Size): Size {
  const { frameMaxWidth, frameMaxSide } = SITE_DIFFUSION;
  if (source.width <= 0 || source.height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(
    1,
    frameMaxWidth / source.width,
    frameMaxSide / Math.max(source.width, source.height)
  );
  return {
    width: Math.max(1, Math.round(source.width * scale)),
    height: Math.max(1, Math.round(source.height * scale)),
  };
}

/** The service's style catalogue endpoint, from its WebSocket URL. */
export function stylesUrlOf(wsUrl: string): string | null {
  try {
    const url = new URL(wsUrl);
    url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
    url.pathname = url.pathname.replace(/\/ws\/?$/, '') + '/styles';
    url.search = '';
    return url.toString();
  } catch {
    return null;
  }
}

/** How a separated style prints (the service's style row): what a local print needs. */
export interface StylePrint {
  /** Distance between halftone dots, frame px; 0 = unscreened. */
  readonly cell: number;
  /** Share of the page's own lightness in the shown frame. */
  readonly keepLuma: number;
  /** The screen's order (`screen_ranks`), row-major (2·cell)²; empty when unscreened. */
  readonly ranks: readonly number[];
}

/** A style the service can render, as the picker lists it. */
export interface RestyleStyle {
  readonly id: string;
  readonly label: { readonly he: string; readonly en: string };
  /** Present for separated styles - those a capable client prints locally. */
  readonly print?: StylePrint;
}

function parsePrint(value: unknown): StylePrint | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { cell, keepLuma, ranks } = value as {
    cell?: unknown;
    keepLuma?: unknown;
    ranks?: unknown;
  };
  if (typeof cell !== 'number' || !Number.isInteger(cell) || cell < 0) return undefined;
  if (typeof keepLuma !== 'number' || keepLuma < 0 || keepLuma > 1) return undefined;
  if (!Array.isArray(ranks) || !ranks.every((rank) => Number.isInteger(rank))) return undefined;
  return { cell, keepLuma, ranks: ranks as number[] };
}

export function parseStyles(body: unknown): RestyleStyle[] {
  if (!body || typeof body !== 'object' || !Array.isArray((body as { styles?: unknown }).styles)) {
    return [];
  }
  return (body as { styles: unknown[] }).styles.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const { id, label, print } = entry as { id?: unknown; label?: unknown; print?: unknown };
    if (typeof id !== 'string' || !label || typeof label !== 'object') return [];
    const { he, en } = label as { he?: unknown; en?: unknown };
    if (typeof he !== 'string' || typeof en !== 'string') return [];
    const printed = parsePrint(print);
    return [printed ? { id, label: { he, en }, print: printed } : { id, label: { he, en } }];
  });
}
