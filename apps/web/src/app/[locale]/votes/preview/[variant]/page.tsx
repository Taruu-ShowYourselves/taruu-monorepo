import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { CivicVotesDesk, VariantSwitcher } from '@/components/press/sections/civic-votes';
import { isLivingConsensusEnabled } from '@/lib/features/living-consensus';
import { VOTE_VARIANTS, isVoteVariant } from '@/lib/living-consensus/civic-votes';
import { localePrefix, type Locale } from '@/lib/i18n';

interface VotesPreviewProps {
  params: Promise<{ locale: Locale; variant: string }>;
  searchParams: Promise<Partial<Record<'scope' | 'topic' | 'cat' | 'q', string | string[]>>>;
}

export function generateStaticParams() {
  return VOTE_VARIANTS.map((variant) => ({ variant }));
}

// Side-by-side previews of the civic votes section; never indexed.
export const metadata: Metadata = { robots: { index: false, follow: false } };

const single = (value: string | string[] | undefined) =>
  typeof value === 'string' && value !== '' ? value : null;

/**
 * /votes/preview/{next|closing|there-here|concerns|headline|agenda} - one variant of
 * the civic votes section in the homepage's slot (docs/CIVIC_VOTES_SECTION.md
 * §6). Behind the Living Consensus gate. The bar and the colophon are the
 * locale layout's (docs/SITE_BENTO.md §3).
 */
export default async function VotesPreviewPage({ params, searchParams }: VotesPreviewProps) {
  const [{ locale, variant }, query] = await Promise.all([params, searchParams]);
  if (!isLivingConsensusEnabled() || !isVoteVariant(variant)) notFound();

  return (
    <BentoMain page="votes-preview">
      <VariantSwitcher locale={locale} current={variant} scope={single(query.scope)} />
      <CivicVotesDesk
        locale={locale}
        variant={variant}
        scope={single(query.scope)}
        topic={single(query.topic)}
        concerns={single(query.cat)}
        query={single(query.q)}
        path={`${localePrefix(locale)}/votes/preview/${variant}`}
      />
    </BentoMain>
  );
}
