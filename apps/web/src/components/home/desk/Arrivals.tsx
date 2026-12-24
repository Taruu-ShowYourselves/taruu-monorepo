/**
 * The answers coming in (docs/HOME_VOTE_DESK.md §2, docs/HOME_CANVAS_BUILD.md
 * §4.1): each arrival's answer in its tone, who gave it and on what. An
 * answer on a ballot the surface does not reveal prints as "a new vote",
 * veiled with the rest of its split. A column of rows on the desk's ground;
 * on the hero's ticker the newest alone - who gave it, then the ballot - as
 * a picture of the stream: no screen reader hears an answer land (D7), the
 * chambers carry the split. No state.
 */
import type { DeskArrival } from '@sync/civic/living-consensus/demo-desk';
import { BREAKDOWN_COPY, valueLabel } from '@sync/civic/press/Breakdown.copy';
import { VOTE_DESK_COPY } from '@sync/civic/press/VoteDesk.copy';
import type { Locale } from '@/lib/i18n';
import type { DeskBallot } from '@/lib/vote-desk';
import { toneOf } from './tones';
import styles from './Arrivals.module.css';
import palette from './Tones.module.css';

export type ArrivalsLayout = 'column' | 'ticker';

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
  const whoOf = (arrival: DeskArrival): string =>
    `${arrival.town}, ${copy.arrivalAge(valueLabel(breakdownCopy, 'age', arrival.age))}`;
  const titleOf = (arrival: DeskArrival): string =>
    ballots.find((item) => item.id === arrival.voteId)?.title ?? '';

  if (layout === 'ticker') {
    const newest = arrivals[0];
    return newest ? (
      // Keyed by the newest, so each arrival steps in afresh.
      <p key={newest.tick} className={styles.ticker} aria-hidden="true">
        <b className={styles.tickerWho}>{whoOf(newest)}</b>
        <span className={styles.tickerWhat}>{titleOf(newest)}</span>
      </p>
    ) : null;
  }

  return (
    <ol className={styles.list}>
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
            <span className={styles.who}>{whoOf(arrival)}</span>
            <span className={styles.what}>{into?.title ?? ''}</span>
          </li>
        );
      })}
    </ol>
  );
}
