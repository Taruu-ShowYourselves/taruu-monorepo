import Link from 'next/link';
import { localePrefix, type Locale } from '@/lib/i18n';
import { DOOR_COPY } from './copy';
import type { DoorOption, DoorSides } from './ballot';
import styles from './BallotSides.module.css';

interface BallotSidesProps {
  voteId: string;
  question: string;
  sides: DoorSides;
  locale: Locale;
}

/**
 * The single action the door exists for: one word per side, nothing else.
 *
 * The percentages used to print inside each block. They came out for two
 * reasons and either would have been enough: the standing is already stated
 * once, directly below, and saying it twice makes the reader check whether
 * the two agree; and reversed out over --np-green the small figure measured
 * 3.7:1, which fails AA for text that size. A control that says one word is
 * also the only thing on the page that cannot be misread.
 *
 * Both sides are real links to the ballot with the choice carried in the
 * query - so they work before hydration, from a keyboard, and under a screen
 * reader, and the signing step still happens on the vote page where the
 * confirmation and the payment live.
 */
export function BallotSides({ voteId, question, sides, locale }: BallotSidesProps) {
  const t = DOOR_COPY[locale];
  if (!sides.for || !sides.against) return null;

  const href = (option: DoorOption) =>
    `${localePrefix(locale)}/votes/${voteId}?option=${encodeURIComponent(option.id)}`;

  return (
    <div className={styles.sides}>
      <Link
        href={href(sides.for)}
        className={`${styles.side} ${styles.for}`}
        aria-label={t.castAriaOf(t.sideFor, question)}
        data-door-side="for"
      >
        <span className={styles.flood} aria-hidden />
        <span className={styles.label}>{t.sideFor}</span>
      </Link>

      <Link
        href={href(sides.against)}
        className={`${styles.side} ${styles.against}`}
        aria-label={t.castAriaOf(t.sideAgainst, question)}
        data-door-side="against"
      >
        <span className={styles.flood} aria-hidden />
        <span className={styles.label}>{t.sideAgainst}</span>
      </Link>
    </div>
  );
}
