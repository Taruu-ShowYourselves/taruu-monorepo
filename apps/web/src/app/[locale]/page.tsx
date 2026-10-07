import type { Metadata } from 'next';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { HomeFilm } from '@/components/press/home/HomeFilm';
import { HomeOpening } from '@/components/press/home/HomeOpening';
import { HomeDesks } from '@/components/press/sections/HomeDesks';
import type { Locale } from '@/lib/i18n';
import { bentoFigures } from '@/server/read/bento-figures';
import { mapReadings } from '@/server/read/map-readings';

// The homepage carries live civic data on a one-minute incremental cache:
// every visitor reads the same edition, rebuilt at most once a minute, so
// the reads (the ledger, the dial, the map) are paid once per minute, not
// per request. Requires the incremental cache wired in open-next.config.ts,
// or this is inert on Workers.
export const revalidate = 60;

interface HomePageProps {
  params: Promise<{ locale: Locale }>;
}

/* The hreflang pair lives here rather than on the layout: on any deeper page
   the "other edition" is that page's own /en twin, not the root, and the old
   site-wide roots told crawlers every page's alternate was the homepage. */
export async function generateMetadata({ params }: HomePageProps): Promise<Metadata> {
  const { locale } = await params;
  return {
    alternates: {
      canonical: locale === 'he' ? '/' : '/en',
      languages: { he: '/', en: '/en', 'x-default': '/' },
    },
  };
}

/**
 * The front page (docs/SITE_BENTO.md §4): the country as the opening - the
 * live map, the paper's reminder, the ask, the newest votes - and then the
 * running order the home has always carried, evidence first: the tabbed
 * desk, the locality desk, the ask, the score chapter, the live map.
 */
export default async function HomePage({ params }: HomePageProps) {
  const { locale } = await params;
  const [figures, map] = await Promise.all([bentoFigures(), mapReadings()]);

  return (
    <BentoMain page="home">
      <HomeOpening locale={locale} figures={figures} map={map} />
      <HomeFilm locale={locale} />
      <HomeDesks locale={locale} />
    </BentoMain>
  );
}
