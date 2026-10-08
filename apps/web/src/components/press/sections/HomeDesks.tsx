import { LocalityDesk } from '@/components/press/GeoGate/LocalityDesk';
import { ConsensusSheet } from '@/components/press/home/ConsensusSheet';
import { JoinSheet } from '@/components/press/home/JoinSheet';
import { ScoreSheet } from '@/components/press/home/ScoreSheet';
import type { Locale } from '@/lib/i18n';
import { IsraelMapDesk } from './IsraelMapDesk';

/**
 * The front page's running order under its opening screen: the tabbed desk,
 * the locality desk, the ask, the score chapter, the live map. One order for
 * every page that prints the front page under its own opening (the home, the
 * bento study). The locality desk also stands the site's GeoGate down: the
 * question is asked in the page's own flow, not by a modal over the opening.
 *
 * Each desk is a sheet of the bento page, composed after its wireframe
 * (docs/HOME_SHEETS.md): one table, read by the sheets, the wire drawing
 * and the e2e oracle alike.
 */
export function HomeDesks({
  locale,
  path,
}: {
  readonly locale: Locale;
  /** The page the local desk's links return to; the locale home by default. */
  readonly path?: string;
}) {
  return (
    <>
      <ConsensusSheet locale={locale} path={path} />
      <LocalityDesk locale={locale} />
      {/* The ask sits right behind the evidence now: the reader has just
          flipped through what is actually open, and "how do I take part"
          is the next question - not the page's goodbye. The full argument
          (the four claims and their backdrops) moved to /how-it-works. */}
      <JoinSheet locale={locale} />
      {/* One claim stays on the front page: the score. It is the claim
          the desks themselves cannot make - that all of this adds up to
          a number the authority carries into the next election - printed
          from the reads (docs/HOME_SHEETS.md §3.4). The other three
          chapters print on /how-it-works, where the argument runs in full. */}
      <ScoreSheet locale={locale} />
      {/* The live map closes the evidence: every open municipal topic
          pinned to its town, the country answering the score above it. */}
      <IsraelMapDesk locale={locale} />
    </>
  );
}
