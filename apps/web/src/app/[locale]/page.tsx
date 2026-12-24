import type { Metadata } from 'next';
import { RUNNING_ORDERS } from '@sync/civic/press/home-running-order';
import { OPENING_COPY, plainOf } from '@sync/civic/press/thesisBeats';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { FloatingAppCall } from '@/components/press/chrome/FloatingAppCall';
import { RunningOrder } from '@/components/press/home/RunningOrder';
import type { Locale } from '@/lib/i18n';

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
    // The opening's lede is the page's description; the first screen prints
    // the open votes (docs/HOME_SPOTLIGHT.md §3.1).
    description: plainOf(OPENING_COPY[locale].standfirst),
    alternates: {
      canonical: locale === 'he' ? '/' : '/en',
      languages: { he: '/', en: '/en', 'x-default': '/' },
    },
  };
}

/**
 * The front page (docs/SITE_BENTO.md §4): the home's running order as the
 * table sets it (`RUNNING_ORDERS.home`, docs/HOME_COMPOSER.md), where the
 * reasons for the order are written, and the home's floating app call
 * (docs/HOME_CANVAS_BUILD.md §4.8), held over whatever the order prints
 * between its census markers.
 */
export default async function HomePage({ params }: HomePageProps) {
  const { locale } = await params;

  return (
    <BentoMain page="home">
      <RunningOrder pieces={RUNNING_ORDERS.home} locale={locale} />
      <FloatingAppCall locale={locale} />
    </BentoMain>
  );
}
