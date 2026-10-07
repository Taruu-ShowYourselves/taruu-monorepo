import { Metadata } from 'next';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { VotesView } from './components/VotesView';
import type { Locale } from '@/lib/i18n';

const METADATA: Record<Locale, Metadata> = {
  he: {
    title: 'הצבעות פומביות',
    description:
      'צפו בהצבעות פעילות, הצבעות שהסתיימו ותוצאות ברשויות המקומיות בישראל.',
  },
  en: {
    title: 'Public Votes',
    description:
      'Follow active votes, concluded votes, and results across Israeli municipalities.',
  },
};

interface VotesPageProps {
  params: Promise<{ locale: Locale }>;
}

/* The page is a static shell (the archive loads client-side), so the shell
   can sit in the incremental cache like the desks' pages do - a cold miss
   was paying a full SSR for markup that never changes within the window. */
export const revalidate = 300;

export async function generateMetadata({
  params,
}: VotesPageProps): Promise<Metadata> {
  const { locale } = await params;
  return METADATA[locale];
}

export default async function VotesPage({ params }: VotesPageProps) {
  const { locale } = await params;

  // The index's two sheets (docs/SITE_BENTO.md §5): the opening's edition
  // and filter, then the list they narrow. Both are VotesView's.
  return (
    <BentoMain page="votes">
      <VotesView locale={locale} />
    </BentoMain>
  );
}
