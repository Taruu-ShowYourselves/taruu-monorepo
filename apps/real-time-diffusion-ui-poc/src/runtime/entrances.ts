/**
 * Entrances read off the laid tree (docs/RTD_ANIMATION.md §4): each host
 * that declares one, its rows found by id within it, their rise in model px,
 * and the palette each row is painted in - the paper of the surface it sits
 * on, its glyph ink and the red. Pure.
 */

import type { PressColor } from '@sync/design-tokens';
import { entranceOf, metaOf } from '../components';
import type { Host } from '../engine/motion/entrance';
import { find, type Laid } from '../layout';
import { glyphInk, INKS, PAPERS, type Surface } from '../tokens';

export interface RowPainting {
  readonly back: PressColor;
  readonly fore: PressColor;
  readonly accent: PressColor;
}

export interface Entrances {
  readonly hosts: readonly Host[];
  readonly paintings: ReadonlyMap<string, RowPainting>;
}

/** Every entrance under `laid`, its rise scaled from CSS px by `zoom`. */
export function entrancesOf(laid: Laid, zoom: number): Entrances {
  const hosts: Host[] = [];
  const paintings = new Map<string, RowPainting>();
  const visit = (box: Laid, surface: Surface) => {
    const meta = metaOf(box.element);
    const within = meta?.role === 'section' ? meta.surface : surface;
    const entrance = entranceOf(box.element);
    if (entrance && box.element.id !== undefined) {
      const rows = entrance.rows.flatMap((row) => {
        const found = find(box, row.id);
        return found
          ? [{ id: row.id, body: found.rect, delayMs: row.delayMs, fades: row.fades === true }]
          : [];
      });
      rows.forEach(({ id }) =>
        paintings.set(id, { back: PAPERS[within], fore: glyphInk(within), accent: INKS.red })
      );
      hosts.push({
        id: box.element.id,
        rect: box.rect,
        threshold: entrance.threshold,
        ms: entrance.ms,
        rise: entrance.riseCss * zoom,
        rows,
      });
    }
    for (const child of box.children) visit(child, within);
  };
  visit(laid, 'paper');
  return { hosts, paintings };
}
