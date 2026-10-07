import Link from 'next/link';
import { CIVIC_CATEGORY_LABELS } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { INTRO_COPY } from '@sync/civic/press/Intro.copy';
import { LEDGER_COPY, READOUT_KEYS } from '@sync/civic/press/Ledger.copy';
import { pointForMunicipality } from '@sync/civic/press/israel-map';
import { legendOf, MARK_STATES, marksOfTowns, type MapMark } from '@sync/civic/press/map-marks';
import { plainOf } from '@sync/civic/press/thesisBeats';
import { countOf, formatAgo, formatCivicTime } from '@sync/civic/living-consensus/civic-format';
import type { Ledger } from '@sync/civic/living-consensus/ledger';
import { navHref, type Locale } from '@/lib/i18n';
import { MapField, MapGlyph } from '@/components/press/bento/MapField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Figure, Headline, Mark } from '@/components/press/bento/parts';
import { Cta, Kicker, Lede, Tag } from '@/components/press/bento/type';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import styles from './Home.module.css';

interface HomeOpeningProps {
  readonly locale: Locale;
  /** One reading of the live ledger; null when it could not be read. */
  readonly ledger: Ledger | null;
}

/**
 * The home's first screen (docs/SITE_BENTO_LIVE.md §4): the ledger, as one
 * triptych. The lead carries the brand line, the mechanism in one sentence,
 * the two ways in and the readout; the hero is the country with every town
 * the ledger names marked by what it holds; the side is the dispatch, the
 * newest topics heard, and the closed record's count. Every figure, mark and
 * item is the same reading, so none of them can disagree.
 */
export function HomeOpening({ locale, ledger }: HomeOpeningProps) {
  const bento = BENTO_COPY[locale];
  const t = LEDGER_COPY[locale];
  const brand = INTRO_COPY[locale].thesisAskQuote;
  const marks = ledger ? marksOfTowns(ledger.towns, pointForMunicipality) : null;
  const legend = marks ? legendOf(marks) : null;
  const time = ledger ? formatCivicTime(ledger.at, locale) : null;
  const labelOf = (mark: MapMark): string =>
    [
      mark.name,
      ...MARK_STATES.filter((state) => mark[state] > 0).map(
        (state) => `${t.states[state]}: ${countOf(mark[state], locale).text}`
      ),
    ].join(' · ');

  return (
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
          {ledger ? (
            <dl className={styles.readoutList}>
              {READOUT_KEYS.map((key) => (
                <div key={key} className={styles.readoutItem}>
                  <dt className={styles.readoutLabel}>{t.readout[key]}</dt>
                  <dd className={styles.readoutFigure}>
                    <Figure value={ledger.readout[key]} locale={locale} withheld={bento.withheld} />
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className={styles.empty}>{bento.unreadable}</p>
          )}
        </section>
      </Tile>

      <Tile area="hero" kind="media" mark={5} className={styles.hero}>
        <MapField
          locale={locale}
          marks={marks}
          alt={t.mapAlt}
          labelOf={labelOf}
          emptyLabel={t.mapEmpty}
          unreadableLabel={bento.unreadable}
          named={1}
        />
        <Notch corner="top-center" mark={6}>
          <Tag dot>{t.mapKicker}</Tag>
          {ledger && time ? (
            <time dateTime={ledger.at} className={styles.stamp}>
              {t.updated(time)}
            </time>
          ) : null}
        </Notch>
        {legend ? (
          <ul className={styles.legend}>
            {MARK_STATES.map((state) => (
              <li key={state} className={styles.legendItem} data-legend={state} data-count={legend[state]}>
                <MapGlyph states={[state]} />
                <span>{t.states[state]}</span>
                <span className={styles.legendFigure}>{t.towns(countOf(legend[state], locale))}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Tile>

      <Tile area="side" kind="bare" className={styles.side}>
        <section className={styles.dispatch} aria-labelledby="home-dispatch">
          <Mark n={7} />
          <Kicker as="h2" id="home-dispatch">
            {t.dispatchKicker}
          </Kicker>
          <p className={styles.dispatchNote}>{t.dispatchNote}</p>
          {ledger === null ? (
            <p className={styles.empty}>{bento.unreadable}</p>
          ) : ledger.dispatch.length === 0 ? (
            <p className={styles.empty}>{t.dispatchEmpty}</p>
          ) : (
            <ol className={styles.dispatchList}>
              {ledger.dispatch.map((topic) => (
                <li key={topic.id} className={styles.dispatchItem}>
                  <p className={styles.dispatchTitle}>{topic.title}</p>
                  <p className={styles.dispatchMeta}>
                    <MunicipalityLink name={topic.town} locale={locale} className={styles.dispatchTown} />
                    {topic.category ? <span>{CIVIC_CATEGORY_LABELS[topic.category][locale]}</span> : null}
                    <span>{t.discussions(countOf(topic.discussions, locale))}</span>
                    <time dateTime={topic.heardAt}>
                      {formatAgo(topic.heardAt, Date.parse(ledger.at), locale)}
                    </time>
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>
        {ledger ? (
          <p className={styles.closedLine}>
            <Mark n={8} />
            <span>{t.closed(countOf(ledger.readout.votesClosed, locale))}</span>
            <Link href={navHref(locale, t.record.href)} className={styles.closedLink}>
              {t.record.label}
            </Link>
          </p>
        ) : null}
      </Tile>
    </Sheet>
  );
}
