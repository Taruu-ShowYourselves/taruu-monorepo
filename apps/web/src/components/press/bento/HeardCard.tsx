import { CIVIC_CATEGORY_LABELS } from '@sync/shared';
import { HEARD_COPY } from '@sync/civic/press/Heard.copy';
import { countOf, formatCivicDay } from '@sync/civic/living-consensus/civic-format';
import type { HeardTopic } from '@sync/civic/living-consensus/heard';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import type { Locale } from '@/lib/i18n';
import styles from './Bento.module.css';

/**
 * One topic heard in a town (docs/SITE_BENTO_LIVE.md §2), in the record's
 * card: stamped "heard", never "open"; the day it was heard, its town and
 * category, its title, the machine summary of the discussion, and the
 * comments and reactions that discussion drew. It is not a vote, so it carries no tally and no
 * result link.
 */
export function HeardCard({ topic, locale }: { readonly topic: HeardTopic; readonly locale: Locale }) {
  const t = HEARD_COPY[locale];
  return (
    <article className={styles.record} data-state="heard">
      <header className={styles.recordHead}>
        <span className={styles.recordStamp}>{t.stamp}</span>
        <time dateTime={topic.heardAt} className={styles.recordWhen}>
          {formatCivicDay(topic.heardAt, locale)}
        </time>
      </header>
      <p className={styles.recordPlace}>
        <MunicipalityLink name={topic.town} locale={locale} className={styles.recordTown} />
        {topic.category ? <span>{CIVIC_CATEGORY_LABELS[topic.category][locale]}</span> : null}
      </p>
      <div className={styles.recordBody}>
        <h3 className={styles.recordTitle}>{topic.title}</h3>
        {topic.summary ? <p className={styles.recordSummary}>{topic.summary}</p> : null}
      </div>
      <footer className={styles.recordFoot}>
        <span className={styles.recordBallots}>{t.comments(countOf(topic.comments, locale))}</span>
        <span className={styles.recordBallots}>{t.reactions(countOf(topic.reactions, locale))}</span>
      </footer>
    </article>
  );
}
