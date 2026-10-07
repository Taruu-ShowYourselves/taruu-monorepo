import Link from 'next/link';
import { getImageProps } from 'next/image';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { OPENING_COPY, plainOf } from '@sync/civic/press/thesisBeats';
import type { BentoFigures } from '@/lib/home-bento';
import { localePath, type Locale } from '@/lib/i18n';
import { BentoStage, PrintToggle } from './BentoStage';
import { RisoField } from './RisoField';
import { Arrow, DotDisc, Figure, Headline, Mark, OpenArrow } from './parts';
import styles from './Bento.module.css';

interface BentoProps {
  readonly locale: Locale;
  readonly figures: BentoFigures;
}

/** Plates are fetched at the width the fields sample from, not their own. */
const FIELD_WIDTH = 1200;

/**
 * `notch` (docs/HOME_BENTO_STUDY.md §2.2): one notched media slab beside a
 * stacked rail. The slab's two notches - the nav at top inline-end, the
 * title at bottom inline-start - are paper cut into the media.
 */
export function BentoNotch({ locale, figures }: BentoProps) {
  const t = BENTO_COPY[locale];
  const opening = OPENING_COPY[locale];
  const masthead = MASTHEAD_COPY[locale];
  const href = (path: string) => localePath(locale, `/${path}`);
  const fetched = (src: string, alt: string) =>
    getImageProps({ src, alt, width: FIELD_WIDTH, height: FIELD_WIDTH }).props.src;

  return (
    <BentoStage variant="notch" label={plainOf(opening.headline)}>
      <div className={`${styles.sheet} ${styles.notchGrid}`}>
        <div className={styles.slab}>
          <Mark n={1} />
          <RisoField src={fetched(t.slab.src, t.slab.alt)} alt={t.slab.alt} className={styles.field} />
          <Link href={localePath(locale)} className={styles.slabHome} aria-label={masthead.homeAriaLabel}>
            <span className={styles.wordmarkGlyph} aria-hidden />
          </Link>

          <nav className={styles.navNotch} aria-label={masthead.mainNavAriaLabel}>
            <Mark n={2} />
            {masthead.nav.map((item) => (
              <Link key={item.href} href={href(item.href)} className={styles.navPill}>
                {item.label}
              </Link>
            ))}
            <PrintToggle wireLabel={t.wireToggle} designLabel={t.designToggle} className={styles.roundButton} />
            <Link href={t.locale.href} className={styles.roundButton} hrefLang={locale === 'he' ? 'en' : 'he'}>
              {t.locale.label}
            </Link>
          </nav>

          <div className={styles.titleNotch}>
            <Mark n={3} />
            <span className={styles.titleChip}>
              <i className={styles.voteDot} aria-hidden />
              {t.titleChip}
            </span>
            <p className={styles.display}>{t.kicker}</p>
          </div>
        </div>

        <div className={styles.rail}>
          <section className={styles.spot} aria-labelledby="bento-spot">
            <Mark n={4} />
            <div className={styles.spotTop}>
              <span id="bento-spot" className={styles.spotChip}>
                <i className={styles.spotChipDot} aria-hidden />
                {t.latestKicker}
              </span>
              <span className={styles.spotDots} aria-hidden>
                <DotDisc rings={3} />
                <DotDisc rings={3} />
                <DotDisc rings={3} />
              </span>
            </div>
            <p className={styles.spotFigure}>
              <Figure value={figures.openVotes} locale={locale} withheld={t.withheld} />
            </p>
            <p className={styles.spotUnit}>{t.orbitOpenVotes}</p>
            <span className={styles.spotNotch}>
              <Link href={href(t.primaryCta.href)} className={styles.spotArrow} aria-label={t.primaryCta.label}>
                <OpenArrow />
              </Link>
            </span>
          </section>

          <div className={styles.railMedia}>
            <Mark n={5} />
            <RisoField src={fetched(t.rail.src, t.rail.alt)} alt={t.rail.alt} className={styles.field} />
            <Link href={href(t.hotspots[2]?.href ?? 'treasury')} className={`${styles.hotspot} ${styles.railHotspot}`}>
              <span className={styles.pin}>
                <OpenArrow className={styles.pinGlyph} />
              </span>
              <span className={styles.pinLabel}>{t.hotspotPin}</span>
            </Link>
          </div>

          <section className={styles.caption}>
            <Mark n={6} />
            <Headline text={opening.headline} className={styles.captionHead} mosaic={false} />
            <p className={styles.captionBody}>{plainOf(opening.standfirst)}</p>
            <div className={styles.captionFoot}>
              <Link href={href(t.primaryCta.href)} className={styles.ctaPrimary}>
                {t.primaryCta.label}
                <Arrow />
              </Link>
              <span className={styles.captionLedger}>
                <Figure value={figures.registered} locale={locale} withheld={t.withheld} /> {t.orbitRegistered}
              </span>
            </div>
          </section>
        </div>
      </div>
    </BentoStage>
  );
}
