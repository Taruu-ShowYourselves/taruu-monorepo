'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { countOf, formatTimeLeft } from '@sync/civic/living-consensus/civic-format';
import type { Tally } from '@sync/civic/living-consensus/tally';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { useBoothFrame } from '@/hooks/useBoothFrame';
import { BENTO_LIMITS, type BoothVote } from '@/lib/home-bento';
import { navHref, type Locale } from '@/lib/i18n';
import { TallyBar } from './TallyBar';
import { Tag } from './type';
import styles from './Bento.module.css';

interface VoteBoothProps {
  readonly votes: readonly BoothVote[];
  readonly locale: Locale;
  /** The open count above the boxes, as the page prints it. */
  readonly count: ReactNode;
  /** What the tile prints with no vote open, or none readable. */
  readonly empty: ReactNode;
}

/**
 * The bento study's vote boxes (docs/LIVE_TALLY.md §5): one stream for every box
 * it prints, so each bar moves the moment a ballot lands in its vote. A vote
 * whose option set changes is re-read with the page; a dropped connection is
 * said, and the votes are read back when it returns. While the reader pauses
 * what is live, the booth prints one held frame: its boxes, their tallies,
 * the clock and the count above them, so a re-read that lands after the
 * pause moves nothing either.
 *
 * `?demo=1` swaps in the demo booth (`demo-booth.ts`): invented boxes fed by
 * an invented stream, stamped above the bars. The record is never mixed into
 * it, and it never reaches the record.
 */
export function VoteBooth({ votes, locale, count, empty }: VoteBoothProps) {
  const t = LIVE_TALLY_COPY[locale];
  const pathname = usePathname();
  const { frame, demo } = useBoothFrame(votes, { count, empty });
  // The record's read holds as many as the booth prints; the demo's invented set holds more.
  const boxes = frame.boxes.slice(0, BENTO_LIMITS.booth);

  if (boxes.length === 0) return <>{frame.empty}</>;

  return (
    <div className={styles.booth}>
      {demo ? (
        <p className={styles.boothDemo}>
          <Tag dot>{t.demoStamp}</Tag>
          <span>
            {t.demoNote} {/* The same page without the flag: the record. */}
            <Link href={pathname}>{t.demoExit}</Link>
          </span>
        </p>
      ) : (
        frame.count
      )}
      {frame.stream === 'reconnecting' ? (
        <p className={styles.boothStatus} role="status">
          {t.reconnecting}
        </p>
      ) : null}
      <ol className={styles.boothBoxes} aria-label={t.boothLabel}>
        {boxes.map(({ vote, tally }) => (
          <VoteBox
            key={vote.id}
            vote={vote}
            tally={tally}
            now={frame.now}
            locale={locale}
            invented={demo}
          />
        ))}
      </ol>
    </div>
  );
}

interface VoteBoxProps {
  readonly vote: BoothVote;
  readonly tally: Tally;
  readonly now: number | null;
  readonly locale: Locale;
  /** A demo box: no page to open. */
  readonly invented: boolean;
}

/**
 * One vote: its place, its question (the link to its live page), the bar,
 * and the facts that carry no stance: answers and time left. Its viewers
 * print on its page; the box does not listen for them (§3.2).
 */
function VoteBox({ vote, tally, now, locale, invented }: VoteBoxProps) {
  const t = LIVE_TALLY_COPY[locale];
  const left = now === null ? null : formatTimeLeft(vote.endDate, now, locale);

  return (
    <li className={styles.voteBox}>
      <p className={styles.voteBoxPlace}>{vote.place}</p>
      <h3 className={styles.voteBoxTitle}>
        {invented ? (
          vote.title
        ) : (
          <Link href={navHref(locale, `votes/${vote.id}`)} className={styles.voteBoxLink}>
            {vote.title}
          </Link>
        )}
      </h3>
      <TallyBar tally={tally} locale={locale} counts={false} />
      <p className={styles.voteBoxFacts}>
        {/* With none, the bar already says so. */}
        {tally.total > 0 ? <span>{t.votes(countOf(tally.total, locale))}</span> : null}
        {left ? <span>{t.closes(left)}</span> : null}
      </p>
    </li>
  );
}
