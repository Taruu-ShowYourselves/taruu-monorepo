
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CIVIC_VOTES_INDEX_COPY } from '@sync/civic/press/CivicVotesIndex.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { Figure } from '@/components/press/bento/parts';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { BigFigure, Cta, Display, Lede, Tag } from '@/components/press/bento/type';
import { navHref, type Locale } from '@/lib/i18n';
import styles from './ArchiveHero.module.css';

interface ArchiveHeroProps {
  locale?: Locale;
  /** Every closed vote on the record; null when it could not be read. */
  concluded: number | null;
  /** Authorities with at least one closed record; null when it could not be read. */
  authorities: number | null;
}

/**
 * The archive's opening (docs/SITE_BENTO.md §5): a `notch` whose slab is the
 * decision's plate with the page's name cut into its foot, beside a rail of
 * the record's own counts (read on the server, withheld when unread, never a
 * placeholder), the council's plate, and the way back to the open votes.
 */
export function ArchiveHero({ locale = 'he', concluded, authorities }: ArchiveHeroProps) {
  const c = CIVIC_VOTES_INDEX_COPY[locale].archive;
  const t = c;
  const bento = BENTO_COPY[locale];
  const withheld = bento.withheld;
  const plate = bento.rail;
  const local = bento.plates.find((option) => option.src.includes('route-local')) ?? bento.slab;

  return (
    <Sheet composition="notch" height="opening" label={`${t.headingLead} ${t.headingEm}`}>
      <Tile area="slab" kind="media" mark={1}>
        <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} />
        <Notch corner="bottom-start" mark={2}>
          <Tag dot>{t.kicker}</Tag>
          <Display className={styles.heading}>
            {t.headingLead} <span className={styles.red}>{t.headingEm}</span>
          </Display>
        </Notch>
      </Tile>

      <Tile area="a" kind="spot" mark={3} labelledBy="archive-concluded">
        <Tag dot>
          <span id="archive-concluded">{c.closedLabel}</span>
        </Tag>
        <BigFigure>
          <Figure value={concluded} locale={locale} withheld={withheld} />
        </BigFigure>
        <p className={styles.authorities}>
          <Figure value={authorities} locale={locale} withheld={withheld} className={styles.figure} />{' '}
          {c.authoritiesLabel}
        </p>
      </Tile>

      <Tile area="b" kind="media" mark={4}>
        <RisoField src={fieldSrcOf(local.src, local.alt)} alt={local.alt} />
      </Tile>

      <Tile area="c" kind="paper" mark={5}>
        <Lede>{t.deck}</Lede>
        <div className={styles.actions}>
          <Cta href={navHref(locale, bento.primaryCta.href)} onward>
            {bento.primaryCta.label}
          </Cta>
        </div>
      </Tile>
    </Sheet>
  );
}
