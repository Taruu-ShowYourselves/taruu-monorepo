import { notFound, redirect } from 'next/navigation';
import { VOTE_VARIANTS } from '@/lib/living-consensus/civic-votes';
import { isLivingConsensusEnabled } from '@/lib/features/living-consensus';
import { localePrefix, type Locale } from '@/lib/i18n';

/** /votes/preview → the first variant; the switcher on every variant does the rest. */
export default async function VotesPreviewIndex({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = await params;
  if (!isLivingConsensusEnabled()) notFound();
  redirect(`${localePrefix(locale)}/votes/preview/${VOTE_VARIANTS[0]}`);
}
