import type { Metadata } from 'next';
import { Masthead, Ticker } from '@/components/press';
import {
  Colophon,
  ConsensusDesk,
  FrontPageLead,
  HowToJoin,
  IsraelMapDesk,
  KnessetDesk,
} from '@/components/press/sections';
import { LocalityDesk } from '@/components/press/GeoGate/LocalityDesk';
import { localePath, type Locale } from '@/lib/i18n';
import styles from './variant.module.css';

/**
 * Homepage variant 1 of 4 - "front page".
 *
 * The control opens on the cinematic intro and spends a full screen on each
 * beat; the argument (four thesis chapters) sits between the desks and the
 * ask. This arm cuts all of that: the claim and the live count share the
 * first screen, the desk is one scroll away, and the only argument left is
 * the count itself. What it tests is whether a reader who is handed evidence
 * immediately converts better than one who is walked through a story first.
 *
 * Everything below the lead is the same live furniture the control uses, in
 * the same press language - the variable under test is the opening and the
 * order, not the design system.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// The desks re-poll client-side; only the pre-hydration shell can be stale.
export const revalidate = 60;

interface VariantPageProps {
  params: Promise<{ locale: Locale }>;
}

export default async function HomepageVariantOne({ params }: VariantPageProps) {
  const { locale } = await params;

  return (
    <div className={`np-page ${styles.page}`}>
      <main>
        <div className={styles.hero}>
          <Masthead
            compact
            locale={locale}
            liveDashboardHref={`${localePath(locale, '/1')}#live-count`}
          />
          <Ticker locale={locale} />
          <FrontPageLead locale={locale} />
        </div>
        {/* Two standing desks, not two tabs. The tabbed desk opened on the
            municipal edition, so the national one - 58 open government topics
            - was a click nobody made. Here both are sections a reader
            scrolls through, and the national desk keeps its own headline. */}
        <ConsensusDesk locale={locale} />
        <KnessetDesk locale={locale} />
        <LocalityDesk locale={locale} />
        <IsraelMapDesk locale={locale} />
        <HowToJoin locale={locale} />
      </main>
      <Colophon locale={locale} />
    </div>
  );
}
