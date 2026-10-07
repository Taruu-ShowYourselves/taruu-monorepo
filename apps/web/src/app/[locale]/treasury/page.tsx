import type { Metadata } from 'next';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { TreasuryHero } from './components/TreasuryHero';
import { TreasuryDashboard } from './components/TreasuryDashboard';
import type { Locale } from '@/lib/i18n';

const META: Record<Locale, Metadata> = {
  he: {
    title: 'לוח הכפלה | קרן רשותית',
    description:
      'צפו ביתרת הקרן הרשותית, תרומות מקומיות ותמיכה חיצונית - השפעת SocialFi בפעולה.',
  },
  en: {
    title: 'The multiplier board | Municipal fund',
    description:
      'Watch the municipal fund balance, local contributions and external support - the SocialFi effect at work.',
  },
};

interface TreasuryPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: TreasuryPageProps): Promise<Metadata> {
  const { locale } = await params;
  return META[locale];
}

/**
 * /treasury - the municipal fund (docs/SITE_BENTO.md §5, Money): a
 * `ribbon` opening of the fund's rules, then the live board as a `mosaic`
 * and its ledger as a `column`.
 */
export default async function TreasuryPage({ params }: TreasuryPageProps) {
  const { locale } = await params;

  return (
    <BentoMain page="treasury">
      <TreasuryHero locale={locale} />
      <TreasuryDashboard locale={locale} />
    </BentoMain>
  );
}
