/**
 * The DOM side of the ink map: the adapter `scanInk` walks the site root with,
 * and the per-snapshot measurement of what it found.
 */

import type { InkMark } from '@/lib/site-diffusion/ink-map';
import {
  scanPage,
  type InkCandidate,
  type InkNode,
  type PageScan,
} from '@/lib/site-diffusion/ink-scan';
import type { PrintPalette } from '@/lib/site-diffusion/palette';

/**
 * Elements that hold pictures. Background images are not among them: on this
 * site they are paper grain and art plates under type, and screening them
 * would screen the type.
 */
const PHOTOGRAPHIC = new Set(['IMG', 'VIDEO', 'CANVAS', 'PICTURE']);
const LIFTED = new Set(['fixed', 'absolute', 'sticky']);
const ANCHORED = new Set(['fixed', 'sticky']);

const hasOwnText = (element: Element): boolean =>
  Array.from(element.childNodes).some(
    (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== ''
  );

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
    background: (element) => style(element).backgroundColor,
    marks: (element) => {
      const { fill, stroke, color } = style(element);
      if (element instanceof SVGGraphicsElement && !(element instanceof SVGSVGElement)) {
        return [fill, stroke];
      }
      return hasOwnText(element) ? [color] : [];
    },
  };
}

export type DomInkCandidate = InkCandidate<Element>;

/** The site root's ink candidates and anchored surfaces, in one walk. */
export const scanDom = (root: Element, palette: PrintPalette): PageScan<Element> =>
  scanPage(root, domAdapter(), palette);

export const rectOf = (element: Element) => {
  const box = element.getBoundingClientRect();
  return { x: box.x, y: box.y, width: box.width, height: box.height };
};

/** The candidates' boxes as they are on screen now. */
export function marksOf(candidates: readonly DomInkCandidate[]): InkMark[] {
  return candidates.flatMap((candidate): InkMark[] => {
    if (!candidate.node.isConnected) return [];
    const box = candidate.node.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return [];
    const rect = { x: box.x, y: box.y, width: box.width, height: box.height };
    return candidate.kind === 'drum'
      ? [{ kind: 'drum', drum: candidate.drum, rect }]
      : [{ kind: 'image', rect }];
  });
}
