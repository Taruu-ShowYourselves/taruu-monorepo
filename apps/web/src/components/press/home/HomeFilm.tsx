import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { navHref, type Locale } from '@/lib/i18n';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { OpenArrow } from '@/components/press/bento/parts';
import { Kicker, TitleSm } from '@/components/press/bento/type';
import { FilmTile } from './FilmTile';
import styles from './Home.module.css';

/**
 * The home's second section (docs/SITE_BENTO.md §4.3): the product film, cut
 * from real captures of the running site, beside the three moves it shows.
 * Each caption names what is on screen and opens the page it was taken from.
 */
export function HomeFilm({ locale }: { readonly locale: Locale }) {
  const t = BENTO_COPY[locale];
  const kinds = ['spot', 'paper', 'ink'] as const;
  return (
    <Sheet composition="notch" label={t.filmKicker}>
      <Tile area="slab" kind="media" mark={1}>
        <FilmTile label={t.filmAlt} />
      </Tile>
      {t.filmCaptions.map((caption, index) => {
        const area = (['a', 'b', 'c'] as const)[index] ?? 'c';
        return (
          <Tile key={caption.href} area={area} kind={kinds[index] ?? 'paper'} mark={index + 2}>
            {index === 0 ? <Kicker>{t.filmKicker}</Kicker> : null}
            <TitleSm as="p">{caption.label}</TitleSm>
            <Link href={navHref(locale, caption.href)} className={styles.filmLink}>
              {caption.page}
              <OpenArrow className={styles.inlineGlyph} />
            </Link>
          </Tile>
        );
      })}
    </Sheet>
  );
}
