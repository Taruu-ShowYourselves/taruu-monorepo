import { Metadata } from 'next';
import { Masthead } from '@/components/press';
import {
  ConsensusDesk,
  Colophon,
  HowItWorksHero,
  IsraelMapDesk,
  ThesisChapters,
} from '@/components/press/sections';
import {
  BeatMandateStage,
  BeatScoresStage,
} from '@/components/press/CinematicIntro/stages/BeatStages';
import { FacebookWall } from '@/components/press/sections/FacebookWall';
import type { Locale } from '@/lib/i18n';
import styles from './page.module.css';

interface HowItWorksMetaCopy {
  title: string;
  description: string;
}

const META: Record<Locale, HowItWorksMetaCopy> = {
  he: {
    title: 'איך זה עובד?',
    description:
      'ארבעה פרקים, כל אחד על הראיות שלו: מאזינים לאזרחים בפייסבוק, פותחים הצבעה אזרחית, הרשות צוברת ציון - ואם היא לא מכבדת את המנדט, פונים לבית משפט.',
  },
  en: {
    title: 'How does it work?',
    description:
      'Four chapters, each on its own evidence: listening to citizens on Facebook, opening civic ballots, the authority accruing a score - and court, if the mandate is not honoured.',
  },
};

interface HowItWorksPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({
  params,
}: HowItWorksPageProps): Promise<Metadata> {
  const { locale } = await params;
  return META[locale];
}

/* The chapters read live desks and ledgers; same trade as the homepage -
   a fresh-enough shell, never a per-request SSR. */
export const revalidate = 60;

/**
 * The mechanism, argued in full.
 *
 * The homepage keeps one claim (the score) and sends the reader here for the
 * other three: this page prints all four thesis chapters in order, each on
 * the evidence that makes it true - the Facebook wall behind the listening
 * claim, the live desk drifting behind the majority, the score field, the
 * mandate sheet. The live map answers the chapters, and the colophon carries
 * the ask.
 *
 * This URL redirected to /what-is-taruu for a while; it is a real page again,
 * and /what-is-taruu keeps the prospectus register (the three branches, the
 * declaration) for the reader who wants the case rather than the mechanics.
 */
export default async function HowItWorksPage({ params }: HowItWorksPageProps) {
  const { locale } = await params;

  return (
    <div className="np-page">
      {/* overlay: the hero below carries the wordmark; the dock stands over
          the chapters, which mark themselves [data-nav-reveal]. */}
      <Masthead locale={locale} overlay />
      <main className={styles.main}>
        <HowItWorksHero locale={locale} />
        <ThesisChapters
          locale={locale}
          backdrops={[
            /* The listening claim stands in front of what is being listened
               to: the top-engagement posts, in Facebook's own chrome. */
            <FacebookWall key="facebook" locale={locale} />,
            {
              /* drifting: the majority claim stands in front of a LIVE
                 river, not a still of one. */
              node: (
                <ConsensusDesk key="desk" locale={locale} decorative drifting />
              ),
              washed: true,
            },
            /* stacked: surveyed fields, not rooms - below the desktop
               breakpoint they set as a band under the claim. */
            {
              node: <BeatScoresStage key="scores" locale={locale} />,
              stacked: true,
            },
            {
              node: <BeatMandateStage key="mandate" locale={locale} />,
              stacked: true,
            },
          ]}
        />
        <IsraelMapDesk locale={locale} />
      </main>
      <Colophon locale={locale} />
    </div>
  );
}
