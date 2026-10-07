import type { ReactNode } from 'react';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Tile, type TileKind } from '@/components/press/bento/Tile';
import { BigFigure, Kicker, Lede } from '@/components/press/bento/type';
import bento from '@/components/press/bento/Bento.module.css';
import { trackGeometry, scoreBand } from '@/lib/civic/score';
import type { Locale } from '@/lib/i18n';
import { plateOf, type PlateName } from './plates';
import styles from './Government.module.css';

interface FigureTileProps {
  readonly area: string;
  readonly mark: number;
  readonly kind?: TileKind;
  readonly label: string;
  /** The figure, already set: a `Figure` (live or withheld) or a formatted score. */
  readonly figure: ReactNode;
  readonly note?: string;
  readonly children?: ReactNode;
}

/** One counted figure in a tile: what it counts, the number, what it was read from. */
export function FigureTile({ area, mark, kind = 'paper', label, figure, note, children }: FigureTileProps) {
  return (
    <Tile area={area} kind={kind} mark={mark} className={styles.figureTile}>
      <Kicker>{label}</Kicker>
      <BigFigure className={styles.figureValue}>{figure}</BigFigure>
      {note ? <Lede className={styles.figureNote}>{note}</Lede> : null}
      {children}
    </Tile>
  );
}

interface PlateTileProps {
  readonly area: string;
  readonly mark: number;
  readonly locale: Locale;
  readonly plate: PlateName;
  readonly className?: string;
  readonly children?: ReactNode;
}

/** A media tile printing one of the existing plates as a riso field. */
export function PlateTile({ area, mark, locale, plate, className, children }: PlateTileProps) {
  const { src, alt } = plateOf(locale, plate);
  return (
    <Tile area={area} kind="media" mark={mark} className={className}>
      <RisoField src={fieldSrcOf(src, alt)} alt={alt} className={bento.field} />
      {children}
    </Tile>
  );
}

/**
 * The signed −100..+100 track on its own, for a score set large beside it:
 * zero drawn, the bar run from zero out to the score, nothing for an
 * unmeasured one.
 */
export function ScoreTrack({
  score,
  scaleMin,
  scaleMax,
}: {
  readonly score: number | null;
  readonly scaleMin: string;
  readonly scaleMax: string;
}) {
  const { from, span } = trackGeometry(score);
  return (
    <div className={styles.plateTrack} data-band={scoreBand(score)} aria-hidden>
      <span className={`${styles.track}${score === null ? ` ${styles.trackEmpty}` : ''}`}>
        <span
          className={styles.trackFill}
          style={{ ['--from' as string]: `${from}%`, ['--span' as string]: `${span}%` }}
        />
        <span className={styles.trackZero} />
      </span>
      <span className={styles.scaleRow}>
        <span>{scaleMin}</span>
        <span>0</span>
        <span>{scaleMax}</span>
      </span>
    </div>
  );
}
