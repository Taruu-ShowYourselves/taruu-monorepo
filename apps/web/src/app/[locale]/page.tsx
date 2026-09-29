import { EventDashboard, HomepageExperience, Masthead } from '@/components/press';
import {
  KnessetDesk,
  ConsensusDesk,
  DeskTabs,
  Colophon,
  HowToJoin,
  IsraelMapDesk,
  ThesisChapters,
} from '@/components/press/sections';
import {
  BeatScoresStage,
  OpeningMandateSheet,
} from '@/components/press/CinematicIntro/stages/BeatStages';
import { FRONT_PAGE_CHAPTERS } from '@/components/press/CinematicIntro/thesisBeats';
import { LocalityDesk } from '@/components/press/GeoGate/LocalityDesk';
import { LivingConsensusDesk } from '@/components/press/sections/living-consensus/LivingConsensusDesk';
import { isLivingConsensusEnabled } from '@/lib/features/living-consensus';
import { civicVotesVariant } from '@/lib/features/civic-votes';
import { CivicVotesDesk } from '@/components/press/sections/civic-votes';
import type { Metadata } from 'next';
import { localePath, type Locale } from '@/lib/i18n';

// The homepage carries live civic data, but "live" is the client's job: the
// dashboard and the intro re-poll /api/votes and /api/stats/* every 30s, so
// only the pre-hydration shell can be stale, and only for a minute. Rendering
// it per request instead cost a ~4s TTFB - every visitor paid a full SSR plus
// ~7 Supabase round-trips. Requires the incremental cache wired in
// open-next.config.ts, or this is inert on Workers.
export const revalidate = 60;

interface HomePageProps {
  params: Promise<{ locale: Locale }>;
}

/* The hreflang pair lives here rather than on the layout: on any deeper page
   the "other edition" is that page's own /en twin, not the root, and the old
   site-wide roots told crawlers every page's alternate was the homepage. */
export async function generateMetadata({ params }: HomePageProps): Promise<Metadata> {
  const { locale } = await params;
  return {
    alternates: {
      canonical: locale === 'he' ? '/' : '/en',
      languages: { he: '/', en: '/en', 'x-default': '/' },
    },
  };
}

/**
 * The local desk in the homepage's tabbed section: the civic votes variant when
 * its gate names one, else the Living Consensus canvas behind its own gate,
 * else the shipping ConsensusDesk.
 */
function localPanelFor(locale: Locale) {
  const variant = civicVotesVariant();
  if (variant) {
    return (
      <CivicVotesDesk
        locale={locale}
        variant={variant}
        scope={null}
        topic={null}
        concerns={null}
        query={null}
        path={localePath(locale)}
        mode="home"
      />
    );
  }
  return isLivingConsensusEnabled() ? (
    <LivingConsensusDesk locale={locale} />
  ) : (
    <ConsensusDesk locale={locale} embedded />
  );
}

export default async function HomePage({ params }: HomePageProps) {
  const { locale } = await params;

  return (
    <HomepageExperience
      locale={locale}
      /* One screen, then the desks. The four claims it used to carry are now
         below both of them; see the note on the page body. */
      introStory="opening"
      introOpeningAside={<OpeningMandateSheet locale={locale} />}
      liveDashboard={<EventDashboard locale={locale} />}
    >
      {/* The order a resident needs: evidence first, argument second. The
          intro is one screen - the wordmark, the reminder the paper exists to
          make, the mechanism in one sentence, and the mandate sheet standing
          witness beside them - and then the reader is in the desk.

          The two desks are one tabbed section - מועצות מקומיות and ממשלה - and
          exactly one viewport of river. LocalityDesk follows, where its effect
          is legible: the tabbed river above it re-orders the moment a town is
          chosen.

          HowToJoin moved up from the foot of the page: once the reader has
          seen what is open, "how do I take part" is the next beat, not the
          goodbye. Of the four thesis claims only the score prints here - the
          one claim the desks cannot make themselves. The other three, each on
          its evidence (the Facebook wall, the drifting desk, the mandate
          sheet), run in order on /how-it-works, which the score chapter's
          neighbours point at. The live map
          closes the evidence before the colophon's ask.

          Masthead and Ticker are furniture, not a beat: the nav has to be
          above the first thing a reader might act on, so it leads the site
          layer. */}
      <div className="np-page">
        <main>
          {/* overlay: no banner, no dateline, no flow space - the hero is
              the wordmark, and the nav dock stands over the page only where
              a section asks for it (locality desk, chapters). */}
          <Masthead locale={locale} overlay />
          <DeskTabs
            locale={locale}
            localPanel={localPanelFor(locale)}
            nationalPanel={<KnessetDesk locale={locale} embedded />}
          />
          <LocalityDesk locale={locale} />
          {/* The ask sits right behind the evidence now: the reader has just
              flipped through what is actually open, and "how do I take part"
              is the next question - not the page's goodbye. The full argument
              (the four claims and their backdrops) moved to /how-it-works. */}
          <HowToJoin locale={locale} />
          {/* One claim stays on the front page: the score. It is the claim
              the desks themselves cannot make - that all of this adds up to
              a number the authority carries into the next election - and it
              stands on the live score field. The other three chapters print
              on /how-it-works, where the argument runs in full. */}
          <ThesisChapters
            locale={locale}
            chapters={FRONT_PAGE_CHAPTERS}
            section="claim"
            backdrops={[
              {
                node: <BeatScoresStage key="scores" locale={locale} />,
                stacked: true,
              },
            ]}
          />
          {/* The live map closes the evidence: every open municipal topic
              pinned to its town, the country answering the score above it. */}
          <IsraelMapDesk locale={locale} />
        </main>
        <Colophon locale={locale} />
      </div>
    </HomepageExperience>
  );
}
