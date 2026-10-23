'use client';

import { motion } from 'framer-motion';
import { countOf, formatCount } from '@sync/civic/living-consensus/civic-format';
import type { Tally } from '@sync/civic/living-consensus/tally';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import { durations, easings } from '@sync/design-tokens/animations';
import type { Locale } from '@/lib/i18n';
import { useMotionAllowed } from './motion';
import styles from './Bento.module.css';

interface TallyBarProps {
  readonly tally: Tally;
  readonly locale: Locale;
  /** `box` for the opening's vote boxes, `page` for the vote's own page. */
  readonly size?: 'box' | 'page';
  /** Print each option's count beside its share; the boxes print shares only. */
  readonly counts?: boolean;
  /** The vote has closed: no answers is said as the record says it, not as "none yet". */
  readonly closed?: boolean;
  /** Name each option in the legend; a table that keys its options once prints shares only. */
  readonly labels?: boolean;
  /** What a bar with no split says, where its surface has its own words for it. */
  readonly emptyLabel?: string;
}

/**
 * A boundary's travel when a ballot lands: the slowest duration token on the
 * house curve, whose control points never leave [0, 1], so the bar never
 * passes the share and prints a split that never existed. Every bar that
 * prints a live share moves on it (docs/LIVE_TALLY.md §3).
 */
export const TALLY_TRAVEL = { duration: durations.slowest / 1000, ease: easings.press } as const;
/** Reduced motion: the boundary jumps to its share. */
export const TALLY_STILL = { duration: 0 } as const;

/**
 * The live tally's bar (docs/LIVE_TALLY.md §2, §3): every option as one
 * segment of one stacked bar, in authoring order, in the surface's one ink,
 * told apart by texture and named in the legend beside it. It prints at its
 * share on first paint; a boundary travels only when a count changes, and
 * with reduced motion it jumps. Zero answers print no split.
 */
export function TallyBar({
  tally,
  locale,
  size = 'box',
  counts = true,
  closed = false,
  labels = true,
  emptyLabel,
}: TallyBarProps) {
  const t = LIVE_TALLY_COPY[locale];
  const moving = useMotionAllowed();
  const empty = tally.total === 0;
  const none = emptyLabel ?? (closed ? RECORD_COPY[locale].states.unanswered : t.noVotes);
  // Read aloud as printed: with its counts where the bar prints them.
  const part = (segment: Tally['segments'][number]) =>
    counts
      ? t.partCounted(segment.label, segment.percent, countOf(segment.votes, locale))
      : t.part(segment.label, segment.percent);
  const label = empty
    ? none
    : t.barAria(t.votes(countOf(tally.total, locale)), tally.segments.map(part).join(', '));

  return (
    <figure className={styles.tally} data-size={size} data-empty={empty || undefined}>
      <div className={styles.tallyTrack} role="img" aria-label={label}>
        {empty
          ? null
          : tally.segments.map((segment) => (
              <motion.span
                key={segment.id}
                className={styles.tallySegment}
                data-texture={segment.position}
                initial={false}
                animate={{ width: `${segment.share * 100}%` }}
                transition={moving ? TALLY_TRAVEL : TALLY_STILL}
              />
            ))}
      </div>
      <figcaption className={styles.tallyLegend} aria-hidden>
        {empty ? (
          <span className={styles.tallyEmpty}>{none}</span>
        ) : (
          <ul className={styles.tallyKeys}>
            {tally.segments.map((segment) => (
              <li key={segment.id} className={styles.tallyKey}>
                <span className={styles.tallySwatch} data-texture={segment.position} />
                {labels ? <span className={styles.tallyLabel}>{segment.label}</span> : null}
                <b className={styles.tallyPercent}>{segment.percent}%</b>
                {counts ? (
                  <span className={styles.tallyCount}>{formatCount(segment.votes, locale)}</span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </figcaption>
    </figure>
  );
}

/**
 * The options of a set of bars, keyed once (a breakdown's rows print their
 * shares only): each option's texture and name, in authoring order. For the
 * eye; every bar names its own parts aloud.
 */
export function TallyKey({ tally }: { readonly tally: Tally }) {
  return (
    <div className={`${styles.tally} ${styles.tallyLegend}`} aria-hidden>
      <ul className={styles.tallyKeys}>
        {tally.segments.map((segment) => (
          <li key={segment.id} className={styles.tallyKey}>
            <span className={styles.tallySwatch} data-texture={segment.position} />
            <span className={styles.tallyLabel}>{segment.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
