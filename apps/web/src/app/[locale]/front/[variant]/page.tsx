import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { DeskTabs, KnessetDesk } from '@/components/press/sections';
import { FrontPageDesk } from '@/components/press/sections/front-page';
import { isLivingConsensusEnabled } from '@/lib/features/living-consensus';
import { FRONT_VARIANTS, isFrontVariant } from '@/lib/living-consensus/front-page';
import type { Locale } from '@/lib/i18n';

export const revalidate = 60;

interface FrontPreviewProps {
  params: Promise<{ locale: Locale; variant: string }>;
}

export function generateStaticParams() {
  return FRONT_VARIANTS.map((variant) => ({ variant }));
}

// Side-by-side previews of the front-page compositions; never indexed.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * /front/{broadsheet|columns|collage} - one composition of the live desk in
 * the homepage's own slot (masthead, then the tabbed desk), so the three can
 * be compared as they would ship. Behind the Living Consensus gate. The
 * bar and the colophon are the locale layout's (docs/SITE_BENTO.md §3).
 */
export default async function FrontPreviewPage({ params }: FrontPreviewProps) {
  const { locale, variant } = await params;
  if (!isLivingConsensusEnabled() || !isFrontVariant(variant)) notFound();

  return (
    <BentoMain page="front-preview">
      <DeskTabs
        locale={locale}
        localPanel={<FrontPageDesk locale={locale} variant={variant} />}
        nationalPanel={<KnessetDesk locale={locale} embedded />}
      />
    </BentoMain>
  );
}
