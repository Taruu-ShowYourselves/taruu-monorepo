import Link from 'next/link';
import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { NewsButton } from '@/components/press/NewsButton';
import type { Locale } from '@/lib/i18n';
import styles from './EmptyEdition.module.css';

interface EmptyCopy {
  kicker: string;
  heading: string;
  body: string;
  cta: string;
  secondary: string;
  arrow: string;
}

const COPY: Record<Locale, EmptyCopy> = {
  he: {
    kicker: 'הקלפי סגורה',
    heading: 'אין כרגע נושא פתוח להצבעה.',
    body: 'הגיליון הבא נפתח ברגע שרשות מעלה נושא. הצטרפו לקבוצת המייסדים כדי לדעת ראשונים - ובינתיים אפשר לקרוא את הארכיון.',
    cta: 'קבוצת המייסדים',
    secondary: 'לארכיון ההצבעות',
    arrow: '←',
  },
  en: {
    kicker: 'The box is closed',
    heading: 'No topic is open for voting right now.',
    body: 'The next issue opens the moment an authority puts a topic up. Join the founders group to hear first - the archive is open in the meantime.',
    cta: 'The founders group',
    secondary: 'Vote archive',
    arrow: '→',
  },
};

interface EmptyEditionProps {
  locale: Locale;
  allHref: string;
}

/**
 * What variant 3 prints when there is nothing to answer.
 *
 * An action-first page with no action is the failure mode this variant has
 * to handle well, not the one it gets to ignore: the ledger is empty on a
 * build-time prerender with no service-role key (#39) and on any day between
 * editions. So the empty state keeps the same furniture - kicker, rule,
 * display heading, one red block - and says plainly what is missing and when
 * it comes back, rather than printing a hero with a dead button in it.
 */
export function EmptyEdition({ locale, allHref }: EmptyEditionProps) {
  const t = COPY[locale];

  return (
    <section className={styles.empty} aria-labelledby="empty-heading">
      <p className={styles.kicker}>{t.kicker}</p>
      <h1 className={styles.heading} id="empty-heading">
        {t.heading}
      </h1>
      <p className={styles.body}>{t.body}</p>
      <div className={styles.actions}>
        <NewsButton
          href={WHATSAPP_FOUNDERS_LINK}
          variant="red"
          size="lg"
          target="_blank"
          rel="noopener noreferrer"
          trailing={<span aria-hidden>{t.arrow}</span>}
        >
          {t.cta}
        </NewsButton>
        <Link className={styles.secondary} href={allHref}>
          {t.secondary}
        </Link>
      </div>
    </section>
  );
}
