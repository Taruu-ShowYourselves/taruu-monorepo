import type { ReactNode } from 'react';
import Link from 'next/link';
import { figureRuns } from '@sync/civic/living-consensus/civic-format';
import { plainOf } from '@sync/civic/press/thesisBeats';
import { ScoreText } from '@/components/uikit/score-text';
import { scoreBand, trackGeometry } from '@/lib/civic/score';
import { BENTO_LIMITS, type BentoLeader } from '@/lib/home-bento';
import type { Locale } from '@/lib/i18n';
import styles from './Bento.module.css';

/** A region's number, shown only in the wireframe print (docs/HOME_BENTO_STUDY.md §3). */
/** The kit's visually hidden text: read by screen readers, never seen. */
export const srOnlyClass = styles.srOnly;
/** A media tile that holds a map: the map between its notch and its legend. */
export const mapTileClass = styles.mapTile;
/** A media tile the reader works, its notches in its flow (see `.stageTile`). */
export const stageTileClass = styles.stageTile;
/** With `stageTileClass`: the stage tile takes the sheet's own tracks, for its pockets. */
export const stageTracksClass = styles.stageTracks;
/** The live dot: it breathes, and holds still under reduced motion and in the wire print. */
export const pulseDotClass = styles.pulseDot;

export function Mark({ n }: { readonly n: number }) {
  return (
    <i className={styles.mark} data-mark={n} aria-hidden>
      {n}
    </i>
  );
}

const numberFormatOf = (locale: Locale) =>
  new Intl.NumberFormat(locale === 'he' ? 'he-IL' : 'en-IL');

/** A live figure, or the withheld label when the reads cannot vouch for one. */
export function Figure({
  value,
  locale,
  withheld,
  className,
}: {
  readonly value: number | null;
  readonly locale: Locale;
  readonly withheld: string;
  readonly className?: string;
}) {
  return value === null ? (
    <span className={`${className ?? ''} ${styles.withheld}`}>{withheld}</span>
  ) : (
    <span className={className}>{numberFormatOf(locale).format(value)}</span>
  );
}

/** One figure of a readout. */
export interface ReadoutRow {
  readonly key: string;
  readonly label: string;
  readonly figure: ReactNode;
  /** The figure moves with each reading of the ledger, rather than holding the page's print. */
  readonly live?: boolean;
}

/**
 * A readout (docs/SITE_BENTO_LIVE.md §3): each figure over its label, two by
 * two, on a hairline. Where live and printed figures share one, a live
 * figure carries the live dot and says so to a screen reader
 * (`liveLabel`), and the tile says when the rest were printed.
 */
export function Readout({
  rows,
  liveLabel,
}: {
  readonly rows: readonly ReadoutRow[];
  readonly liveLabel?: string;
}) {
  return (
    <dl className={styles.readout}>
      {rows.map((row) => (
        <div key={row.key} className={styles.readoutRow}>
          <dt className={styles.readoutLabel}>
            {row.live ? <i className={styles.pulseDot} aria-hidden /> : null}
            {row.label}
            {row.live && liveLabel ? (
              <span className={styles.srOnly}>{`, ${liveLabel}`}</span>
            ) : null}
          </dt>
          <dd className={styles.readoutFigure}>{row.figure}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A line of copy in its line's own type, each figure in it set in the
 * figure role (`figureRuns`): tabular digits, never a word on a tinted mark.
 */
export function FigureLine({ text }: { readonly text: string }) {
  return (
    <>
      {figureRuns(text).map((run, index) =>
        run.figure ? (
          <span key={index} className={styles.lineFigure}>
            {run.text}
          </span>
        ) : (
          run.text
        )
      )}
    </>
  );
}

/**
 * The headline in one ink (docs/HOME_SPOTLIGHT.md §4): the copy's stress
 * marks read as plain words, its figures in the figure role (`FigureLine`),
 * closed by a dot-mosaic chip where the page asks for one.
 */
export function Headline({
  text,
  className,
  mosaic = true,
  as: Element = 'h1',
}: {
  readonly text: string;
  readonly className?: string;
  readonly mosaic?: boolean;
  /** The page's one h1 is its opening's; a sheet's headline is an h2. */
  readonly as?: 'h1' | 'h2';
}) {
  return (
    <Element className={className}>
      <FigureLine text={plainOf(text)} />
      {mosaic ? (
        <span className={styles.mosaicChip} aria-hidden>
          <DotDisc />
        </span>
      ) : null}
    </Element>
  );
}

/** Points of a dotted disc, lit from one side: the riso globe and the mosaic chip. */
function discDots(rings: number) {
  const dots: { x: number; y: number; r: number; spot: boolean }[] = [];
  for (let row = -rings; row <= rings; row += 1) {
    for (let col = -rings; col <= rings; col += 1) {
      const d = Math.hypot(row, col) / rings;
      if (d > 1) continue;
      // Shade by distance from the upper-start light, as a sphere would.
      const light = Math.hypot(col + rings * 0.35, row + rings * 0.35) / (rings * 1.6);
      const coverage = Math.min(1, 0.2 + light * 0.8) * Math.sqrt(1 - d * d * 0.6);
      dots.push({
        x: col,
        y: row,
        r: 0.5 * Math.sqrt(coverage),
        spot: (row * 7 + col * 3) % 5 === 0,
      });
    }
  }
  return dots;
}

export function DotDisc({
  rings = 5,
  className,
}: {
  readonly rings?: number;
  readonly className?: string;
}) {
  const size = rings * 2 + 1;
  return (
    <svg
      className={className}
      viewBox={`${-rings - 0.5} ${-rings - 0.5} ${size} ${size}`}
      aria-hidden
    >
      {discDots(rings).map((dot) => (
        <circle
          key={`${dot.x}:${dot.y}`}
          cx={dot.x}
          cy={dot.y}
          r={dot.r}
          className={dot.spot ? styles.dotSpot : styles.dotInk}
        />
      ))}
    </svg>
  );
}

/**
 * Columns of dots, one per cleared authority, standing as high as its share
 * of the leader: the promo's art, from the same figures as the bars.
 */
export function DotColumns({
  leaders,
  label,
}: {
  readonly leaders: readonly BentoLeader[];
  readonly label: string;
}) {
  const top = leaders[0]?.voters ?? 0;
  const rows = 9;
  const perLeader = 3;
  const cols = Math.max(leaders.length, 1) * perLeader;
  return (
    <svg
      className={styles.dotColumns}
      viewBox={`0 0 ${cols} ${rows}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {Array.from({ length: cols }, (_, col) => {
        const leader = leaders[Math.floor(col / perLeader)];
        // An authority's three columns step down a little, so a block reads as a stack, not a slab.
        const step = 1 - (col % perLeader) * 0.12;
        const lit =
          leader && top > 0 ? Math.max(1, Math.round((leader.voters / top) * rows * step)) : 0;
        return Array.from({ length: rows }, (_, row) => {
          const on = rows - row <= lit;
          return (
            <circle
              key={`${col}:${row}`}
              cx={col + 0.5}
              cy={row + 0.5}
              r={on ? 0.36 : 0.12}
              className={
                on && row === rows - lit ? styles.dotSpot : on ? styles.dotInk : styles.dotFaint
              }
            />
          );
        });
      })}
    </svg>
  );
}

/** A count as a row of press dots, `lit` of `dots` inked from the line's start. */
export function DotMeter({ lit, dots }: { readonly lit: number; readonly dots: number }) {
  return (
    <svg
      className={styles.dotMeter}
      viewBox={`0 0 ${dots} 1`}
      preserveAspectRatio="xMinYMid meet"
      aria-hidden
    >
      {Array.from({ length: dots }, (_, index) => (
        <circle
          key={index}
          cx={index + 0.5}
          cy={0.5}
          r={index < lit ? 0.36 : 0.12}
          className={index < lit ? styles.dotInk : styles.dotFaint}
        />
      ))}
    </svg>
  );
}

/** The leaders as vertical bars, each a column of press dots up to its share. */
export function Bars({
  leaders,
  locale,
  withheld,
  unit,
}: {
  readonly leaders: readonly BentoLeader[];
  readonly locale: Locale;
  readonly withheld: string;
  /** Read after each figure: what the number counts. */
  readonly unit: string;
}) {
  if (leaders.length === 0) {
    // Withheld: the tracks stand empty under the label, so the card keeps its shape.
    return (
      <div className={styles.barsWithheld}>
        <ol className={styles.bars} aria-hidden>
          {Array.from({ length: BENTO_LIMITS.leaders }, (_, index) => (
            <li key={index} className={styles.barItem}>
              <span className={styles.barTrack} />
            </li>
          ))}
        </ol>
        <p className={styles.withheld}>{withheld}</p>
      </div>
    );
  }
  const top = leaders[0]?.voters ?? 1;
  const format = numberFormatOf(locale);
  return (
    <ol className={styles.bars}>
      {leaders.map((leader) => (
        <li key={leader.place} className={styles.barItem}>
          <span className={styles.barValue}>
            {format.format(leader.voters)}
            <span className={styles.srOnly}> {unit}</span>
          </span>
          <span className={styles.barTrack} aria-hidden>
            <span
              className={styles.barFill}
              style={{ blockSize: `${(leader.voters / top) * 100}%` }}
            />
          </span>
          <span className={styles.barPlace}>{leader.place}</span>
        </li>
      ))}
    </ol>
  );
}

/** The orbit: three live figures set on an arc around the dot globe. */
export function Orbit({
  items,
}: {
  readonly items: readonly {
    readonly key: string;
    readonly figure: ReactNode;
    readonly label: string;
  }[];
}) {
  return (
    <div className={styles.orbit}>
      <svg className={styles.orbitRing} viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r="48" className={styles.orbitOuter} />
        <circle cx="50" cy="50" r="36" className={styles.orbitInner} />
      </svg>
      <DotDisc rings={9} className={styles.globe} />
      <ul className={styles.orbitItems}>
        {items.map((item, index) => (
          <li key={item.key} className={styles.orbitItem} data-at={index}>
            <i className={styles.orbitPin} aria-hidden />
            <strong>{item.figure}</strong>
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The direction-aware "go" arrow: it points along the reading direction. */
export function Arrow({ className }: { readonly className?: string }) {
  return (
    <svg className={`${styles.arrow} ${className ?? ''}`} viewBox="0 0 16 16" aria-hidden>
      <path
        d="M3 8h10M9 4l4 4-4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** The diagonal "open" arrow of a hotspot pin. */
export function OpenArrow({ className }: { readonly className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden>
      <path
        d="M5 11l6-6M6 5h5v5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** One signed score on the shared −100..+100 scale; null where it is not measured. */
export interface SignedScore {
  readonly key: string;
  readonly label: string;
  readonly score: number | null;
}

/**
 * Signed scores as columns (the PillarCap chart): zero drawn across the
 * middle, each bar run from zero up or down to its score, so its length is
 * the deviation, on the same geometry as the profiles' tracks. An
 * unmeasured score stands as an empty track under its word, never a value.
 */
export function ScoreColumns({
  scores,
  unmeasured,
  label,
}: {
  readonly scores: readonly SignedScore[];
  /** The word an unmeasured score prints. */
  readonly unmeasured: string;
  readonly label: string;
}) {
  return (
    <ol className={styles.scoreColumns} aria-label={label}>
      {scores.map(({ key, label: name, score }) => {
        const { from, span } = trackGeometry(score);
        return (
          <li
            key={key}
            className={styles.scoreColumn}
            data-band={scoreBand(score)}
            data-thesis-metric
          >
            <b className={styles.scoreColumnValue}>
              {score === null ? unmeasured : <ScoreText score={score} />}
            </b>
            <span
              className={styles.scoreColumnTrack}
              data-empty={score === null ? '' : undefined}
              aria-hidden
            >
              <i
                className={styles.scoreColumnFill}
                style={{ ['--from' as string]: `${from}%`, ['--span' as string]: `${span}%` }}
              />
              <i className={styles.scoreColumnZero} />
            </span>
            <span className={styles.scoreColumnLabel}>{name}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Where an inset or a hotspot sits in its media tile, by logical corner. */
export type InsetCorner = 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end';

/**
 * A glass card set into a media tile (the PillarCap proof card): the
 * evidence the media stands for, legible over its field, at a corner the
 * field leaves open. It floats inside the tile and never sizes it.
 */
export function Inset({
  at = 'bottom-start',
  label,
  children,
}: {
  readonly at?: InsetCorner;
  readonly label?: string;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={styles.inset}
      data-at={at}
      role={label ? 'group' : undefined}
      aria-label={label}
    >
      {children}
    </div>
  );
}

/**
 * A hotspot (the PillarCap pin and label): a pin and a short label set on a
 * media tile at a logical corner, naming what the field stands for. Without
 * `href` it is print, not a control: the tile beside it carries the link,
 * so a route is read and followed once. With one it is the link to the
 * place it names.
 */
export function Hotspot({
  at = 'top-start',
  href,
  children,
}: {
  readonly at?: InsetCorner;
  readonly href?: string;
  readonly children: ReactNode;
}) {
  return href === undefined ? (
    <span className={styles.hotspot} data-at={at} aria-hidden>
      <i className={styles.hotspotPin} />
      {children}
    </span>
  ) : (
    <Link href={href} className={styles.hotspot} data-at={at}>
      <i className={styles.hotspotPin} aria-hidden />
      {children}
    </Link>
  );
}
