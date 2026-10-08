import type { ReactNode } from 'react';
import { emphasisParts } from '@sync/civic/press/thesisBeats';
import { BENTO_LIMITS, type BentoLeader } from '@/lib/home-bento';
import type { Locale } from '@/lib/i18n';
import styles from './Bento.module.css';

/** A region's number, shown only in the wireframe print (docs/HOME_BENTO_STUDY.md §3). */
/** The kit's visually hidden text: read by screen readers, never seen. */
export const srOnlyClass = styles.srOnly;
/** A media tile that holds a map: the map between its notch and its legend. */
export const mapTileClass = styles.mapTile;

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

/** The headline, its stressed run set as a chip, closed by a dot-mosaic chip. */
export function Headline({
  text,
  className,
  mosaic = true,
}: {
  readonly text: string;
  readonly className?: string;
  readonly mosaic?: boolean;
}) {
  return (
    <h1 className={className}>
      {emphasisParts(text).map(({ text: part, stressed }, index) =>
        stressed ? (
          <span key={index} className={styles.chip}>
            {part}
          </span>
        ) : (
          <span key={index}>{part}</span>
        )
      )}
      {mosaic ? (
        <span className={styles.mosaicChip} aria-hidden>
          <DotDisc />
        </span>
      ) : null}
    </h1>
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
      dots.push({ x: col, y: row, r: 0.5 * Math.sqrt(coverage), spot: (row * 7 + col * 3) % 5 === 0 });
    }
  }
  return dots;
}

export function DotDisc({ rings = 5, className }: { readonly rings?: number; readonly className?: string }) {
  const size = rings * 2 + 1;
  return (
    <svg className={className} viewBox={`${-rings - 0.5} ${-rings - 0.5} ${size} ${size}`} aria-hidden>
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
export function DotColumns({ leaders, label }: { readonly leaders: readonly BentoLeader[]; readonly label: string }) {
  const top = leaders[0]?.voters ?? 0;
  const rows = 9;
  const perLeader = 3;
  const cols = Math.max(leaders.length, 1) * perLeader;
  return (
    <svg className={styles.dotColumns} viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" role="img" aria-label={label}>
      {Array.from({ length: cols }, (_, col) => {
        const leader = leaders[Math.floor(col / perLeader)];
        // An authority's three columns step down a little, so a block reads as a stack, not a slab.
        const step = 1 - (col % perLeader) * 0.12;
        const lit = leader && top > 0 ? Math.max(1, Math.round((leader.voters / top) * rows * step)) : 0;
        return Array.from({ length: rows }, (_, row) => {
          const on = rows - row <= lit;
          return (
            <circle
              key={`${col}:${row}`}
              cx={col + 0.5}
              cy={row + 0.5}
              r={on ? 0.36 : 0.12}
              className={on && row === rows - lit ? styles.dotSpot : on ? styles.dotInk : styles.dotFaint}
            />
          );
        });
      })}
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
            <span className={styles.barFill} style={{ blockSize: `${(leader.voters / top) * 100}%` }} />
          </span>
          <span className={styles.barPlace}>{leader.place}</span>
        </li>
      ))}
    </ol>
  );
}

/** The orbit: three live figures set on an arc around the dot globe. */
export function Orbit({ items }: { readonly items: readonly { readonly key: string; readonly figure: ReactNode; readonly label: string }[] }) {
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
      <path d="M3 8h10M9 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The diagonal "open" arrow of a hotspot pin. */
export function OpenArrow({ className }: { readonly className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" aria-hidden>
      <path d="M5 11l6-6M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
