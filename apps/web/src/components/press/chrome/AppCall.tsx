import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { CHROME_COPY } from '@sync/civic/press/Chrome.copy';
import { navHref, type Locale } from '@/lib/i18n';
import { SITE_URL } from '@/lib/site';
import styles from '@/components/press/bento/Chrome.module.css';
import { PhoneGlyph } from './glyphs';

/** The quiet zone round a QR code, in modules (ISO/IEC 18004): the code carries its own. */
const QR_QUIET_ZONE = 4;

/**
 * The app call (docs/HOME_CANVAS_BUILD.md §4.7): the button for the device in
 * hand and, from the desk's width up, the code for the phone in the reader's
 * pocket (on a phone the phone that would read the code is the one showing
 * it). Both open the site's own page about the app: no store link until
 * launch, and the code carries the real site's address whatever host printed
 * it. The button's face and the code print in the day set
 * (`data-theme="light"`) on any ground: the fill's words at the text ratio,
 * the code dark on paper, the contrast a camera reads.
 */
export function AppCall({ locale }: { readonly locale: Locale }) {
  const c = CHROME_COPY[locale];
  const href = navHref(locale, c.appHref);

  return (
    <div className={styles.appCall}>
      <Link href={href} className={styles.appButton}>
        <span className={styles.appFace} data-theme="light">
          <PhoneGlyph className={styles.appGlyph} />
          {c.appCall}
        </span>
      </Link>
      <span className={styles.appCode} data-theme="light">
        <QRCodeSVG
          value={`${SITE_URL}${href}`}
          marginSize={QR_QUIET_ZONE}
          fgColor="currentColor"
          bgColor="transparent"
          role="img"
          aria-label={c.appCodeLabel}
          className={styles.appCodeMark}
        />
      </span>
    </div>
  );
}
