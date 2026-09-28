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

/** The model texture's terms (§3a, phase B): present when the service serves this client's contract. */
export interface TextureTerms {
  readonly width: number;
}

/** How a separated style prints (the service's style row): what a local print needs. */
export interface SeparatePrint {
  readonly kind: 'separate';
  /** Distance between halftone dots, frame px; 0 = unscreened. */
  readonly cell: number;
  /** Share of the page's own lightness in the shown frame. */
  readonly keepLuma: number;
  /** The screen's order (`screen_ranks`), row-major (2·cell)²; empty when unscreened. */
  readonly ranks: readonly number[];
  readonly texture?: TextureTerms;
}

/**
 * How a blend style prints (§3a, phase C): the page with the model's material
 * over it. Printed locally only with the model's texture - without it the
 * print would be the page itself.
 */
export interface BlendPrint {
  readonly kind: 'blend';
  /** Shares of the page's own lightness and colour in the style's reading. */
  readonly keepLuma: number;
  readonly keepChroma: number;
  /** How much more colourful than the page a pixel may become, Lab units. */
  readonly chromaHeadroom: number;
  readonly texture: TextureTerms;
}

export type StylePrint = SeparatePrint | BlendPrint;

/** The frame a texture request sends: `width` wide, the capture's aspect. */
export function textureSize(source: Size, width: number): Size {
  if (source.width <= 0 || source.height <= 0 || width <= 0) return { width: 0, height: 0 };
  return { width, height: Math.max(1, Math.round((width * source.height) / source.width)) };
}

/**
 * A texture request's header (§3a, phase B): the model's RGB of one frame,
 * under the print contract this client prints with.
 */
export interface TextureRequestHeader {
  readonly type: 'texture';
  readonly revision: number;
  readonly style: string;
  readonly phase: number;
  readonly contract: number;
}

export const textureRequestOf = (
  revision: number,
  style: string,
  phase: number
): TextureRequestHeader => ({
  type: 'texture',
  revision,
  style,
  phase,
  contract: SITE_DIFFUSION.printContract,
});

/**
 * A service message as the texture channel reads it. `settled`: the request
 * is answered without a texture (dropped for a newer one, failed to render,
 * a frame under another contract, or one whose tone is malformed).
 * `refused`: an error naming no request - the service refuses the request's
 * shape, so none is sent again. A texture's `tone` is its material's
 * dominant tone (phase F: a blend's paper prints in it); null when not sent.
 */
export type TextureEvent =
  | {
      readonly kind: 'texture';
      readonly revision: number;
      readonly latencyMs: number;
      readonly tone: readonly [number, number, number] | null;
    }
  | { readonly kind: 'settled'; readonly revision: number }
  | { readonly kind: 'refused' }
  | { readonly kind: 'ignored' };

const isByte = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 255;

/** An RGB triple of bytes; undefined when the value is anything else. */
const rgbOf = (value: unknown): readonly [number, number, number] | undefined =>
  Array.isArray(value) && value.length === 3 && value.every(isByte)
    ? [value[0], value[1], value[2]]
    : undefined;

export function textureEventOf(header: unknown): TextureEvent {
  if (!header || typeof header !== 'object') return { kind: 'ignored' };
  const { type, revision, kind, contract, latencyMs, tone } = header as {
    type?: unknown;
    revision?: unknown;
    kind?: unknown;
    contract?: unknown;
    latencyMs?: unknown;
    tone?: unknown;
  };
  const numbered = typeof revision === 'number' && Number.isInteger(revision);
  if (type === 'error') return numbered ? { kind: 'settled', revision } : { kind: 'refused' };
  if (!numbered || (type !== 'frame' && type !== 'dropped')) return { kind: 'ignored' };
  const toned = tone === undefined ? null : rgbOf(tone);
  const texture =
    type === 'frame' &&
    kind === 'texture' &&
    contract === SITE_DIFFUSION.printContract &&
    typeof latencyMs === 'number' &&
    toned !== undefined;
  return texture
    ? { kind: 'texture', revision, latencyMs, tone: toned }
    : { kind: 'settled', revision };
}

/** A style the service can render, as the picker lists it. */
export interface RestyleStyle {
  readonly id: string;
  readonly label: { readonly he: string; readonly en: string };
  /** How a capable client prints the style locally; absent: only the service prints it. */
  readonly print?: StylePrint;
}

const isShare = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 1;

/**
 * A style row's print terms. A row without a kind is a separated print (a
 * contract 2 service); an unknown kind, or a blend this client cannot get
 * textures for, is not printed locally - the service path prints it.
 */
function parsePrint(value: unknown): StylePrint | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const row = value as Record<string, unknown>;
  const { kind = 'separate', keepLuma, contract, textureWidth } = row;
  if (!isShare(keepLuma)) return undefined;
  const texture =
    contract === SITE_DIFFUSION.printContract &&
    typeof textureWidth === 'number' &&
    Number.isInteger(textureWidth) &&
    textureWidth > 0
      ? { width: textureWidth }
      : undefined;
  if (kind === 'blend') {
    const { keepChroma, chromaHeadroom } = row;
    if (!texture || !isShare(keepChroma)) return undefined;
    if (typeof chromaHeadroom !== 'number' || chromaHeadroom < 0) return undefined;
    return { kind, keepLuma, keepChroma, chromaHeadroom, texture };
  }
  if (kind !== 'separate') return undefined;
  const { cell, ranks } = row;
  if (typeof cell !== 'number' || !Number.isInteger(cell) || cell < 0) return undefined;
  if (!Array.isArray(ranks) || !ranks.every((rank) => Number.isInteger(rank))) return undefined;
  const print: SeparatePrint = { kind, cell, keepLuma, ranks: ranks as number[] };
  return texture ? { ...print, texture } : print;
}

export function parseStyles(body: unknown): RestyleStyle[] {
  if (!body || typeof body !== 'object' || !Array.isArray((body as { styles?: unknown }).styles)) {
    return [];
  }
  return (body as { styles: unknown[] }).styles.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const { id, label, print } = entry as {
      id?: unknown;
      label?: unknown;
      print?: unknown;
    };
    if (typeof id !== 'string' || !label || typeof label !== 'object') return [];
    const { he, en } = label as { he?: unknown; en?: unknown };
    if (typeof he !== 'string' || typeof en !== 'string') return [];
    const printed = parsePrint(print);
    return [printed ? { id, label: { he, en }, print: printed } : { id, label: { he, en } }];
  });
}

/**
 * What a restyle request may carry (the catalogue's `requests`, phase D): the
 * header's byte limit, the boxes per ink map list, and whether the service
 * prints the DOM's marks.
 */
export interface RequestTerms {
  readonly maxHeaderBytes: number;
  readonly maxMapBoxes: number;
  readonly marks: boolean;
}

/** The catalogue's request terms; null from a service that names none - it gets the header it always did. */
export function parseRequests(body: unknown): RequestTerms | null {
  if (!body || typeof body !== 'object') return null;
  const terms = (body as { requests?: unknown }).requests;
  if (!terms || typeof terms !== 'object') return null;
  const { maxHeaderBytes, maxMapBoxes, marks } = terms as Record<string, unknown>;
  const count = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value > 0;
  if (!count(maxHeaderBytes) || !count(maxMapBoxes)) return null;
  return { maxHeaderBytes, maxMapBoxes, marks: marks === true };
}
