import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { HEARD_COPY } from '@sync/civic/press/Heard.copy';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { HEARD_DESK } from '@/lib/living-consensus/params';
import type { Locale } from '@/lib/i18n';
import { HeardCard } from '@/components/press/bento/HeardCard';
import { Cta, Kicker, Lede } from '@/components/press/bento/type';
import { heardTopics } from '@/server/read/heard-topics';
import styles from '@/components/press/bento/Bento.module.css';

interface DeskHeardProps {
  readonly locale: Locale;
  /** One town's topics, or null for every town's. */
  readonly town: string | null;
  /** The way from what is heard to a vote on it, when the desk offers one. */
  readonly action?: { readonly href: string; readonly label: string };
}

/**
 * What residents are raising (docs/SITE_BENTO_LIVE.md §2), under its true
 * label: the newest topics heard in the scope, each a HeardCard, with the
 * scope's head count. It is printed beside open votes or in their place,
 * never as one of them; a failed read says so.
 */
export async function DeskHeard({ locale, town, action }: DeskHeardProps) {
  const t = HEARD_COPY[locale];
  const read = await heardTopics(HEARD_DESK.topics, town);
  const id = town ? `desk-heard-${town}` : 'desk-heard';
  return (
    <section className={styles.recordDesk} aria-labelledby={id}>
      <header className={styles.recordDeskHead}>
        <Kicker>{t.deskKicker}</Kicker>
        <h3 id={id} className={styles.recordDeskTitle}>
          {t.deskTitle(town)}
        </h3>
        <Lede>{t.deskNote}</Lede>
        {read.isOk() && read.value.total > 0 ? (
          <p className={styles.recordWhen}>{t.deskCount(countOf(read.value.total, locale), town)}</p>
        ) : null}
      </header>
      {read.isErr() ? (
        <p className={styles.recordDeskEmpty} role="alert">
          {BENTO_COPY[locale].unreadable}
        </p>
      ) : read.value.topics.length === 0 ? (
        <p className={styles.recordDeskEmpty}>{t.deskEmpty(town)}</p>
      ) : (
        <div className={styles.recordGrid}>
          {read.value.topics.map((topic) => (
            <HeardCard key={topic.id} topic={topic} locale={locale} />
          ))}
        </div>
      )}
      {action ? (
        <Cta href={action.href} tone="secondary" onward>
          {action.label}
        </Cta>
      ) : null}
    </section>
  );
}
