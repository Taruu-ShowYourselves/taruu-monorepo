import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react';
import styles from './Bento.module.css';

/**
 * The compositions (docs/SITE_BENTO.md §2). Each is a named grid; a
 * page's tiles take its areas.
 *
 *   triptych  lead · hero · side
 *   notch     slab beside a rail of a · b · c
 *   ribbon    head · media / ctrl · note · wide
 *   split     slab · a / text · b
 *   column    head · strip · foot beside a tall
 *   mosaic    head over a · b · c / d · e · f, beside a tall
 *   spotlight the open votes in the notched opening: the slab, its plate the
 *             ground the spotlight and its cascade stand on, beside a side
 *             column of the head over the lede (docs/HOME_SPOTLIGHT.md §3.1)
 *   solo      one area, for a section that is itself a composed desk (the
 *             tabbed desk's own bento tiling, the live map desk)
 *   board     the national status board: a head and a readout beside a
 *             slab, the slab mirrored in the band below, a rail across the
 *             foot (docs/HOME_SHEETS.md §3.6)
 */
export type Composition =
  | 'triptych'
  | 'notch'
  | 'ribbon'
  | 'split'
  | 'column'
  | 'mosaic'
  | 'spotlight'
  | 'solo'
  | 'board';

/** The areas each composition names, for the tiles a page places in it. */
export const AREAS = {
  triptych: ['lead', 'hero', 'side'],
  notch: ['slab', 'a', 'b', 'c'],
  ribbon: ['head', 'media', 'ctrl', 'note', 'wide'],
  split: ['slab', 'text', 'a', 'b'],
  column: ['head', 'strip', 'foot', 'tall'],
  mosaic: ['head', 'a', 'b', 'c', 'd', 'e', 'f', 'tall'],
  spotlight: ['slab', 'head', 'lede'],
  solo: ['main'],
  board: ['nhead', 'nslab', 'nfig', 'mhead', 'mslab', 'mfig', 'mrail'],
} as const satisfies Record<Composition, readonly string[]>;

export type AreaOf<C extends Composition> = (typeof AREAS)[C][number];

interface SheetProps extends Omit<
  ComponentPropsWithoutRef<'section'>,
  'aria-label' | 'children' | 'className'
> {
  readonly composition: Composition;
  /** An opening is one viewport high; a band is as tall as its content. */
  readonly height?: 'opening' | 'band';
  /** The section's accessible name. */
  readonly label: string;
  readonly id?: string;
  /** A page's own tuning of the composition's tracks, layered after the kit's. */
  readonly className?: string;
  readonly children: ReactNode;
}

/** One composition on paper: a section of a bento page. */
export function Sheet({
  composition,
  height = 'band',
  label,
  id,
  className,
  children,
  ...attributes
}: SheetProps) {
  return (
    <section
      {...attributes}
      id={id}
      aria-label={label}
      className={[styles.sheet, styles[composition], className].filter(Boolean).join(' ')}
      data-height={height}
      data-composition={composition}
    >
      {children}
    </section>
  );
}

/** The grid area a tile takes, set as a custom property so narrow screens can release it. */
export const areaStyle = (area: string): CSSProperties => ({ ['--area' as string]: area });
