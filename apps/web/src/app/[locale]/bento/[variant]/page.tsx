import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { BentoNotch } from '@/components/press/bento/BentoNotch';
import { HomeOpening } from '@/components/press/home/HomeOpening';
import { HomeDesks } from '@/components/press/sections/HomeDesks';
import { BENTO_VARIANTS, isBentoVariant } from '@/lib/home-bento';
import { localePath, type Locale } from '@/lib/i18n';
import { bentoFigures } from '@/server/read/bento-figures';
import { mapReadings } from '@/server/read/map-readings';

export const revalidate = 60;

interface BentoPreviewProps {
  params: Promise<{ locale: Locale; variant: string }>;
}

export function generateStaticParams() {
  return BENTO_VARIANTS.map((variant) => ({ variant }));
}

// Previews of the home's opening screen in each composition; never indexed.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * /bento/{triptych|notch} - the home's opening in one composition
 * (docs/HOME_BENTO_STUDY.md, docs/SITE_BENTO.md §2), then the home's own
 * running order, so each can be judged as it would ship.
 */
export default async function BentoPreviewPage({ params }: BentoPreviewProps) {
  const { locale, variant } = await params;
  if (!isBentoVariant(variant)) notFound();
  const [figures, map] = await Promise.all([bentoFigures(), mapReadings()]);

  return (
    <BentoMain page={`bento-${variant}`}>
      {variant === 'triptych' ? (
        <HomeOpening locale={locale} figures={figures} map={map} />
      ) : (
        <BentoNotch locale={locale} figures={figures} />
      )}
      <HomeDesks locale={locale} path={localePath(locale, `/bento/${variant}`)} />
    </BentoMain>
  );
}
