import type { ReactNode } from 'react';
import { DESK_TABS_COPY } from '@sync/civic/press/DeskTabs.copy';
import { HOW_TO_JOIN_COPY } from '@sync/civic/press/HowToJoin.copy';
import { MAP_COPY } from '@sync/civic/press/IsraelMap.copy';
import { LOCALITY_DESK_COPY } from '@sync/civic/press/LocalityDesk.copy';
import { STAGE_COPY } from '@sync/civic/press/BeatStages.copy';
import { BeatScoresStage } from '@/components/press/CinematicIntro/stages/BeatStages';
import { FRONT_PAGE_CHAPTERS } from '@/components/press/CinematicIntro/thesisBeats';
import { LocalityDesk } from '@/components/press/GeoGate/LocalityDesk';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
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
 *
 * Each desk is a sheet of the bento page (docs/SITE_BENTO.md §4.4). A desk
 * that tiles itself (the tabbed river's bento, the map) sits in a `solo`
 * sheet; the sheet frames it at the page's measure and rhythm.
 */
export function HomeDesks({
  locale,
  path,
}: {
  readonly locale: Locale;
  /** The page the local desk's links return to; the locale home by default. */
  readonly path?: string;
}) {
  const desk = (label: string, children: ReactNode) => (
    <Sheet composition="solo" label={label}>
      <Tile area="main" kind="bare">
        {children}
      </Tile>
    </Sheet>
  );
  return (
    <>
      {desk(
        DESK_TABS_COPY[locale].sectionLabel,
        <DeskTabs
          locale={locale}
          localPanel={localPanelFor(locale, path)}
          nationalPanel={<KnessetDesk locale={locale} embedded />}
        />
      )}
      {desk(LOCALITY_DESK_COPY[locale].askHeadline, <LocalityDesk locale={locale} />)}
      {/* The ask sits right behind the evidence now: the reader has just
          flipped through what is actually open, and "how do I take part"
          is the next question - not the page's goodbye. The full argument
          (the four claims and their backdrops) moved to /how-it-works. */}
      {desk(HOW_TO_JOIN_COPY[locale].headline, <HowToJoin locale={locale} />)}
      {/* One claim stays on the front page: the score. It is the claim
          the desks themselves cannot make - that all of this adds up to
          a number the authority carries into the next election - and it
          stands on the live score field. The other three chapters print
          on /how-it-works, where the argument runs in full. */}
      {desk(
        STAGE_COPY[locale].scoresKicker,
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
      )}
      {/* The live map closes the evidence: every open municipal topic
          pinned to its town, the country answering the score above it. */}
      {desk(MAP_COPY[locale].headline, <IsraelMapDesk locale={locale} />)}
    </>
  );
}
