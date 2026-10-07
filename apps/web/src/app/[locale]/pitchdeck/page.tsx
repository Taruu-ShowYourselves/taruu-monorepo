import type { Metadata } from 'next';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { EXPLAIN_COPY, explainPlate } from '@sync/civic/press/Explain.copy';
import { EventDashboard } from '@/components/press';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Cta, Kicker, Lede, Title } from '@/components/press/bento/type';
import { CaseSheet } from '@/components/press/explain/CaseSheet';
import { DeclarationSheet } from '@/components/press/explain/DeclarationSheet';
import { Plate } from '@/components/press/explain/Plate';
import { ConsensusDesk, KnessetDesk } from '@/components/press/sections';
import { navHref, type Locale } from '@/lib/i18n';
import styles from '@/components/press/explain/Explain.module.css';

// The investor edition: the case and the live desks, on the same data as the
// homepage. Same 60s revalidate rationale: the dashboard re-polls /api/votes
// and /api/stats/* every 30s, so only the pre-hydration shell can be stale,
// and only for a minute.
export const revalidate = 60;

interface PitchDeckMetaCopy {
  title: string;
  description: string;
}

const META: Record<Locale, PitchDeckMetaCopy> = {
  he: {
    title: 'מצגת',
    description:
      'המהדורה המלאה של תַּרְאוּ: המנגנון האזרחי, שולחן הקונצנזוס, סדר היום של הכנסת והנתונים החיים.',
  },
  en: {
    title: 'Deck',
    description:
      'The full Taruu edition: the civic mechanism, the consensus desk, the Knesset agenda and the live numbers.',
  },
};

interface PitchDeckPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({
  params,
}: PitchDeckPageProps): Promise<Metadata> {
  const { locale } = await params;
  // Investor-facing surface, not a public entry point: kept out of the sitemap
  // and out of the index so it does not compete with the homepage for the
  // same queries.
  return { ...META[locale], robots: { index: false, follow: false } };
}

/**
 * The investor edition (docs/SITE_BENTO.md §5), noindex: the case and the
 * declaration the public pages argue, then the live surfaces that make them
 * true - the consensus desk, the live numbers, the Knesset desk - each a
 * functional component set whole in a tile.
 *
 * Running order: `column` (the case) · `triptych` (the declaration) ·
 * `solo` (the desk) · `notch` (the live numbers) · `solo` (the Knesset).
 */
export default async function PitchDeckPage({ params }: PitchDeckPageProps) {
  const { locale } = await params;
  const x = EXPLAIN_COPY[locale];
  const bento = BENTO_COPY[locale];

  return (
    <BentoMain page="pitchdeck">
      <CaseSheet locale={locale} />
      <DeclarationSheet locale={locale} />

      <Sheet composition="solo" label={x.deckDeskKicker}>
        <Tile area="main" kind="bare" className={styles.desk}>
          <ConsensusDesk locale={locale} />
        </Tile>
      </Sheet>

      <Sheet composition="notch" label={x.deckLiveKicker}>
        <Tile area="slab" kind="bare" mark={1} className={styles.desk}>
          <EventDashboard locale={locale} />
        </Tile>
        <Tile area="a" kind="paper" mark={2}>
          <Kicker>{x.deckLiveKicker}</Kicker>
          <Title>{x.deckLiveTitle}</Title>
          <Lede>{x.deckLiveLede}</Lede>
        </Tile>
        <Tile area="b" kind="media" mark={3} className={styles.mediaMin}>
          <Plate plate={explainPlate(locale, 'engraving')} />
        </Tile>
        <Tile area="c" kind="paper" mark={4}>
          <Cta href={navHref(locale, bento.primaryCta.href)} onward>
            {bento.primaryCta.label}
          </Cta>
        </Tile>
      </Sheet>

      <Sheet composition="solo" label={x.deckKnessetKicker}>
        <Tile area="main" kind="bare" className={styles.desk}>
          <KnessetDesk locale={locale} />
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
