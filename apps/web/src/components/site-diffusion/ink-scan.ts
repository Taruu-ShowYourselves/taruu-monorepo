/**
 * The DOM side of the ink map: the adapter `scanPage` walks the site root
 * with, and the per-print measurement of what it found - every box read now
 * and placed where it stood when the printed frame was captured
 * (docs/SITE_DIFFUSION.md §3a, phase D).
 */

import type { GroundMark, InkMark, Rect } from '@/lib/site-diffusion/ink-map';
import {
  clippedAway,
  scanPage,
  type GroundCandidate,
  type InkCandidate,
  type InkNode,
  type MarkCandidate,
  type PageScan,
} from '@/lib/site-diffusion/ink-scan';
import type { Placer } from '@/lib/site-diffusion/motion';
import type { PrintPalette } from '@/lib/site-diffusion/palette';

/**
 * Elements that hold pictures. Background images are not among them: on this
 * site they are paper grain and art plates under type, and screening them
 * would screen the type.
 */
const PHOTOGRAPHIC = new Set(['IMG', 'VIDEO', 'CANVAS', 'PICTURE']);
const LIFTED = new Set(['fixed', 'absolute', 'sticky']);
const ANCHORED = new Set(['fixed', 'sticky']);
/** Positions `clip` applies to: absolutely positioned boxes. */
const CLIPPED = new Set(['absolute', 'fixed']);
/** Native controls a reader operates (an `input` unless hidden). */
const CONTROLS = new Set(['BUTTON', 'SELECT', 'TEXTAREA']);
/** ARIA widget roles a reader operates. */
const CONTROL_ROLES = new Set([
  'button',
  'checkbox',
  'radio',
  'switch',
  'slider',
  'tab',
  'option',
  'menuitem',
  'menuitemcheckbox',
  'menuitemradio',
  'combobox',
  'textbox',
  'searchbox',
  'spinbutton',
]);
const EDITABLE = new Set(['true', 'plaintext-only']);

const isOwnText = (node: ChildNode): node is Text =>
  node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '';

const hasOwnText = (element: Element): boolean => Array.from(element.childNodes).some(isOwnText);

/**
 * A text node that may set part of a line: its own glyphs, or white space -
 * between two inline pieces (`<b>a</b> <i>b</i>`) or alone in a wrapper
 * (`<span>&emsp;</span>`) - whose box carries the line across the space.
 * White space the layout collapses has no box with area, and none is kept.
 */
const isLineText = (node: ChildNode): node is Text =>
  node.nodeType === Node.TEXT_NODE && (node.textContent ?? '') !== '';

const hasLineText = (element: Element): boolean => Array.from(element.childNodes).some(isLineText);

const isControl = (element: Element): boolean =>
  CONTROLS.has(element.tagName) ||
  (element instanceof HTMLInputElement && element.type !== 'hidden') ||
  CONTROL_ROLES.has(element.getAttribute('role') ?? '') ||
  (element instanceof HTMLElement && EDITABLE.has(element.contentEditable));

/** Reads each element's computed style once per scan. */
function domAdapter(): InkNode<Element> {
  const styles = new Map<Element, CSSStyleDeclaration>();
  const style = (element: Element) => {
    let computed = styles.get(element);
    if (!computed) {
      computed = getComputedStyle(element);
      styles.set(element, computed);
    }
    return computed;
  };
  return {
    children: (element) => Array.from(element.children),
    hidden: (element) => {
      const { display, visibility } = style(element);
      return display === 'none' || visibility === 'hidden';
    },
    photographic: (element) => PHOTOGRAPHIC.has(element.tagName),
    lifted: (element) => LIFTED.has(style(element).position),
    anchored: (element) => ANCHORED.has(style(element).position),
    fixed: (element) => style(element).position === 'fixed',
    background: (element) => style(element).backgroundColor,
    backgroundImage: (element) => style(element).backgroundImage,
    translucent: (element) => Number(style(element).opacity) < 1,
    marks: (element) => {
      const { fill, stroke, color } = style(element);
      if (element instanceof SVGGraphicsElement && !(element instanceof SVGSVGElement)) {
        return [fill, stroke];
      }
      return hasOwnText(element) ? [color] : [];
    },
    clips: (element) => {
      const { overflowX, overflowY } = style(element);
      return overflowX !== 'visible' || overflowY !== 'visible';
    },
    text: hasLineText,
    control: isControl,
    unseen: (element) => {
      const { opacity, clipPath, clip, position } = style(element);
      if (opacity === '0') return true;
      if (clipPath === 'none' && clip === 'auto') return false;
      return clippedAway(clipPath, clip, rectOf(element), CLIPPED.has(position));
    },
  };
}

export type DomInkCandidate = InkCandidate<Element>;
export type DomPageScan = PageScan<Element>;

/** The site root's ink candidates, anchored surfaces, marks and scrollers, in one walk. */
export const scanDom = (root: Element, palette: PrintPalette): DomPageScan =>
  scanPage(root, domAdapter(), palette);

/** A layout box as plain data: a DOMRect's fields are accessors, lost to a spread. */
const plain = (box: DOMRect): Rect => ({
  x: box.x,
  y: box.y,
  width: box.width,
  height: box.height,
});

export const rectOf = (element: Element): Rect => plain(element.getBoundingClientRect());

/** An element's scrollport now: its padding box, viewport px. */
export const scrollportOf = (element: Element): Rect | null => {
  if (!element.isConnected) return null;
  const box = element.getBoundingClientRect();
  return {
    x: box.x + element.clientLeft,
    y: box.y + element.clientTop,
    width: element.clientWidth,
    height: element.clientHeight,
  };
};

const sized = (box: Rect) => box.width > 0 && box.height > 0;

/** The ink map's boxes where they stood when the printed frame was captured. */
export function inkMarksOf(
  candidates: readonly DomInkCandidate[],
  placer: Placer<Element>
): InkMark[] {
  return candidates.flatMap((candidate): InkMark[] => {
    if (!candidate.node.isConnected) return [];
    const box = rectOf(candidate.node);
    const rect = sized(box) ? placer.placed(candidate.carrier, box) : null;
    if (!rect) return [];
    return candidate.kind === 'drum'
      ? [{ kind: 'drum', drum: candidate.drum, rect }]
      : [{ kind: 'image', rect }];
  });
}

/**
 * The DOM's marks where they stood then, in paint order: a text node's line
 * boxes (one reused `Range`), a control's or an occluder's border box.
 */
export function domMarksOf(
  candidates: readonly MarkCandidate<Element>[],
  placer: Placer<Element>
): InkMark[] {
  const range = document.createRange();
  const out: InkMark[] = [];
  const add = (
    kind: 'mark' | 'occluder',
    carrier: MarkCandidate<Element>['carrier'],
    box: DOMRect
  ) => {
    if (!sized(box)) return;
    const rect = placer.placed(carrier, plain(box));
    if (rect) out.push({ kind, rect });
  };
  for (const { node, kind, carrier } of candidates) {
    if (!node.isConnected) continue;
    if (kind !== 'text') {
      add(kind === 'control' ? 'mark' : 'occluder', carrier, node.getBoundingClientRect());
      continue;
    }
    for (const child of Array.from(node.childNodes)) {
      if (!isLineText(child)) continue;
      range.selectNodeContents(child);
      for (const line of Array.from(range.getClientRects())) add('mark', carrier, line);
    }
  }
  return out;
}

/** The DOM's grounds where they stood then, in paint order (phase G): each box's border box. */
export function groundMarksOf(
  candidates: readonly GroundCandidate<Element>[],
  placer: Placer<Element>
): GroundMark[] {
  return candidates.flatMap(({ node, key, carrier }): GroundMark[] => {
    if (!node.isConnected) return [];
    const box = rectOf(node);
    const rect = sized(box) ? placer.placed(carrier, box) : null;
    return rect ? [{ key, rect }] : [];
  });
}
