import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import { RECORD_DESK } from '@/lib/living-consensus/params';
import { navHref, type Locale } from '@/lib/i18n';
import { RecordCard } from '@/components/press/bento/RecordCard';
import { Cta, Kicker, Lede } from '@/components/press/bento/type';
import type { RecordScope } from '@sync/shared/contracts';
import { latestClosures } from '@/server/read/latest-closures';
import styles from '@/components/press/bento/Bento.module.css';

/**
 * A desk with nothing open (docs/SITE_BENTO_LIVE.md §2): it leads with the
 * record instead, under its true label. The latest closures of its scope,
 * each stamped with its state, and the way to the whole closed record. It
 * never relabels a closed vote as open; a failed read says so.
 */
export async function DeskRecord({
  locale,
  scope,
}: {
  readonly locale: Locale;
  readonly scope: RecordScope;
}) {
  const t = RECORD_COPY[locale];
  const read = await latestClosures(scope, RECORD_DESK.closures);
  const id = `desk-record-${scope}`;
  return (
    <section className={styles.recordDesk} aria-labelledby={id}>
      <header className={styles.recordDeskHead}>
        <Kicker>{t.deskKicker}</Kicker>
        <h3 id={id} className={styles.recordDeskTitle}>
          {t.deskTitle}
        </h3>
        <Lede>{t.deskNote}</Lede>
      </header>
      {read.isErr() ? (
        <p className={styles.recordDeskEmpty}>{BENTO_COPY[locale].unreadable}</p>
      ) : read.value.length === 0 ? (
        <p className={styles.recordDeskEmpty}>{t.deskEmpty}</p>
      ) : (
        <div className={styles.recordGrid}>
          {read.value.map((entry) => (
            <RecordCard key={entry.id} entry={entry} locale={locale} />
          ))}
        </div>
      )}
      <Cta href={navHref(locale, t.archive.href)} tone="secondary" onward>
        {t.archive.label}
      </Cta>
    </section>
  );
}
