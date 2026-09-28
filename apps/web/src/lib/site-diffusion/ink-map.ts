/**
 * The ink map (docs/SITE_DIFFUSION.md, Separation): what the DOM says about
 * the captured frame - which boxes print on which drum, which boxes are
 * photographs, and for a blend its marks (phase D) and grounds (phase G) - in
 * the frame's own pixels. Pure: the DOM scan hands it boxes
 * in viewport px, it answers the request header.
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * A box on a drum (0 = black ink, i = spot i - 1), or a photograph; or, for
 * a blend (phase D), the DOM's own mark - a text line or a control, printed
 * as the page - or an opaque surface that covers the marks painted before it.
 */
export type InkMark =
  | { readonly kind: 'drum'; readonly drum: number; readonly rect: Rect }
  | { readonly kind: 'image'; readonly rect: Rect }
  | { readonly kind: 'mark'; readonly rect: Rect }
  | { readonly kind: 'occluder'; readonly rect: Rect };

/** How the captured frame sits on the page. */
export interface CaptureGeometry {
  /** The captured area in viewport px: the site root's visible part. */
  readonly visible: Rect;
  /** The frame the service receives, px. */
  readonly frame: { readonly width: number; readonly height: number };
  /** Window scroll offset, CSS px - anchors the halftone to the page. */
  readonly scroll: { readonly x: number; readonly y: number };
}

type Box = [number, number, number, number];

/** [1, x, y, width, height] a mark, [0, …] an occluder. */
export type MarkBox = [0 | 1, ...Box];

/** [index, x, y, width, height]: 0 the root, 1-254 a ground, 255 no ground (phase G). */
export type GroundBox = [number, ...Box];

/** A box that paints under its content (phase G): its ground's key, or null for no ground. */
export interface GroundMark {
  readonly key: string | null;
  readonly rect: Rect;
}

/** A frame's grounds: boxes in paint order, and the key of each index (`keys[0]` the root's). */
export interface PlacedGrounds {
  readonly boxes: GroundBox[];
  readonly keys: string[];
}

export interface InkMapHeader {
  /** [drum, x, y, width, height] in paint order. */
  readonly regions: [number, ...Box][];
  readonly images: Box[];
  /** The frame's top-left in document coordinates, frame px. */
  readonly origin: [number, number];
  /** The DOM's marks and occluders in paint order (phase D); absent when there are none. */
  readonly marks?: MarkBox[];
  /**
   * More marks than the budget: `marks` holds the topmost (phase H). A
   * separation then guards text by its ink alone; absent when all were sent.
   */
  readonly marksClipped?: true;
  /** The DOM's grounds in paint order (phase G); absent when none are sent. */
  readonly grounds?: GroundBox[];
}

/** The captured area: the root's box clipped to the viewport. */
export function visibleArea(root: Rect, viewport: { width: number; height: number }): Rect {
  const x = Math.max(0, root.x);
  const y = Math.max(0, root.y);
  const right = Math.min(viewport.width, root.x + root.width);
  const bottom = Math.min(viewport.height, root.y + root.height);
  return {
    x,
    y,
    width: Math.max(0, right - x),
    height: Math.max(0, bottom - y),
  };
}

/**
 * Marks in viewport px -> the header, in frame px. Boxes are rounded outward
 * (a glyph's edge pixel is on its drum), clipped to the frame, and dropped
 * when empty. At most `maxBoxes` regions and photographs: regions first, in
 * paint order - meaning outranks photographs. The DOM's marks are a list of
 * their own, at most `maxBoxes` from its tail - the topmost surfaces - and
 * say so when that clipped them.
 */
export function inkMapOf(
  marks: readonly InkMark[],
  capture: CaptureGeometry,
  maxBoxes: number
): InkMapHeader {
  const { visible, frame, scroll } = capture;
  const sx = visible.width > 0 ? frame.width / visible.width : 0;
  const sy = visible.height > 0 ? frame.height / visible.height : 0;

  const toFrame = (rect: Rect): Box | null => {
    const left = Math.max(0, Math.floor((rect.x - visible.x) * sx));
    const top = Math.max(0, Math.floor((rect.y - visible.y) * sy));
    const right = Math.min(frame.width, Math.ceil((rect.x + rect.width - visible.x) * sx));
    const bottom = Math.min(frame.height, Math.ceil((rect.y + rect.height - visible.y) * sy));
    return right > left && bottom > top ? [left, top, right - left, bottom - top] : null;
  };

  const regions: [number, ...Box][] = [];
  const images: Box[] = [];
  const own: MarkBox[] = [];
  let marked = false;
  for (const mark of marks) {
    const box = toFrame(mark.rect);
    if (!box) continue;
    if (mark.kind === 'drum') regions.push([mark.drum, ...box]);
    else if (mark.kind === 'image') images.push(box);
    // An occluder before any mark covers nothing.
    else if (mark.kind === 'mark' || marked) {
      marked = true;
      own.push([mark.kind === 'mark' ? 1 : 0, ...box]);
    }
  }
  const keptRegions = regions.slice(0, maxBoxes);
  const header: InkMapHeader = {
    regions: keptRegions,
    images: images.slice(0, Math.max(0, maxBoxes - keptRegions.length)),
    origin: [
      Math.max(0, Math.round((scroll.x + visible.x) * sx)),
      Math.max(0, Math.round((scroll.y + visible.y) * sy)),
    ],
  };
  if (!marked) return header;
  return own.length > maxBoxes
    ? { ...header, marks: own.slice(-maxBoxes), marksClipped: true }
    : { ...header, marks: own };
}

/** The ground plane's values (`contract.GROUND_ROOT`, `GROUND_NONE`). */
const GROUND_ROOT = 0;
const GROUND_NONE = 255;

/**
 * Grounds in viewport px -> frame px (phase G). A pixel belongs to the box
 * over its centre, so edges round to the nearest pixel; boxes are clipped to
 * the frame and dropped when empty, and at most `maxBoxes` are kept from the
 * tail - the topmost. Each distinct key takes the next index in paint order
 * after the root's; keys past 254 read as the root, and a photograph is 255.
 */
export function groundsOf(
  marks: readonly GroundMark[],
  capture: CaptureGeometry,
  maxBoxes: number,
  root: string
): PlacedGrounds {
  const { visible, frame } = capture;
  const sx = visible.width > 0 ? frame.width / visible.width : 0;
  const sy = visible.height > 0 ? frame.height / visible.height : 0;
  const placed = marks.flatMap((mark): { key: string | null; box: Box }[] => {
    const left = Math.max(0, Math.round((mark.rect.x - visible.x) * sx));
    const top = Math.max(0, Math.round((mark.rect.y - visible.y) * sy));
    const right = Math.min(
      frame.width,
      Math.round((mark.rect.x + mark.rect.width - visible.x) * sx)
    );
    const bottom = Math.min(
      frame.height,
      Math.round((mark.rect.y + mark.rect.height - visible.y) * sy)
    );
    return right > left && bottom > top
      ? [{ key: mark.key, box: [left, top, right - left, bottom - top] }]
      : [];
  });
  const keys = [root];
  const indices = new Map<string, number>([[root, GROUND_ROOT]]);
  const indexOf = (key: string | null): number => {
    if (key === null) return GROUND_NONE;
    const known = indices.get(key);
    if (known !== undefined) return known;
    if (keys.length > GROUND_NONE - 1) return GROUND_ROOT;
    indices.set(key, keys.length);
    keys.push(key);
    return keys.length - 1;
  };
  const boxes = placed.slice(-maxBoxes).map(({ key, box }): GroundBox => [indexOf(key), ...box]);
  return { boxes, keys };
}

/** UTF-8 bytes of a value's JSON, as the wire encodes it. */
const jsonBytes = (value: unknown): number =>
  new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * A request header whose ink map's lists fit a service's `maxHeaderBytes`:
 * the DOM's marks keep their room first, then its grounds; each list gives
 * way from its head (the flow under the topmost surfaces) until the whole
 * header encodes within it, and clipped marks say so (phase H). Null when even
 * no marks and no grounds exceed it.
 */
export function withinHeaderBytes<H extends { readonly inkMap?: InkMapHeader }>(
  header: H,
  maxBytes: number
): H | null {
  const { inkMap } = header;
  if (jsonBytes(header) <= maxBytes) return header;
  if (!inkMap || (!inkMap.marks && !inkMap.grounds)) return null;
  const empty = (list: unknown[] | undefined) => (list ? [] : undefined);
  /** The longest tails that fit, with room for saying the marks were clipped (phase H) or not. */
  const within = (clipped: boolean) => {
    const bare = {
      ...header,
      inkMap: {
        ...inkMap,
        marks: empty(inkMap.marks),
        ...(clipped ? { marksClipped: true } : {}),
        grounds: empty(inkMap.grounds),
      },
    };
    let room = maxBytes - jsonBytes(bare);
    if (room < 0) return null;
    /** The longest tail of `list` that fits the room left: each item its JSON and, after the first, a comma. */
    const tail = <T>(list: T[] | undefined): T[] | undefined => {
      if (!list) return undefined;
      let first = list.length;
      while (first > 0) {
        const cost = jsonBytes(list[first - 1]) + (first < list.length ? 1 : 0);
        if (cost > room) break;
        room -= cost;
        first -= 1;
      }
      return list.slice(first);
    };
    return { marks: tail(inkMap.marks), grounds: tail(inkMap.grounds) };
  };
  const count = inkMap.marks?.length ?? 0;
  const whole = within(false);
  const fitted = whole && (whole.marks?.length ?? 0) === count ? whole : within(true);
  if (!fitted) return null;
  const { marks, grounds } = fitted;
  return {
    ...header,
    inkMap: {
      ...inkMap,
      ...(marks ? { marks } : {}),
      ...(marks && marks.length < count ? { marksClipped: true } : {}),
      ...(grounds ? { grounds } : {}),
    },
  };
}
