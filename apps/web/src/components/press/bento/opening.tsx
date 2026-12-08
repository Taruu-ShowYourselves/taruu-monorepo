import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { OPENING_COPY, plainOf } from '@sync/civic/press/thesisBeats';
import { navHref, type Locale } from '@/lib/i18n';
import { fieldSrcOf } from './field-src';
import { RisoField } from './RisoField';
import type { AreaOf } from './Sheet';
import { Notch, Tile } from './Tile';
import { Headline } from './parts';
import { Cta, Display, Lede, Tag, type CtaTone } from './type';
import styles from './Bento.module.css';

/**
 * The notched opening's plate (docs/SITE_BENTO.md §2, reel wire 5): the
 * country as a riso field, the paper's name cut into its bottom-start
 * corner. The slab tile's print, set inside the tile each opening places:
 * the notch's own, and the spotlight's stage tile, where it is the ground
 * the open votes stand on (docs/HOME_SPOTLIGHT.md §3.1).
 */
export function OpeningPlate({
  locale,
  mark,
}: {
  readonly locale: Locale;
  /** The notch's region number in the wireframe print. */
  readonly mark: number;
}) {
  const t = BENTO_COPY[locale];
  const m = MASTHEAD_COPY[locale];
  return (
    <>
      <RisoField src={fieldSrcOf(t.slab.src, t.slab.alt)} alt={t.slab.alt} />
      <Notch corner="bottom-start" mark={mark}>
        <Tag dot>{`${m.wordmark} · ${m.tagR}`}</Tag>
        <Display as="p">{t.display}</Display>
      </Notch>
    </>
  );
}

/**
 * The paper's reminder under the notched opening's side column: the
 * opening's headline, the page's one h1, its standfirst and the way to the
 * open votes.
 */
export function OpeningLede({
  locale,
  area,
  mark,
  tone = 'primary',
}: {
  readonly locale: Locale;
  /** Its region: the notch study's `c` or the spotlight's `lede`. */
  readonly area: AreaOf<'notch'> | AreaOf<'spotlight'>;
  /** The tile's region number in the wireframe print. */
  readonly mark: number;
  /** The action's voice: secondary where another action is the screen's one loud control. */
  readonly tone?: CtaTone;
}) {
  const t = BENTO_COPY[locale];
  const opening = OPENING_COPY[locale];
  return (
    <Tile area={area} kind="paper" mark={mark}>
      <Headline text={opening.headline} className={styles.titleSm} mosaic={false} />
      <Lede>{plainOf(opening.standfirst)}</Lede>
      <Cta href={navHref(locale, t.primaryCta.href)} tone={tone} onward>
        {t.primaryCta.label}
      </Cta>
    </Tile>
  );
}
