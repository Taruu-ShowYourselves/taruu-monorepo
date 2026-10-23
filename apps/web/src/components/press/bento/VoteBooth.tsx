'use client';

import { useMemo, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { countOf, formatTimeLeft } from '@sync/civic/living-consensus/civic-format';
import { DEMO_BOOTH } from '@sync/civic/living-consensus/demo-booth';
import { tallyOf } from '@sync/civic/living-consensus/tally';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { useDemoRequested } from '@/hooks/useDemoRequested';
import { useDemoTallies } from '@/hooks/useDemoTallies';
import { useLiveTallies } from '@/hooks/useLiveTallies';
import { useVotePresence } from '@/hooks/useVotePresence';
import type { BoothVote } from '@/lib/home-bento';
import { navHref, type Locale } from '@/lib/i18n';
import { TallyBar } from './TallyBar';
import { Tag } from './type';
import styles from './Bento.module.css';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const onMinute = (tick: () => void): (() => void) => {
  const id = setInterval(tick, MINUTE_MS);
  return () => clearInterval(id);
};
/** The current minute, so the snapshot holds still between ticks. */
const thisMinute = (): number => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
/** The server and the first paint print no time left rather than a wrong one. */
const noClock = (): null => null;

/** The demo's invented boxes, closing their days from the moment they are printed. */
const demoBoothAt = (now: number): BoothVote[] =>
  DEMO_BOOTH.map((vote) => ({
    id: vote.id,
    title: vote.title,
    place: vote.place,
    endDate: new Date(now + vote.daysLeft * DAY_MS).toISOString(),
    reopenedAt: null,
    options: vote.options,
  }));

interface VoteBoothProps {
  readonly votes: readonly BoothVote[];
  readonly locale: Locale;
  /** The open count above the boxes, as the page prints it. */
  readonly count: ReactNode;
  /** What the tile prints with no vote open, or none readable. */
  readonly empty: ReactNode;
}

/**
 * The opening's vote boxes (docs/LIVE_TALLY.md §5): one stream for every box
 * it prints, so each bar moves the moment a ballot lands in its vote. A vote
 * whose option set changes is re-read with the page; a dropped connection is
 * said, and the counts are read back when it returns.
 *
 * `?demo=1` swaps in the demo booth (`demo-booth.ts`): invented boxes fed by
 * an invented stream, stamped above the bars. The record is never mixed into
 * it, and it never reaches the record.
 */
export function VoteBooth({ votes, locale, count, empty }: VoteBoothProps) {
  const t = LIVE_TALLY_COPY[locale];
  const router = useRouter();
  const pathname = usePathname();
  const demo = useDemoRequested();
  const now = useSyncExternalStore(onMinute, thisMinute, noClock);
  const shown = useMemo(
    () => (demo ? (now === null ? [] : demoBoothAt(now)) : votes),
    [demo, now, votes]
  );
  const liveIds = useMemo(() => (demo ? [] : votes.map((vote) => vote.id)), [demo, votes]);
  const live = useLiveTallies(liveIds, { onMembership: () => router.refresh() });
  const invented = useDemoTallies(demo);
  const counts = demo ? invented : live.counts;

  if (shown.length === 0) return <>{empty}</>;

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
        count
      )}
      {!demo && live.status === 'reconnecting' ? (
        <p className={styles.boothStatus} role="status">
          {t.reconnecting}
        </p>
      ) : null}
      <ol className={styles.boothBoxes} aria-label={t.boothLabel}>
        {shown.map((vote) => (
          <VoteBox
            key={vote.id}
            vote={vote}
            counts={counts}
            now={now}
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
  readonly counts: ReadonlyMap<string, number>;
  readonly now: number | null;
  readonly locale: Locale;
  /** A demo box: no page to open, no viewers to listen to. */
  readonly invented: boolean;
}

/**
 * One vote: its place, its question (the link to its live page), the bar,
 * and the facts that carry no stance: answers, viewers, time left. The box
 * listens to its vote's viewers without being counted among them.
 */
function VoteBox({ vote, counts, now, locale, invented }: VoteBoxProps) {
  const t = LIVE_TALLY_COPY[locale];
  const tally = useMemo(() => tallyOf(vote.options, counts), [vote.options, counts]);
  const viewing = useVotePresence(invented ? null : vote.id, { track: false });
  const left = now === null ? null : formatTimeLeft(vote.endDate, now, locale);

  return (
    <li className={styles.voteBox}>
      <p className={styles.voteBoxPlace}>{vote.place}</p>
      <h3 className={styles.voteBoxTitle}>
        {invented ? (
          vote.title
        ) : (
          <Link href={navHref(locale, `/votes/${vote.id}`)} className={styles.voteBoxLink}>
            {vote.title}
          </Link>
        )}
      </h3>
      <TallyBar tally={tally} locale={locale} counts={false} />
      <p className={styles.voteBoxFacts}>
        {/* With none, the bar already says so. */}
        {tally.total > 0 ? <span>{t.votes(countOf(tally.total, locale))}</span> : null}
        {viewing ? <span>{t.viewing(countOf(viewing, locale))}</span> : null}
        {left ? <span>{t.closes(left)}</span> : null}
      </p>
    </li>
  );
}
