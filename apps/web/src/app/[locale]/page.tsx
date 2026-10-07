import { EventDashboard, HomepageExperience, Masthead } from '@/components/press';
import { Colophon } from '@/components/press/sections';
import { HomeDesks } from '@/components/press/sections/HomeDesks';
import { OpeningMandateSheet } from '@/components/press/CinematicIntro/stages/BeatStages';
import type { Metadata } from 'next';
import type { Locale } from '@/lib/i18n';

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
          <HomeDesks locale={locale} />
        </main>
        <Colophon locale={locale} />
      </div>
    </HomepageExperience>
  );
}
