/**
 * The answers coming in (docs/HOME_VOTE_DESK.md §2): each arrival's answer
 * in its tone, who gave it and on what. An answer on a ballot the surface
 * does not reveal prints as "a new vote", veiled with the rest of its
 * split. A column of rows on the desk's ground; one line on the hero, the
 * newest stepping in from the reading side's start. No state.
 */
import type { DeskArrival } from '@sync/civic/living-consensus/demo-desk';
import { BREAKDOWN_COPY, valueLabel } from '@sync/civic/press/Breakdown.copy';
import { VOTE_DESK_COPY } from '@sync/civic/press/VoteDesk.copy';
import type { Locale } from '@/lib/i18n';
import type { DeskBallot } from '@/lib/vote-desk';
import { toneOf } from './tones';
import styles from './Arrivals.module.css';
import palette from './Tones.module.css';

export type ArrivalsLayout = 'column' | 'line';

interface ArrivalsProps {
  readonly locale: Locale;
  /** Newest first. */
  readonly arrivals: readonly DeskArrival[];
  /** The ballots the arrivals may land in, for their titles and the answers' labels. */
  readonly ballots: readonly DeskBallot[];
  /** Whether an arrival's answer prints; one that does not reads as a new vote. */
  readonly revealed: (voteId: string) => boolean;
  readonly layout?: ArrivalsLayout;
}

export function Arrivals({
  locale,
  arrivals,
  ballots,
  revealed,
  layout = 'column',
}: ArrivalsProps) {
  const copy = VOTE_DESK_COPY[locale];
  const breakdownCopy = BREAKDOWN_COPY[locale];
  const line = layout === 'line';

  return (
    // A line steps once per arrival: keyed by the newest, every card starts
    // one place back and slides into its own.
    <ol key={line ? arrivals[0]?.tick : undefined} className={line ? styles.line : styles.list}>
      {arrivals.map((arrival) => {
        const into = ballots.find((item) => item.id === arrival.voteId);
        const shown = revealed(arrival.voteId);
        return (
          <li key={arrival.tick} className={styles.arrival}>
            <span
              className={`${styles.answer} ${palette.tone}`}
              data-tone={shown ? toneOf(arrival.position) : 'veiled'}
            >
              {shown
                ? into?.options.find((option) => option.id === arrival.optionId)?.label
                : copy.arrivalVeiled}
            </span>
            <span className={styles.who}>
              {arrival.town}, {copy.arrivalAge(valueLabel(breakdownCopy, 'age', arrival.age))}
            </span>
            <span className={styles.what}>{into?.title ?? ''}</span>
          </li>
        );
      })}
    </ol>
  );
}
