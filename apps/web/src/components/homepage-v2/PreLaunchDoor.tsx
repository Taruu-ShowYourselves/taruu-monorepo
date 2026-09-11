import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { NewsButton } from '@/components/press/NewsButton';
import type { Locale } from '@/lib/i18n';
import { DOOR_COPY } from './copy';
import styles from './DoorScreen.module.css';

/**
 * The door with nothing behind it.
 *
 * Reached two ways and deliberately identical for both: no vote is open yet,
 * or the ledger read failed. A variant that invents a ballot to fill the
 * screen would poison the very number the test is measuring, so the empty
 * edition says so plainly and offers the one thing that is true either way.
 */
export function PreLaunchDoor({ locale }: { locale: Locale }) {
  const t = DOOR_COPY[locale];
  return (
    <div className={styles.dispatch}>
      <p className={`${styles.kicker} ${styles.rise}`}>
        <span className={styles.livedot} aria-hidden />
        {t.emptyKicker}
      </p>
      <h1 className={`${styles.question} ${styles.rise}`} style={{ '--door-i': 1 } as React.CSSProperties}>
        {t.emptyHeadline}
      </h1>
      <p className={`${styles.dispatchBody} ${styles.rise}`} style={{ '--door-i': 2 } as React.CSSProperties}>
        {t.emptyBody}
      </p>
      <div className={`${styles.dispatchActions} ${styles.rise}`} style={{ '--door-i': 3 } as React.CSSProperties}>
        <NewsButton
          href={WHATSAPP_FOUNDERS_LINK}
          target="_blank"
          rel="noopener noreferrer"
          variant="red"
          size="lg"
          trailing={<span aria-hidden>{t.arrow}</span>}
        >
          {t.emptyCta}
        </NewsButton>
      </div>
    </div>
  );
}
