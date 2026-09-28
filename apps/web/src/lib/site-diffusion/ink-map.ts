/**
 * The ink map (docs/SITE_DIFFUSION.md, Separation): what the DOM says about
 * the captured frame - which boxes print on which drum, which boxes are
 * photographs - in the frame's own pixels. Pure: the DOM scan hands it boxes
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

export interface InkMapHeader {
  /** [drum, x, y, width, height] in paint order. */
  readonly regions: [number, ...Box][];
  readonly images: Box[];
  /** The frame's top-left in document coordinates, frame px. */
  readonly origin: [number, number];
  /** The DOM's marks and occluders in paint order (phase D); absent when there are none. */
  readonly marks?: MarkBox[];
}

/** The captured area: the root's box clipped to the viewport. */
export function visibleArea(root: Rect, viewport: { width: number; height: number }): Rect {
  const x = Math.max(0, root.x);
  const y = Math.max(0, root.y);
  const right = Math.min(viewport.width, root.x + root.width);
  const bottom = Math.min(viewport.height, root.y + root.height);
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

/**
 * Marks in viewport px -> the header, in frame px. Boxes are rounded outward
 * (a glyph's edge pixel is on its drum), clipped to the frame, and dropped
 * when empty. At most `maxBoxes` regions and photographs: regions first, in
 * paint order - meaning outranks photographs. The DOM's marks are a list of
 * their own, at most `maxBoxes` from its tail - the topmost surfaces.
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
  return marked ? { ...header, marks: own.slice(-maxBoxes) } : header;
}

/** UTF-8 bytes of a value's JSON, as the wire encodes it. */
const jsonBytes = (value: unknown): number =>
  new TextEncoder().encode(JSON.stringify(value)).length;

/**
 * A request header whose ink map's marks fit a service's `maxHeaderBytes`:
 * dropped from the head of the list (the flow under the topmost surfaces)
 * until the whole header encodes within it. Null when even no marks exceed it.
 */
export function withinHeaderBytes<H extends { readonly inkMap?: InkMapHeader }>(
  header: H,
  maxBytes: number
): H | null {
  const marks = header.inkMap?.marks;
  if (!header.inkMap || !marks) return jsonBytes(header) <= maxBytes ? header : null;
  const bare = {
    ...header,
    inkMap: { ...header.inkMap, marks: [] as MarkBox[] },
  };
  let room = maxBytes - jsonBytes(bare);
  if (room < 0) return null;
  let first = marks.length;
  // Each mark adds its own JSON and, after the first, a comma.
  while (first > 0) {
    const cost = jsonBytes(marks[first - 1]) + (first < marks.length ? 1 : 0);
    if (cost > room) break;
    room -= cost;
    first -= 1;
  }
  return { ...header, inkMap: { ...header.inkMap, marks: marks.slice(first) } };
}
