import type { Metadata } from 'next';
import React, { Suspense } from 'react';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import type { Locale } from '@/lib/i18n';
import { ThankYouView } from './components/ThankYouView';

// Cast Suspense for React 19 type compatibility (matches settings/social-connections).
const SuspenseWrapper = Suspense as unknown as (props: {
  fallback?: React.ReactNode;
  children?: React.ReactNode;
}) => React.JSX.Element;

const METADATA: Record<Locale, Metadata> = {
  he: {
    title: 'ההזמנה התקבלה | חנות המערכת',
    description: 'אישור הזמנה: שילוח תוך 7–14 ימי עסקים וחשבונית מס במייל.',
  },
  en: {
    title: 'Order Received | The Store',
    description:
      'Order confirmation: shipping within 7–14 business days and a tax invoice by email.',
  },
};

interface ThankYouPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: ThankYouPageProps): Promise<Metadata> {
  const { locale } = await params;
  return METADATA[locale];
}

/** /store/thank-you (docs/SITE_BENTO.md §5, Money): the order's confirmation as a `split` opening. */
export default async function ThankYouPage({ params }: ThankYouPageProps) {
  const { locale } = await params;

  return (
    <BentoMain page="store-thank-you">
      <SuspenseWrapper fallback={null}>
        <ThankYouView locale={locale} />
      </SuspenseWrapper>
    </BentoMain>
  );
}
