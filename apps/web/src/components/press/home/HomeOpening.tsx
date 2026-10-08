import { INTRO_COPY } from '@sync/civic/press/Intro.copy';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { plainOf } from '@sync/civic/press/thesisBeats';
import type { Ledger } from '@sync/civic/living-consensus/ledger';
import { navHref, type Locale } from '@/lib/i18n';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Headline, Mark, mapTileClass } from '@/components/press/bento/parts';
import { Cta, Kicker, Lede, Tag } from '@/components/press/bento/type';
import {
  LedgerClosed,
  LedgerDispatch,
  LedgerLegend,
  LedgerMap,
  LedgerReadout,
  LedgerStamp,
  LiveLedger,
} from './LiveLedger';
import styles from './Home.module.css';

interface HomeOpeningProps {
  readonly locale: Locale;
  /** One reading of the live ledger; null when it could not be read. */
  readonly ledger: Ledger | null;
}

/**
 * The home's first screen (docs/SITE_BENTO_LIVE.md §4): the ledger, live, as
 * one triptych. The lead carries the brand line, the mechanism in one
 * sentence, the two ways in and the readout; the hero is the country with
 * every town the ledger names marked by what it holds; the side is the
 * dispatch, the newest topics heard, and the closed record's count. They all
 * print one reading, the server's first and then each the poll returns, so
 * none of them can disagree.
 */
export function HomeOpening({ locale, ledger }: HomeOpeningProps) {
  const t = LEDGER_COPY[locale];
  const brand = INTRO_COPY[locale].thesisAskQuote;

  return (
    <LiveLedger initial={ledger}>
      <Sheet composition="triptych" height="opening" label={plainOf(brand)}>
        <Tile area="lead" kind="bare" className={styles.lead}>
          <div className={styles.headBlock}>
            <Mark n={1} />
            <Headline text={brand} className={styles.headline} />
          </div>
          <div className={styles.ledeBlock}>
            <Mark n={2} />
            <Lede>{t.standfirst}</Lede>
          </div>
          <div className={styles.ctas}>
            <Mark n={3} />
            <Cta href={navHref(locale, t.findTown.href)}>{t.findTown.label}</Cta>
            <Cta href={navHref(locale, t.howItWorks.href)} tone="secondary">
              {t.howItWorks.label}
            </Cta>
          </div>
          <section className={styles.readout} aria-labelledby="home-readout">
            <Mark n={4} />
            <Kicker as="h2" id="home-readout">
              {t.readoutLabel}
            </Kicker>
            <LedgerReadout locale={locale} />
          </section>
        </Tile>

        <Tile area="hero" kind="media" mark={5} className={mapTileClass}>
          <LedgerMap locale={locale} />
          <Notch corner="top-center" mark={6}>
            <Tag dot>{t.mapKicker}</Tag>
            <LedgerStamp locale={locale} />
          </Notch>
          <LedgerLegend locale={locale} />
        </Tile>

        <Tile area="side" kind="bare" className={styles.side}>
          <section className={styles.dispatch} aria-labelledby="home-dispatch">
            <Mark n={7} />
            <Kicker as="h2" id="home-dispatch">
              {t.dispatchKicker}
            </Kicker>
            <p className={styles.dispatchNote}>{t.dispatchNote}</p>
            <LedgerDispatch locale={locale} />
          </section>
          <LedgerClosed locale={locale} />
        </Tile>
      </Sheet>
    </LiveLedger>
  );
}
