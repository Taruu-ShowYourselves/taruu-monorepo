import Link from 'next/link';
import { BENTO_COPY, topicsLabelOf } from '@sync/civic/press/Bento.copy';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { OPENING_COPY, plainOf } from '@sync/civic/press/thesisBeats';
import type { MapReadings } from '@sync/civic/press/map-pins';
import { marksOfPins } from '@sync/civic/press/map-marks';
import type { BentoFigures } from '@/lib/home-bento';
import { navHref, type Locale } from '@/lib/i18n';
import { MapField } from '@/components/press/bento/MapField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Bars, DotColumns, Figure, Headline, Mark, OpenArrow, Orbit, Arrow } from '@/components/press/bento/parts';
import { Cta, Kicker, Lede, Tag } from '@/components/press/bento/type';
import styles from './HomeOpening.module.css';

interface HomeOpeningProps {
  readonly locale: Locale;
  readonly figures: BentoFigures;
  /** Null when the ledger could not be read. */
  readonly map: MapReadings | null;
}

/**
 * The triptych opening (docs/SITE_BENTO.md §4.1): a first screen whose hero
 * column is the country itself. Every open municipal topic's town is a pin
 * on the riso map, and the four steps of the mechanism read around it; the
 * lead column carries the paper's reminder and the ask, the side column the
 * newest votes, participation by authority and the orbit of figures.
 */
export function HomeOpening({ locale, figures, map }: HomeOpeningProps) {
  const t = BENTO_COPY[locale];
  const opening = OPENING_COPY[locale];
  const [first, ...rest] = figures.latest ?? [];
  const pins = map?.pins ?? null;

  return (
    <Sheet
      composition="triptych"
      height="opening"
      label={plainOf(opening.headline)}
      data-section={homeSectionAttr('opening')}
    >
      <Tile area="lead" kind="bare" className={styles.lead}>
        <div className={styles.headBlock}>
          <Mark n={1} />
          <Headline text={opening.headline} className={styles.headline} />
        </div>
        <div className={styles.ledeBlock}>
          <Mark n={2} />
          <Lede>{plainOf(opening.standfirst)}</Lede>
        </div>
        <div className={styles.ctas}>
          <Mark n={3} />
          <Cta href={navHref(locale, t.primaryCta.href)}>{t.primaryCta.label}</Cta>
          <Cta href={navHref(locale, t.secondaryCta.href)} tone="secondary">
            {t.secondaryCta.label}
          </Cta>
        </div>
        <div className={styles.promo}>
          <Mark n={4} />
          <p className={styles.promoLead}>{t.promoLead}</p>
          <div className={styles.promoRow}>
            <div className={styles.promoArt}>
              <DotColumns leaders={figures.leaders} label={t.promoAria} />
            </div>
            <Link href={navHref(locale, t.searchHref)} className={styles.next} aria-label={t.nextAria}>
              <span className={styles.nextDisc}>
                <Arrow />
              </span>
              <span className={styles.nextEcho} aria-hidden />
              <span className={styles.nextEcho} aria-hidden />
            </Link>
          </div>
        </div>
      </Tile>

      <Tile area="hero" kind="media" mark={5} className={styles.hero}>
        <MapField
          locale={locale}
          marks={pins === null ? null : marksOfPins(pins)}
          alt={t.mapAlt}
          labelOf={(mark) => `${mark.name}: ${topicsLabelOf(t, mark.open)}`}
          emptyLabel={t.mapEmpty}
          unreadableLabel={t.unreadable}
        />
        <Notch corner="top-center" mark={6}>
          <Tag dot>{t.mapKicker}</Tag>
          {pins !== null && pins.length > 0 ? (
            <span className={styles.legend}>
              <Figure value={pins.length} locale={locale} withheld={t.withheld} className={styles.legendFigure} />{' '}
              {t.orbitAuthorities}
            </span>
          ) : null}
        </Notch>
        <ol className={styles.steps}>
          {t.steps.map((step, index) => (
            <li key={step.href + index} className={styles.step} data-at={index}>
              {index === 0 ? <Mark n={7} /> : null}
              <Link href={navHref(locale, step.href)} className={styles.stepLink}>
                <span className={styles.stepPin}>
                  <span className={styles.stepNumber}>{index + 1}</span>
                </span>
                <span className={styles.stepLabel}>{step.label}</span>
              </Link>
            </li>
          ))}
        </ol>
        <aside className={styles.proof}>
          <Mark n={8} />
          <Figure value={figures.registered} locale={locale} withheld={t.withheld} className={styles.proofFigure} />
          <span className={styles.proofUnit}>{t.proofUnit}</span>
          <p className={styles.proofLead}>{t.proofLead}</p>
          <Link href={navHref(locale, t.proofCta.href)} className={styles.proofCta}>
            {t.proofCta.label}
            <span className={styles.proofCtaDot} aria-hidden>
              <Arrow />
            </span>
          </Link>
        </aside>
      </Tile>

      <Tile area="side" kind="bare" className={styles.side}>
        <section className={styles.latest} aria-labelledby="home-latest">
          <Mark n={9} />
          <Kicker as="h2" id="home-latest">
            {t.latestKicker}
          </Kicker>
          {first ? (
            <ol className={styles.latestList}>
              <li className={styles.voteOpen}>
                <Link href={navHref(locale, `votes/${first.id}`)} className={styles.votePill}>
                  <i className={styles.voteDot} aria-hidden />
                  <span className={styles.voteTitle}>{first.title}</span>
                </Link>
                <div className={styles.voteBody}>
                  <span className={styles.votePlace}>{first.place}</span>
                  <span className={styles.voteBallots}>
                    <Figure value={first.ballots} locale={locale} withheld={t.withheld} /> {t.ballotsUnit}
                  </span>
                  <Link href={navHref(locale, `votes/${first.id}`)} className={styles.voteLink}>
                    {t.openVote}
                    <OpenArrow className={styles.inlineGlyph} />
                  </Link>
                </div>
              </li>
              {rest.map((vote) => (
                <li key={vote.id} className={styles.voteRow}>
                  <Link href={navHref(locale, `votes/${vote.id}`)} className={styles.votePill}>
                    <i className={styles.voteDot} aria-hidden />
                    <span className={styles.voteTitle}>{vote.title}</span>
                  </Link>
                  <span className={styles.votePlaceInline}>{vote.place}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className={styles.empty}>{figures.latest === null ? t.unreadable : t.latestEmpty}</p>
          )}
        </section>

        <section className={styles.leaders} aria-labelledby="home-leaders">
          <Mark n={10} />
          <h2 id="home-leaders" className={styles.cardTitle}>
            {t.leadersTitle}
          </h2>
          <Bars leaders={figures.leaders} locale={locale} withheld={t.withheld} unit={t.leadersUnit} />
        </section>

        <div className={styles.orbitBlock}>
          <Mark n={11} />
          <Orbit
            items={[
              {
                key: 'open',
                figure: <Figure value={figures.openVotes} locale={locale} withheld={t.withheld} />,
                label: t.orbitOpenVotes,
              },
              {
                key: 'authorities',
                figure: <Figure value={figures.authorities} locale={locale} withheld={t.withheld} />,
                label: t.orbitAuthorities,
              },
              {
                key: 'registered',
                figure: <Figure value={figures.registered} locale={locale} withheld={t.withheld} />,
                label: t.orbitRegistered,
              },
            ]}
          />
        </div>
      </Tile>
    </Sheet>
  );
}
