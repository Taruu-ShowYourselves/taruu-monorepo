import type { ElementType, ReactNode } from 'react';
import { areaStyle } from './Sheet';
import { Mark } from './parts';
import styles from './Bento.module.css';

/**
 * A tile's surface (docs/SITE_BENTO.md §3):
 *   paper  the sheet's own paper, a hairline when it needs an edge
 *   media  a riso field fills it; clips its overflow
 *   spot   press red, paper type: the one accent, one per screen
 *   ink    ink ground, paper type: a figure or an ask that has to stop the eye
 *   glass  the one floating live surface on a screen
 *   bare   no surface: type straight on the sheet
 */
export type TileKind = 'paper' | 'media' | 'spot' | 'ink' | 'glass' | 'bare';

/** Where a notch is cut: a logical corner, or the head's centre. */
export type NotchCorner = 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end' | 'top-center';

interface NotchProps {
  readonly corner: NotchCorner;
  /**
   * A pocket: in a stage tile across the sheet's tracks (`stageTracksClass`)
   * the cut fills the track at its corner, so its edge is that track's line.
   */
  readonly fill?: boolean;
  /** The notch's own region number in the wireframe print. */
  readonly mark?: number;
  readonly label?: string;
  readonly children: ReactNode;
}

/**
 * Paper cut into a tile: the box takes the sheet's colour and two fillets
 * round the tile's corners where it turns around the box.
 */
export function Notch({ corner, fill = false, mark, label, children }: NotchProps) {
  return (
    <div
      className={styles.cut}
      data-corner={corner}
      data-fill={fill ? '' : undefined}
      role={label ? 'group' : undefined}
      aria-label={label}
    >
      {mark !== undefined ? <Mark n={mark} /> : null}
      {children}
    </div>
  );
}

interface TileProps {
  readonly area: string;
  readonly kind?: TileKind;
  /** The tile's region number in the wireframe print. */
  readonly mark?: number;
  readonly as?: ElementType;
  /** An anchor a link lands on, where the tile opens a part of its sheet. */
  readonly id?: string;
  readonly label?: string;
  readonly labelledBy?: string;
  readonly className?: string;
  readonly children?: ReactNode;
}

/** One region of a composition. */
export function Tile({
  area,
  kind = 'paper',
  mark,
  as: Element = 'div',
  id,
  label,
  labelledBy,
  className,
  children,
}: TileProps) {
  return (
    <Element
      id={id}
      className={`${styles.tile} ${className ?? ''}`}
      data-kind={kind}
      data-area={area}
      style={areaStyle(area)}
      aria-label={label}
      aria-labelledby={labelledBy}
    >
      {mark !== undefined ? <Mark n={mark} /> : null}
      {children}
    </Element>
  );
}
