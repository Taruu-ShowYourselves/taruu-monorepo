import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { OPENING_COPY, plainOf } from '@sync/civic/press/thesisBeats';
import type { BentoFigures } from '@/lib/home-bento';
import { localePath, type Locale } from '@/lib/i18n';
import { BentoStage, PrintToggle } from './BentoStage';
import { HeroField } from './HeroField';
import { Arrow, Bars, DotColumns, DotDisc, Figure, Headline, Mark, OpenArrow, Orbit } from './parts';
import styles from './Bento.module.css';

interface BentoProps {
  readonly locale: Locale;
  readonly figures: BentoFigures;
}

/**
 * `triptych` (docs/HOME_BENTO_STUDY.md §2.1): three columns around one tall
 * media column, regions numbered as the wireframe numbers them.
 */
export function BentoTriptych({ locale, figures }: BentoProps) {
  const t = BENTO_COPY[locale];
  const opening = OPENING_COPY[locale];
  const masthead = MASTHEAD_COPY[locale];
  const href = (path: string) => localePath(locale, `/${path}`);
  const [first, ...rest] = figures.latest;

  return (
    <BentoStage variant="triptych" label={plainOf(opening.headline)}>
      <div className={`${styles.sheet} ${styles.triptych}`}>
        <div className={styles.lead}>
          <header className={styles.topBar}>
            <Mark n={1} />
            <Link href={localePath(locale)} className={styles.wordmark} aria-label={masthead.homeAriaLabel}>
              <span className={styles.wordmarkGlyph} aria-hidden />
              {t.wordmark}
            </Link>
            <details className={styles.menu}>
              <summary className={styles.menuPill}>
                <span className={styles.menuDot} aria-hidden />
                {t.menu}
              </summary>
              <nav className={styles.menuSheet} aria-label={masthead.mainNavAriaLabel}>
                {[...masthead.nav, ...masthead.navMore.flatMap((group) => group.items)].map((item) => (
                  <Link key={item.href} href={href(item.href)}>
                    {item.label}
                  </Link>
                ))}
              </nav>
            </details>
          </header>

          <div className={styles.headBlock}>
            <Mark n={2} />
            <Headline text={opening.headline} className={styles.headline} />
          </div>

          <div className={styles.ledeBlock}>
            <p className={styles.lede}>{plainOf(opening.standfirst)}</p>
          </div>

          <div className={styles.ctas}>
            <Mark n={3} />
            <Link href={href(t.primaryCta.href)} className={styles.ctaPrimary}>
              <span className={styles.ctaRing} aria-hidden />
              {t.primaryCta.label}
            </Link>
            <Link href={href(t.secondaryCta.href)} className={styles.ctaSecondary}>
              <span className={styles.ctaRing} aria-hidden />
              {t.secondaryCta.label}
            </Link>
          </div>

          <div className={styles.promo}>
            <Mark n={4} />
            <p className={styles.promoLead}>{t.promoLead}</p>
            <div className={styles.promoRow}>
              <div className={styles.promoArt}>
                <DotColumns leaders={figures.leaders} label={t.promoAria} />
              </div>
              <Link href={href(t.searchHref)} className={styles.next} aria-label={t.nextAria}>
                <span className={styles.nextDisc}>
                  <Arrow />
                </span>
                <span className={styles.nextEcho} aria-hidden />
                <span className={styles.nextEcho} aria-hidden />
              </Link>
            </div>
          </div>
        </div>

        <div className={styles.hero}>
          <Mark n={5} />
          <HeroField plates={t.plates} galleryLabel={t.galleryAria} galleryMark={<Mark n={6} />} />
          <ul className={styles.hotspots}>
            {t.hotspots.map((spot, index) => (
              <li key={spot.label} className={styles.hotspotAt} data-at={index}>
                {index === 0 ? <Mark n={7} /> : null}
                <Link href={href(spot.href)} className={styles.hotspot}>
                  <span className={styles.pin}>
                    <OpenArrow className={styles.pinGlyph} />
                  </span>
                  <span className={styles.pinLabel}>{spot.label}</span>
                </Link>
              </li>
            ))}
          </ul>

          <aside className={styles.proof}>
            <Mark n={8} />
            <Figure value={figures.registered} locale={locale} withheld={t.withheld} className={styles.proofFigure} />
            <span className={styles.proofUnit}>{t.proofUnit}</span>
            <p className={styles.proofLead}>{t.proofLead}</p>
            <Link href={href(t.proofCta.href)} className={styles.proofCta}>
              {t.proofCta.label}
              <span className={styles.proofCtaDot} aria-hidden>
                <Arrow />
              </span>
            </Link>
          </aside>

          <aside className={styles.values}>
            <Mark n={9} />
            <p className={styles.valuesLead}>{t.valuesLead}</p>
            <ul className={styles.valuesList}>
              {t.values.map((value) => (
                <li key={value.href}>
                  <Link href={href(value.href)} className={styles.valuePill}>
                    {value.label}
                    <span className={styles.valueDot} aria-hidden>
                      <OpenArrow />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </div>

        <div className={styles.side}>
          <div className={styles.utilities}>
            <Mark n={10} />
            <Link href={href(t.searchHref)} className={styles.search}>
              <span className={styles.searchRing} aria-hidden />
              <span className={styles.searchText}>{t.search}</span>
              <Arrow className={styles.searchGo} />
            </Link>
            <PrintToggle wireLabel={t.wireToggle} designLabel={t.designToggle} className={styles.roundButton} />
            <Link href={t.locale.href} className={styles.roundButton} hrefLang={locale === 'he' ? 'en' : 'he'}>
              {t.locale.label}
            </Link>
            <Link href={href(t.signIn.href)} className={styles.avatar} aria-label={t.signIn.label}>
              <DotDisc rings={4} />
            </Link>
          </div>

          <section className={styles.latest} aria-labelledby="bento-latest">
            <Mark n={11} />
            <h2 id="bento-latest" className={styles.kicker}>
              {t.latestKicker}
            </h2>
            {first ? (
              <ol className={styles.latestList}>
                <li className={styles.voteOpen}>
                  <div className={styles.voteRow}>
                    <Link href={href(`votes/${first.id}`)} className={styles.votePill}>
                      <i className={styles.voteDot} aria-hidden />
                      <span className={styles.voteTitle}>{first.title}</span>
                    </Link>
                    <span className={styles.voteBallots}>
                      <Figure value={first.ballots} locale={locale} withheld={t.withheld} /> {t.ballotsUnit}
                    </span>
                  </div>
                  <div className={styles.voteBody}>
                    <p className={styles.votePlace}>{first.place}</p>
                    <Link href={href(`votes/${first.id}`)} className={styles.voteLink}>
                      {t.openVote}
                      <OpenArrow className={styles.inlineGlyph} />
                    </Link>
                    <DotDisc rings={6} className={styles.voteArt} />
                  </div>
                </li>
                {rest.map((vote) => (
                  <li key={vote.id} className={styles.voteRow}>
                    <Link href={href(`votes/${vote.id}`)} className={styles.votePill}>
                      <i className={styles.voteDot} aria-hidden />
                      <span className={styles.voteTitle}>{vote.title}</span>
                    </Link>
                    <span className={styles.votePlaceInline}>{vote.place}</span>
                    <Link href={href(`votes/${vote.id}`)} className={styles.plus} aria-label={`${t.openVote}: ${vote.title}`}>
                      +
                    </Link>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={styles.withheld}>{t.latestEmpty}</p>
            )}
          </section>

          <section className={styles.leaders} aria-labelledby="bento-leaders">
            <Mark n={12} />
            <h2 id="bento-leaders" className={styles.cardTitle}>
              {t.leadersTitle}
              <span className={styles.cardTitleRing} aria-hidden />
            </h2>
            <Bars leaders={figures.leaders} locale={locale} withheld={t.withheld} />
          </section>

          <div className={styles.orbitBlock}>
            <Mark n={13} />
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
        </div>
      </div>
    </BentoStage>
  );
}
