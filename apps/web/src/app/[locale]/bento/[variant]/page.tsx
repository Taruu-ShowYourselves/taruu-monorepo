import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { RUNNING_ORDERS } from '@sync/civic/press/home-running-order';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { RunningOrder } from '@/components/press/home/RunningOrder';
import { BENTO_VARIANTS, isBentoVariant } from '@/lib/home-bento';
import { localePath, type Locale } from '@/lib/i18n';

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
 * desks, so each can be judged as it would ship. Each variant's order is the
 * table's (`RUNNING_ORDERS`, docs/HOME_COMPOSER.md).
 */
export default async function BentoPreviewPage({ params }: BentoPreviewProps) {
  const { locale, variant } = await params;
  if (!isBentoVariant(variant)) notFound();
  const page = `bento-${variant}` as const;

  return (
    <BentoMain page={page}>
      <RunningOrder
        pieces={RUNNING_ORDERS[page]}
        locale={locale}
        path={localePath(locale, `/bento/${variant}`)}
      />
    </BentoMain>
  );
}
