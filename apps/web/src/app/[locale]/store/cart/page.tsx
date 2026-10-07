import type { Metadata } from 'next';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import type { Locale } from '@/lib/i18n';
import { CartView } from './components/CartView';

const METADATA: Record<Locale, Metadata> = {
  he: {
    title: 'העגלה | חנות המערכת',
    description: 'סקירת ההזמנה ומעבר לתשלום מאובטח בשקלים.',
  },
  en: {
    title: 'The Cart | The Store',
    description: 'Review the order and continue to secure payment in shekels.',
  },
};

interface CartPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: CartPageProps): Promise<Metadata> {
  const { locale } = await params;
  return METADATA[locale];
}

/** /store/cart (docs/SITE_BENTO.md §5, Money): the cart and its checkout as a `column` band. */
export default async function CartPage({ params }: CartPageProps) {
  const { locale } = await params;

  return (
    <BentoMain page="store-cart">
      <CartView locale={locale} />
    </BentoMain>
  );
}
