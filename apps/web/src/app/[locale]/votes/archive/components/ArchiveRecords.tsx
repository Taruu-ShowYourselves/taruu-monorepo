import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CIVIC_VOTES_INDEX_COPY } from '@sync/civic/press/CivicVotesIndex.copy';
import { formatCount } from '@sync/civic/living-consensus/civic-format';
import { PressSelect } from '@/components/press';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RecordCard } from '@/components/press/bento/RecordCard';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Cta, Kicker, Title } from '@/components/press/bento/type';
import kit from '@/components/press/bento/Bento.module.css';
import { localePrefix, navHref, type Locale } from '@/lib/i18n';
import type { RecordPage } from '@/server/read/latest-closures';
import styles from './ArchiveRecords.module.css';

interface ArchiveRecordsProps {
  readonly locale: Locale;
  /** The page's records; null when the record could not be read. */
  readonly page: RecordPage | null;
  /** 1-based. */
  readonly pageNumber: number;
  readonly pageSize: number;
  /** The town the reader narrowed to, or null for every authority. */
  readonly town: string | null;
  /** Every town with a closed record, for the filter; empty when unread. */
  readonly towns: readonly string[];
}

/**
 * The closed record, paged (docs/SITE_BENTO_LIVE.md §2): every closed vote,
 * newest closure first, each stamped with its state by the kit's
 * RecordCard. The page and the town are the URL's (`?page=`, `?town=`), so
 * every page is a link, the filter is a plain GET form that works before
 * any script runs, and a crawler reaches every record.
 */
export function ArchiveRecords({ locale, page, pageNumber, pageSize, town, towns }: ArchiveRecordsProps) {
  const c = CIVIC_VOTES_INDEX_COPY[locale].archive;
  const bento = BENTO_COPY[locale];
  const plate = bento.slab;
  const base = `${localePrefix(locale)}/votes/archive`;
  const hrefOf = (n: number) => {
    const query = new URLSearchParams();
    if (town) query.set('town', town);
    if (n > 1) query.set('page', String(n));
    const search = query.toString();
    return search ? `${base}?${search}` : base;
  };
  const pages = page ? Math.max(1, Math.ceil(page.total / pageSize)) : 1;
  const from = (pageNumber - 1) * pageSize + 1;
  const to = page ? Math.min(pageNumber * pageSize, page.total) : 0;
  const n = (value: number) => formatCount(value, locale);

  return (
    <Sheet composition="column" label={c.recordsTitle}>
      <Tile area="head" kind="bare" mark={1} className={styles.head}>
        <div className={styles.headText}>
          <Kicker>{c.kicker}</Kicker>
          <Title>{c.recordsTitle}</Title>
          {page && page.total > 0 ? (
            <p className={styles.count}>{c.showing(n(from), n(to), n(page.total))}</p>
          ) : null}
        </div>
        {towns.length > 0 ? (
          <form method="get" action={base} className={styles.filter}>
            <PressSelect
              name="town"
              label={c.filterLabel}
              defaultValue={town ?? ''}
              options={[
                { value: '', label: c.allTowns },
                ...towns.map((name) => ({ value: name, label: name })),
              ]}
              className={styles.townSelect}
            />
            <button type="submit" className={kit.cta} data-tone="secondary">
              {c.filterAction}
            </button>
          </form>
        ) : null}
      </Tile>

      <Tile area="strip" kind="bare" mark={2} className={styles.strip}>
        {page === null ? (
          <p className={styles.empty} role="alert">
            {bento.unreadable}
          </p>
        ) : page.entries.length === 0 ? (
          <p className={styles.empty}>{c.empty}</p>
        ) : (
          <div className={kit.recordGrid}>
            {page.entries.map((entry) => (
              <RecordCard key={entry.id} entry={entry} locale={locale} />
            ))}
          </div>
        )}
      </Tile>

      <Tile area="foot" kind="paper" mark={3} className={styles.foot}>
        {pages > 1 ? (
          <nav className={styles.pager} aria-label={c.pagerLabel}>
            {pageNumber > 1 ? (
              <Link href={hrefOf(pageNumber - 1)} className={kit.cta} data-tone="secondary" rel="prev">
                {c.newer}
              </Link>
            ) : null}
            <span className={styles.pageOf} aria-current="page">
              {c.pageOf(n(pageNumber), n(pages))}
            </span>
            {pageNumber < pages ? (
              <Link href={hrefOf(pageNumber + 1)} className={kit.cta} data-tone="secondary" rel="next">
                {c.older}
              </Link>
            ) : null}
          </nav>
        ) : null}
        <Cta href={navHref(locale, bento.secondaryCta.href)} tone="secondary">
          {bento.secondaryCta.label}
        </Cta>
      </Tile>

      <Tile area="tall" kind="media" mark={4} className={styles.plate}>
        <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} />
      </Tile>
    </Sheet>
  );
}
