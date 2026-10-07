import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { DotDisc } from '@/components/press/bento/parts';
import { BigFigure, Cta, Display, Lede, Tag, TitleSm } from '@/components/press/bento/type';
import { localePath, navHref } from '@/lib/i18n';
import kit from '@/components/press/bento/Bento.module.css';
import styles from './NotFoundDesk.module.css';

/**
 * The 404 as a press correction notice, in the bento print (docs/SITE_BENTO.md
 * §5): one `split` opening. It prints for any bad URL in either edition, and
 * a not-found page reads no params, so it carries both languages, Hebrew
 * first, and every way back in both.
 */
export function NotFoundDesk() {
  const he = MONEY_COPY.he.notFound;
  const en = MONEY_COPY.en.notFound;
  const plate = BENTO_COPY.he.rail;

  return (
    <BentoMain page="not-found">
      <Sheet composition="split" height="opening" label={he.headline}>
        <Tile area="text" kind="paper" mark={1} className={styles.text}>
          <div lang="he" dir="rtl" className={styles.block}>
            <Display as="h1" className={styles.display}>
              {he.headline}
            </Display>
            <Lede>{he.lede}</Lede>
          </div>
          <div lang="en" dir="ltr" className={`${styles.block} ${styles.second}`}>
            <TitleSm as="p">{en.headline}</TitleSm>
            <Lede>{en.lede}</Lede>
          </div>
        </Tile>

        <Tile area="b" kind="paper" mark={2} className={styles.ways}>
          <div lang="he" dir="rtl" className={styles.actions}>
            <Cta href={localePath('he')} onward>
              {he.homeCta}
            </Cta>
            <Cta href={navHref('he', BENTO_COPY.he.searchHref)} tone="secondary">
              {BENTO_COPY.he.search}
            </Cta>
          </div>
          <div lang="en" dir="ltr" className={styles.actions}>
            <Cta href={localePath('en')} tone="secondary" onward>
              {en.homeCta}
            </Cta>
            <Cta href={navHref('en', BENTO_COPY.en.searchHref)} tone="secondary">
              {BENTO_COPY.en.search}
            </Cta>
          </div>
        </Tile>

        <Tile area="slab" kind="media" mark={3}>
          <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} className={kit.field} />
          <Notch corner="bottom-start" mark={4}>
            <Tag dot>{he.kicker}</Tag>
          </Notch>
        </Tile>

        <Tile area="a" kind="spot" mark={5} className={styles.code}>
          <BigFigure as="p" className={styles.figure}>
            404
          </BigFigure>
          <span className={kit.spotDots} aria-hidden>
            <DotDisc rings={3} />
            <DotDisc rings={3} />
            <DotDisc rings={3} />
          </span>
        </Tile>

      </Sheet>
    </BentoMain>
  );
}
