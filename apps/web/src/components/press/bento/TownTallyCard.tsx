import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { MARK_STATES, type StateCounts } from '@sync/civic/press/map-marks';
import { litDots } from '@sync/civic/press/national-board';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import type { LedgerTown } from '@sync/civic/living-consensus/ledger';
import { NATIONAL_BOARD } from '@sync/civic/living-consensus/params';
import { municipalityHref } from '@/components/uikit/municipality-link';
import { ScoreText } from '@/components/uikit/score-text';
import type { Locale } from '@/lib/i18n';
import { Arrow, DotMeter } from './parts';
import styles from './Bento.module.css';

interface TownTallyCardProps {
  readonly town: LedgerTown;
  /** The rail's most in each state: the scale every card's meters share. */
  readonly most: StateCounts;
  /**
   * The town's overall score; null when it is not measured, and left out
   * when the scores could not be read, so a failed read never prints as
   * unmeasured.
   */
  readonly score?: number | null;
  readonly scoreLabel: string;
  readonly locale: Locale;
}

/**
 * One town on the ledger (docs/HOME_SHEETS.md §3.6): its name, what it
 * holds in each state as a dot meter on the rail's shared scale (heard and
 * closed over the ledger's window, open now), and its score, or that it is
 * not measured yet. The whole card opens the town's table; its name is the
 * link, so the card reads as the town and its counts.
 */
export function TownTallyCard({ town, most, score, scoreLabel, locale }: TownTallyCardProps) {
  const t = LEDGER_COPY[locale];
  return (
    <article className={styles.townTally}>
      <h3 className={styles.townTallyName}>
        <Link href={municipalityHref(town.town, locale)} className={styles.townTallyLink}>
          {town.town}
        </Link>
      </h3>
      <dl className={styles.townTallyMeters}>
        {MARK_STATES.map((state) => (
          <div key={state} className={styles.townTallyMeter} data-state={state}>
            <dt>{t.states[state]}</dt>
            <dd>
              <DotMeter
                lit={litDots(town[state], most[state], NATIONAL_BOARD.meterDots)}
                dots={NATIONAL_BOARD.meterDots}
              />
              <b>{countOf(town[state], locale).text}</b>
            </dd>
          </div>
        ))}
      </dl>
      <footer className={styles.townTallyFoot}>
        {score === undefined ? null : (
          <span>
            {scoreLabel}{' '}
            {score === null ? BENTO_COPY[locale].withheld : <ScoreText score={score} />}
          </span>
        )}
        <Arrow />
      </footer>
    </article>
  );
}
