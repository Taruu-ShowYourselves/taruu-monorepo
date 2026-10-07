import { Suspense } from 'react';
import type { Metadata } from 'next';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { PILOT_RAIL_COPY } from '@sync/civic/press/ActVote.copy';
import { FlowLoading } from '@/components/press/act/ActTiles';
import { PilotArrivalClient } from '@/components/pilot/PilotArrivalClient';
import type { Locale } from '@/lib/i18n';

const TITLE: Record<Locale, string> = {
  he: 'פיילוט הרשויות',
  en: 'The municipalities pilot',
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: TITLE[locale] ?? TITLE.he,
    robots: { index: false, follow: false },
  };
}

export default async function PilotPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale: raw } = await params;
  const locale: Locale = raw === 'en' ? 'en' : 'he';
  const plates = BENTO_COPY[locale];
  // The arrival page reads ?muni= to preselect the municipality a tracked link
  // pointed at, and useSearchParams() opts the subtree out of prerendering.
  // Without a boundary here that bail-out reaches the page itself and the
  // production build fails outright rather than degrading. The fallback is the
  // pilot's loading sheet, so the prerendered page is never an empty stage.
  return (
    <Suspense
      fallback={
        <FlowLoading
          page="pilot"
          label={PILOT_RAIL_COPY[locale].loading}
          plate={plates.plates[2] ?? plates.slab}
        />
      }
    >
      <PilotArrivalClient />
    </Suspense>
  );
}
