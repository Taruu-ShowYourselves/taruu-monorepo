import { CIVIC_TIME_ZONE } from '@sync/shared';
import type { Locale } from '@/lib/i18n';
import {
  composeRecord,
  isUnanswered,
  sharesOf,
  type ClosedBallot,
} from '@/lib/living-consensus/closed';
import { countOf, formatCount } from '@/lib/living-consensus/civic-format';
import { CIVIC_VOTES } from '@/lib/living-consensus/params';
import type { CivicVotesCopy } from './copy';
import { Facts } from './Facts';
import styles from './CivicVotes.module.css';

interface Column {
  readonly key: string;
  readonly heading: string;
  /** The scope's closures, or null when they could not be read. */
  readonly ballots: readonly ClosedBallot[] | null;
}

const dateOf = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    timeZone: CIVIC_TIME_ZONE,
  }).format(new Date(iso));

/** One closure: when it closed, how many answered, and its final split - or that nobody answered. */
export function Closure({
  ballot,
  locale,
  t,
  stamped,
  titleAs: Title = 'h4',
}: {
  ballot: ClosedBallot;
  locale: Locale;
  t: CivicVotesCopy;
  /** Stamp an unanswered closure; off when the summary already says every one was. */
  stamped: boolean;
  titleAs?: 'h4' | 'h5';
}) {
  const shares = sharesOf(ballot);
  return (
    <li className={styles.closure}>
      <Facts className={styles.closureMeta}>
        <time dateTime={ballot.closedAt}>{t.closedOn(dateOf(ballot.closedAt, locale))}</time>
        {isUnanswered(ballot) ? null : (
          <span className={styles.nums}>
            {t.answeredCount(countOf(ballot.participants, locale))}
          </span>
        )}
      </Facts>
      <Title className={styles.rowTitle}>{ballot.title}</Title>
      {isUnanswered(ballot) ? (
        stamped ? <p className={styles.stampLine}>{t.closedEmpty}</p> : null
      ) : (
        <ul className={styles.results}>
          {ballot.results.map((result, index) => (
            <li key={result.id} className={styles.result}>
              <span className={styles.resultLabel}>{result.label}</span>
              <span className={styles.resultTrack} aria-hidden="true">
                <span
                  className={styles.resultBar}
                  style={{ inlineSize: `${(shares[index] ?? 0) * 100}%` }}
                />
              </span>
              <span className={styles.nums}>{formatCount(result.votes, locale)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * V7 - מה הוכרע. The record of what closed: the city's and the Knesset's
 * closures side by side, each with the window's count and how many closed
 * with no answer, then the latest closures - final counts in authoring order,
 * one ink, no winner. Ends on the open questions.
 */
export function ClosedRecord({
  columns,
  locale,
  t,
  openHref,
}: {
  columns: readonly Column[];
  locale: Locale;
  t: CivicVotesCopy;
  openHref: string;
}) {
  const days = countOf(CIVIC_VOTES.record.windowDays, locale);
  return (
    <div className={styles.record}>
      <div className={styles.agendaHead}>
        <h3 className={styles.concernsTitle}>{t.recordTitle}</h3>
        <p className={styles.deck}>{t.recordDeck}</p>
      </div>
      <div className={styles.recordColumns}>
        {columns.map((column) => {
          const record = column.ballots ? composeRecord(column.ballots) : null;
          // When every recent closure went unanswered the figure says so once.
          const stamped = record ? !record.recent.every(isUnanswered) : true;
          return (
            <section key={column.key} className={styles.recordColumn} aria-label={column.heading}>
              <h3 className={styles.chapterTitle}>{column.heading}</h3>
              {record === null ? (
                <p className={styles.notice}>{t.unavailable}</p>
              ) : record.closed === 0 ? (
                <p className={styles.figureNote}>{t.recordEmpty(days)}</p>
              ) : (
                <>
                  <div className={styles.recordSummary}>
                    <p className={styles.figure}>{formatCount(record.unanswered, locale)}</p>
                    <p className={styles.recordLine}>
                      {t.recordSummary(
                        countOf(record.unanswered, locale),
                        countOf(record.closed, locale),
                        days
                      )}
                    </p>
                  </div>
                  <ol className={styles.closures}>
                    {record.recent.map((ballot) => (
                      <Closure
                        key={ballot.id}
                        ballot={ballot}
                        locale={locale}
                        t={t}
                        stamped={stamped}
                      />
                    ))}
                  </ol>
                </>
              )}
            </section>
          );
        })}
      </div>
      <a className={styles.chapterMore} href={openHref}>
        {t.toOpen}
        <span aria-hidden="true">{locale === 'he' ? ' ←' : ' →'}</span>
      </a>
    </div>
  );
}
