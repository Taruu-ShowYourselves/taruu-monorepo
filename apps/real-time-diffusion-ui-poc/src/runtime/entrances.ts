/**
 * Entrances read off the laid tree (docs/RTD_ANIMATION.md §4): each host
 * that declares one, its rows found by id within it, their rise in model px,
 * and the palette each row is painted in - the paper of the surface it sits
 * on, its glyph ink and the red; and the hosts within each section. Pure.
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
  /** The hosts within each section: what its before frame leaves unprinted. */
  readonly sections: ReadonlyMap<string, readonly Host[]>;
}

export const NO_ENTRANCES: Entrances = { hosts: [], paintings: new Map(), sections: new Map() };

/** The rows a section's before frame leaves unprinted: every entrance row within it. */
export const unprintedOf = (entrances: Entrances, section: string): readonly string[] =>
  (entrances.sections.get(section) ?? []).flatMap(({ rows }) => rows.map(({ id }) => id));

/** Every entrance under `laid`, its rise scaled from CSS px by `zoom`. */
export function entrancesOf(laid: Laid, zoom: number): Entrances {
  const hosts: Host[] = [];
  const paintings = new Map<string, RowPainting>();
  const sections = new Map<string, Host[]>();
  const visit = (box: Laid, surface: Surface, section: string | undefined) => {
    const meta = metaOf(box.element);
    const isSection = meta?.role === 'section';
    const within = isSection ? meta.surface : surface;
    const inSection = isSection ? box.element.id : section;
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
      const host: Host = {
        id: box.element.id,
        rect: box.rect,
        threshold: entrance.threshold,
        ms: entrance.ms,
        rise: entrance.riseCss * zoom,
        rows,
      };
      hosts.push(host);
      if (inSection !== undefined)
        sections.set(inSection, [...(sections.get(inSection) ?? []), host]);
    }
    for (const child of box.children) visit(child, within, inSection);
  };
  visit(laid, 'paper', undefined);
  return { hosts, paintings, sections };
}
