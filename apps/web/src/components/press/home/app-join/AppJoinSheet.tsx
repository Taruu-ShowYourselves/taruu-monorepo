import 'server-only';
import type { CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { APP_JOIN_COPY } from '@sync/civic/press/AppJoin.copy';
import { DOWNLOAD_HERO_COPY } from '@sync/civic/press/Download.copy';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Kicker, Lede, Tag, Title } from '@/components/press/bento/type';
import { navHref, type Locale } from '@/lib/i18n';
import { wordsAt } from '@/lib/launch';
import { AccountActions } from './AccountActions';
import {
  absoluteHref,
  BADGE_CLEAR_SPACE,
  fitOf,
  QR_QUIET_ZONE,
  STORE_BADGES,
  type BadgeArt,
} from './app-join';
import styles from './AppJoin.module.css';

const STAMP_ID = 'app-join-stamp';

/** The stores' clear space, in badge heights, kept between the badges in their row. */
const CLEAR_STYLE: CSSProperties = { ['--badge-clear' as string]: BADGE_CLEAR_SPACE };

/** A badge's fit, as the custom properties its link and file read. */
const fitStyle = (art: BadgeArt): CSSProperties => {
  const { scale, pad } = fitOf(art);
  return { ['--badge-scale' as string]: scale, ['--badge-pad' as string]: pad };
};

/**
 * The home's last sheet, just before the colophon (docs/HOME_VOTE_DESK.md
 * §2): one calm column on the page's axis. The account's ask - the line,
 * then sign up, the sheet's one filled action, and sign in, quiet, or a
 * signed-in reader's way on - and under a hairline the app on one line: the
 * code a phone reads, its name and the store badges. The app is in no store
 * yet, so no store link prints: the code and both badges open the site's
 * own download page, and the download page's stamp stands by the app's name
 * for as long as its words carry one.
 */
export function AppJoinSheet({ locale }: { readonly locale: Locale }) {
  const t = APP_JOIN_COPY[locale];
  const hero = wordsAt(DOWNLOAD_HERO_COPY[locale], Date.now());
  const appHref = navHref(locale, t.app.href);
  const stamped = hero.storeStamp.length > 0;

  return (
    <Sheet composition="solo" label={t.title} className={styles.sheet}>
      <Tile area="main" kind="bare" mark={1} className={styles.main}>
        <div className={styles.ask}>
          <Kicker>{t.kicker}</Kicker>
          <Title>{t.title}</Title>
          <Lede>{t.lede}</Lede>
          <div className={styles.actions}>
            <AccountActions locale={locale} signUp={t.signUp} signIn={t.signIn} onward={t.onward} />
          </div>
        </div>

        <div className={styles.app}>
          <Link href={appHref} className={styles.qr}>
            <QRCodeSVG
              value={absoluteHref(locale, t.app.href)}
              marginSize={QR_QUIET_ZONE}
              fgColor="currentColor"
              bgColor="transparent"
              role="img"
              aria-label={t.app.qrLabel}
              className={styles.code}
            />
          </Link>
          <div className={styles.appWords}>
            <p className={styles.appName}>
              {hero.headline}
              {stamped ? (
                <span id={STAMP_ID} className={styles.stamp}>
                  <Tag>{hero.storeStamp}</Tag>
                </span>
              ) : null}
            </p>
            <p className={styles.appLine}>{t.app.lede}</p>
          </div>
          <ul className={styles.badges} aria-label={hero.storesAria} style={CLEAR_STYLE}>
            {STORE_BADGES[locale].map((badge) => (
              <li key={badge.store}>
                <Link
                  href={appHref}
                  className={styles.badgeLink}
                  style={fitStyle(badge)}
                  aria-describedby={stamped ? STAMP_ID : undefined}
                >
                  <Image
                    src={badge.src}
                    width={badge.width}
                    height={badge.height}
                    alt={t.app.badges[badge.store]}
                    className={styles.badge}
                    unoptimized
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Tile>
    </Sheet>
  );
}
