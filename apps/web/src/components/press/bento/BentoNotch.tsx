import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { OPENING_COPY, plainOf } from '@sync/civic/press/thesisBeats';
import type { BentoFigures } from '@/lib/home-bento';
import { navHref, type Locale } from '@/lib/i18n';
import { fieldSrcOf } from './field-src';
import { RisoField } from './RisoField';
import { Sheet } from './Sheet';
import { Notch, Tile } from './Tile';
import { DotDisc, Figure, Headline, OpenArrow } from './parts';
import { BigFigure, Cta, Display, Lede, Tag } from './type';
import styles from './Bento.module.css';

interface BentoNotchProps {
  readonly locale: Locale;
  readonly figures: BentoFigures;
}

/**
 * `notch` as an opening (docs/SITE_BENTO.md §2, reel wire 5): a media slab
 * with the title cut into its foot, beside a rail of a spot figure, a plate
 * and a caption. The kit's reference for the composition.
 */
export function BentoNotch({ locale, figures }: BentoNotchProps) {
  const t = BENTO_COPY[locale];
  const m = MASTHEAD_COPY[locale];
  const opening = OPENING_COPY[locale];

  return (
    <Sheet composition="notch" height="opening" label={plainOf(opening.headline)}>
      <Tile area="slab" kind="media" mark={1}>
        <RisoField src={fieldSrcOf(t.slab.src, t.slab.alt)} alt={t.slab.alt} className={styles.field} />
        <Notch corner="bottom-start" mark={2}>
          <Tag dot>{`${m.wordmark} · ${m.tagR}`}</Tag>
          <Display as="p">{t.display}</Display>
        </Notch>
      </Tile>

      <Tile area="a" kind="spot" mark={3} labelledBy="notch-open">
        <Tag dot>
          <span id="notch-open">{t.latestKicker}</span>
        </Tag>
        <BigFigure>
          <Figure value={figures.openVotes} locale={locale} withheld={t.withheld} />
        </BigFigure>
        <Lede>{t.orbitOpenVotes}</Lede>
        <span className={styles.spotDots} aria-hidden>
          <DotDisc rings={3} />
          <DotDisc rings={3} />
          <DotDisc rings={3} />
        </span>
        <Notch corner="bottom-end">
          <a
            href={navHref(locale, t.primaryCta.href)}
            className={styles.roundButton}
            aria-label={t.primaryCta.label}
          >
            <OpenArrow className={styles.arrow} />
          </a>
        </Notch>
      </Tile>

      <Tile area="b" kind="media" mark={4}>
        <RisoField src={fieldSrcOf(t.rail.src, t.rail.alt)} alt={t.rail.alt} className={styles.field} />
      </Tile>

      <Tile area="c" kind="paper" mark={5}>
        <Headline text={opening.headline} className={styles.titleSm} mosaic={false} />
        <Lede>{plainOf(opening.standfirst)}</Lede>
        <Cta href={navHref(locale, t.primaryCta.href)} onward>
          {t.primaryCta.label}
        </Cta>
      </Tile>
    </Sheet>
  );
}
