import { BeatScoresStage } from '@/components/press/CinematicIntro/stages/BeatStages';
import { FRONT_PAGE_CHAPTERS } from '@/components/press/CinematicIntro/thesisBeats';
import { LocalityDesk } from '@/components/press/GeoGate/LocalityDesk';
import type { Locale } from '@/lib/i18n';
import { DeskTabs } from './DeskTabs';
import { HowToJoin } from './HowToJoin';
import { IsraelMapDesk } from './IsraelMapDesk';
import { KnessetDesk } from './KnessetDesk';
import { localPanelFor } from './localPanel';
import { ThesisChapters } from './ThesisChapters';

/**
 * The front page's running order under its opening screen: the tabbed desk,
 * the locality desk, the ask, the score chapter, the live map. One order for
 * every page that prints the front page under its own opening (the home, the
 * bento study). The locality desk also stands the site's GeoGate down: the
 * question is asked in the page's own flow, not by a modal over the opening.
 */
export function HomeDesks({ locale }: { readonly locale: Locale }) {
  return (
    <>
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
    </>
  );
}
