import type { Metadata } from 'next';
import { CIVIC_VOTES_INDEX_COPY } from '@sync/civic/press/CivicVotesIndex.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { RECORD_ARCHIVE } from '@/lib/living-consensus/params';
import type { Locale } from '@/lib/i18n';
import { closedRecordPage, closedTowns } from '@/server/read/latest-closures';
import { ArchiveHero } from './components/ArchiveHero';
import { ArchiveRecords } from './components/ArchiveRecords';

interface ArchivePageProps {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ page?: string | string[]; town?: string | string[] }>;
}

export async function generateMetadata({ params }: ArchivePageProps): Promise<Metadata> {
  const { locale } = await params;
  const c = CIVIC_VOTES_INDEX_COPY[locale].archive;
  return { title: c.metaTitle, description: c.metaDescription };
}

const single = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/** A page number as the URL may carry it: a positive integer, else the first page. */
const pageNumberOf = (value: string | undefined): number => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 1;
};

/**
 * The closed record (docs/SITE_BENTO_LIVE.md §2): the opening's counts and
 * every closed vote, newest closure first, paged and narrowed by the URL. A
 * town the record does not know is ignored rather than trusted.
 */
export default async function ArchivePage({ params, searchParams }: ArchivePageProps) {
  const { locale } = await params;
  const query = await searchParams;
  const towns = await closedTowns();
  const known = towns.isOk() ? towns.value : null;
  const asked = single(query.town);
  const town = asked && known?.has(asked) ? asked : null;
  const pageNumber = pageNumberOf(single(query.page));
  const { pageSize } = RECORD_ARCHIVE;
  const [records, all] = await Promise.all([
    closedRecordPage(town, (pageNumber - 1) * pageSize, pageSize),
    // The opening counts the whole record, whatever the band is narrowed to.
    town ? closedRecordPage(null, 0, 1) : null,
  ]);
  const page = records.isOk() ? records.value : null;
  const total = town ? (all?.isOk() ? all.value.total : null) : (page?.total ?? null);

  return (
    <BentoMain page="votes-archive">
      <ArchiveHero locale={locale} concluded={total} authorities={known?.size ?? null} />
      <ArchiveRecords
        locale={locale}
        page={page}
        pageNumber={pageNumber}
        pageSize={pageSize}
        town={town}
        towns={known ? [...known.keys()].sort((a, b) => a.localeCompare(b, 'he')) : []}
      />
    </BentoMain>
  );
}
