import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Colophon } from '@/components/press/sections';
import { HomeDesks } from '@/components/press/sections/HomeDesks';
import { BentoNotch } from '@/components/press/bento/BentoNotch';
import { BentoTriptych } from '@/components/press/bento/BentoTriptych';
import { BENTO_VARIANTS, isBentoVariant, type BentoVariant } from '@/lib/home-bento';
import type { Locale } from '@/lib/i18n';
import { bentoFigures } from '@/server/read/bento-figures';

export const revalidate = 60;

interface BentoPreviewProps {
  params: Promise<{ locale: Locale; variant: string }>;
}

export function generateStaticParams() {
  return BENTO_VARIANTS.map((variant) => ({ variant }));
}

// Previews of the home's opening screen as a bento; never indexed.
export const metadata: Metadata = { robots: { index: false, follow: false } };

const COMPOSITIONS: Record<BentoVariant, typeof BentoTriptych> = {
  triptych: BentoTriptych,
  notch: BentoNotch,
};

/**
 * /bento/{triptych|notch} - one bento composition of the home's opening
 * screen (docs/HOME_BENTO_STUDY.md), then the home's own running order and
 * colophon, so each can be judged as it would ship.
 */
export default async function BentoPreviewPage({ params }: BentoPreviewProps) {
  const { locale, variant } = await params;
  if (!isBentoVariant(variant)) notFound();
  const Composition = COMPOSITIONS[variant];
  const figures = await bentoFigures();

  return (
    <div className="np-page">
      <main>
        <Composition locale={locale} figures={figures} />
        <HomeDesks locale={locale} />
      </main>
      <Colophon locale={locale} />
    </div>
  );
}
