import type { Locale } from '@/lib/i18n';
import { DOOR_COPY } from './copy';
import type { DoorSides } from './ballot';
import styles from './StandingRail.module.css';

interface StandingRailProps {
  sides: DoorSides;
  participantCount: number;
  /** A client refresh is in flight - the figures shown are the previous ones. */
  refreshing?: boolean;
  locale: Locale;
}

/**
 * Where the vote stands - and nothing at all when it does not stand anywhere.
 *
 * The zero state used to print the full instrument: two legends reading "—",
 * an empty hatched bar, and a line saying no votes had been cast. Three
 * elements to say one thing, and the two that said it in symbols said it
 * least clearly. With no ballots cast there is no standing to draw, so the
 * bar and the legends do not render at all and the sentence carries it alone.
 * The apparatus appears the moment there is something for it to measure.
 */
export function StandingRail({
  sides,
  participantCount,
  refreshing = false,
  locale,
}: StandingRailProps) {
  const t = DOOR_COPY[locale];
  const cast = sides.total > 0;

  if (!cast) {
    return <p className={styles.first}>{t.firstVoter}</p>;
  }

  return (
    <div
      className={`${styles.rail} ${refreshing ? styles.busy : ''}`}
      aria-live="polite"
      aria-busy={refreshing || undefined}
    >
      <p className={styles.legend}>
        <span className={styles.legendFor}>
          {t.standingFor}
          <span className={styles.figure}>{sides.forPct}%</span>
        </span>
        <span className={styles.legendAgainst}>
          {t.standingAgainst}
          <span className={styles.figure}>{sides.againstPct}%</span>
        </span>
      </p>

      <div
        className={styles.bar}
        role="img"
        aria-label={`${t.tallyAria}: ${t.standingFor} ${sides.forPct}%, ${t.standingAgainst} ${sides.againstPct}%`}
      >
        <span className={styles.segFor} style={{ flexBasis: `${sides.forPct}%` }} />
        <span className={styles.segAgainst} style={{ flexBasis: `${sides.againstPct}%` }} />
      </div>

      <p className={styles.turnout}>{t.turnoutOf(participantCount)}</p>
    </div>
  );
}
