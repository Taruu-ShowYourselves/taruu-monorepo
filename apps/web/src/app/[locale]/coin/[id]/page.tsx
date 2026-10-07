import type { Metadata } from 'next';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { CoinDossier } from '../components/CoinDossier';
import type { Locale } from '@/lib/i18n';

export const metadata: Metadata = {
  title: 'BAG · bags.fm',
  description:
    'תיק ה-BAG: ההצבעה שהוא מגבה ב-bags.fm, ההיצע, סכום הגיוס, מחזיקי ה-BAG והחתימה בבלוקצ׳יין. שקוף ומאומת.',
};

interface CoinDetailPageProps {
  params: Promise<{ locale: Locale; id: string }>;
}

/**
 * /coin/[id] - one BAG's dossier (docs/SITE_BENTO.md §5, Money): a `ribbon`
 * of its name and figures, then a `split` of its ledger, its mint and how it
 * works. The dossier is three client reads, so the sheets are its own.
 */
export default async function CoinDetailPage({ params }: CoinDetailPageProps) {
  const { locale, id } = await params;

  return (
    <BentoMain page="coin-dossier">
      <CoinDossier voteId={id} locale={locale} />
    </BentoMain>
  );
}
