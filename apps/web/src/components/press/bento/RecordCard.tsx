import Link from 'next/link';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import { countOf, formatCivicDay } from '@sync/civic/living-consensus/civic-format';
import type { RecordState } from '@sync/civic/living-consensus/closed';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import { localePrefix, type Locale } from '@/lib/i18n';
import styles from './Bento.module.css';

/** What a record card prints of one vote. */
export interface RecordCardEntry {
  readonly id: string;
  readonly title: string;
  readonly town: string;
  readonly closedAt: string | null;
  readonly participants: number;
  readonly state: RecordState;
  /** The comments its source discussion drew, printed when the read carries it. */
  readonly discussion?: number;
}

/** A vote's state on the public record, stamped the one way every surface prints it. */
export function RecordStamp({ state, locale }: { readonly state: RecordState; readonly locale: Locale }) {
  return (
    <span className={styles.recordStamp} data-state={state}>
      {RECORD_COPY[locale].states[state]}
    </span>
  );
}

/**
 * One vote on the public record (docs/SITE_BENTO_LIVE.md §2): its state
 * stamped as what it is, the day it closed, its town, its title, its ballots
 * and the way to its record. A vote nobody answered is stamped "closed
 * without an answer" and carries no tally; participation alone never prints
 * as a decision.
 */
export function RecordCard({ entry, locale }: { readonly entry: RecordCardEntry; readonly locale: Locale }) {
  const t = RECORD_COPY[locale];
  const day = entry.closedAt ? formatCivicDay(entry.closedAt, locale) : null;
  const when = day === null ? null : entry.state === 'open' ? t.closesOn(day) : t.closedOn(day);
  return (
    <article className={styles.record} data-state={entry.state}>
      <header className={styles.recordHead}>
        <RecordStamp state={entry.state} locale={locale} />
        {when ? (
          <time dateTime={entry.closedAt ?? undefined} className={styles.recordWhen}>
            {when}
          </time>
        ) : null}
      </header>
      <MunicipalityLink name={entry.town} locale={locale} className={styles.recordTown} />
      <h3 className={styles.recordTitle}>{entry.title}</h3>
      <footer className={styles.recordFoot}>
        {entry.state === 'unanswered' ? null : (
          <span className={styles.recordBallots}>{t.ballots(countOf(entry.participants, locale))}</span>
        )}
        {entry.discussion === undefined ? null : (
          <span className={styles.recordBallots}>{t.discussed(countOf(entry.discussion, locale))}</span>
        )}
        <Link href={`${localePrefix(locale)}/votes/${entry.id}`} className={styles.recordLink}>
          {t.record}
        </Link>
      </footer>
    </article>
  );
}
