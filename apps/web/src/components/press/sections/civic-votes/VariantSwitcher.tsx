import { VOTE_VARIANTS, type VoteVariant } from '@/lib/living-consensus/civic-votes';
import { localePrefix, type Locale } from '@/lib/i18n';
import styles from './VariantSwitcher.module.css';

/** The preview variants' names, per locale - the switcher's labels. */
export const VARIANT_NAMES: Record<Locale, Record<VoteVariant, string>> = {
  he: {
    next: 'השאלה הבאה',
    closing: 'נסגר בקרוב',
    'there-here': 'שם / כאן',
    concerns: 'מה שחשוב לי',
    headline: 'כותרת = קלפי',
    agenda: 'סדר היום של התושבים',
    record: 'מה הוכרע',
    duel: 'זה או זה',
    since: 'מאז שביקרת',
    noticeboard: 'לוח המודעות',
  },
  en: {
    next: 'Next Question',
    closing: 'Closing Board',
    'there-here': 'There / Here',
    concerns: 'My Concerns',
    headline: 'Headline Ballot',
    agenda: "Residents' Agenda",
    record: 'What Was Decided',
    duel: 'This or That',
    since: 'Since You Were Here',
    noticeboard: 'The Noticeboard',
  },
};

const LABEL: Record<Locale, string> = { he: 'גרסאות לבחינה', en: 'Versions Under Review' };

/**
 * Preview furniture, not part of the section: every variant one link away,
 * the town kept, so the versions compare on the same data.
 */
export function VariantSwitcher({
  locale,
  current,
  scope,
}: {
  locale: Locale;
  current: VoteVariant | null;
  scope: string | null;
}) {
  const query = scope ? `?${new URLSearchParams({ scope }).toString()}` : '';
  return (
    <nav className={styles.switcher} aria-label={LABEL[locale]}>
      <span className={styles.label}>{LABEL[locale]}</span>
      <ol className={styles.list}>
        {VOTE_VARIANTS.map((variant, index) => (
          <li key={variant}>
            <a
              className={styles.link}
              href={`${localePrefix(locale)}/votes/preview/${variant}${query}`}
              aria-current={variant === current ? 'page' : undefined}
            >
              <span className={styles.index}>V{index + 1}</span> {VARIANT_NAMES[locale][variant]}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
