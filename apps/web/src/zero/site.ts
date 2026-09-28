/**
 * The zero-DOM surface's site (docs/ZERO_DOM.md §4, "The site around the day"):
 * a version's day inside the homepage's own order - the opening, the day, the
 * national desk, how to join, the argument, the colophon. Every word is the copy the readable site
 * prints; none is written for the canvas.
 */

import { COLOPHON_COPY } from '@/components/press/sections/Colophon.copy';
import { HOW_TO_JOIN_COPY } from '@/components/press/sections/HowToJoin.copy';
import { KNESSET_DESK_COPY } from '@/components/press/sections/KnessetDesk.copy';
import { OPENING_COPY, plainOf, THESIS_BEATS } from '@/components/press/CinematicIntro/thesisBeats';
import { formatBillTitle } from '@/lib/knesset/billTitle';
import { printRun } from '@/lib/knesset/printRun';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { ClosedRecord } from '@/lib/living-consensus/closed';
import { ANSWER_SYMBOLS } from '@/lib/zero-dom/limits';
import {
  choices,
  composeDay,
  placed,
  question,
  recordOf,
  said,
  type DayInput,
  type DayScreen,
  type DayVariant,
} from './day';

/** The national desk's ballots, read as the town's are. */
export interface National {
  readonly open: readonly CivicBallot[];
  /** The Knesset's ballots could not be read; `open` is empty for that reason. */
  readonly unavailable: boolean;
  /** What was decided in the Knesset. */
  readonly record: ClosedRecord | null;
}

export interface SiteInput extends DayInput {
  readonly national: National;
}

/** The readable site's pages the colophon leaves for, in its order. */
const COLOPHON_PAGES = ['about', 'faq', 'privacy', 'terms'] as const;

/**
 * The opening: the purpose line at the headline's size and the mechanism under
 * it. It holds no choice - a choice would make the headline give way to keep it
 * in view (the settings chain) - and a step down is the start.
 */
function opening(input: DayInput): DayScreen {
  const words = OPENING_COPY[input.locale];
  return {
    id: 'opening',
    ballot: null,
    content: {
      header: COLOPHON_COPY[input.locale].wordmark,
      title: plainOf(words.headline),
      titleScale: input.titleScale,
      body: [plainOf(words.standfirst)],
    },
    opens: {},
  };
}

/**
 * The national desk, the homepage's second tab: its print run as choices, each
 * question a screen off the run - a step forward goes on to the next of the
 * run, back returns to the desk, and past the last on to `after`. A bill's
 * citation is set as the readable desk sets it: the instrument over the
 * subject, the qualifying clause under it. Without open questions the desk says
 * why and leaves for its page. What the Knesset decided follows the desk, as
 * the section's record sets it for the Knesset.
 */
function nationalDesk(input: SiteInput, after: string): DayScreen[] {
  const { locale, copy, national } = input;
  // One screen holds as many choices as there are marks to tell them apart.
  const run = printRun(national.open, ({ vote }) => vote.heat, ANSWER_SYMBOLS.length);
  const decided = recordOf(
    input,
    { id: 'knesset-record', name: copy.recordKnesset, closed: national.record },
    run[0]?.vote.id ?? null
  );
  return [...openDesk(input, run, decided[0]?.id ?? after), ...decided];
}

/** The desk and its questions; `after` is where a step past the last question goes. */
function openDesk(input: SiteInput, run: readonly CivicBallot[], after: string): DayScreen[] {
  const { locale, copy, national } = input;
  const words = KNESSET_DESK_COPY[locale];
  const head = {
    header: words.kicker,
    title: `${words.headlineLead} ${words.headlineAccent}`,
    titleScale: input.titleScale,
  };
  if (!run.length) {
    return [
      choices(
        'knesset',
        {
          ...head,
          body: national.unavailable ? [copy.unavailable] : [words.emptyLede, words.emptyNote],
        },
        [{ id: 'about', label: words.emptyCta, leaves: 'knesset' }]
      ),
    ];
  }
  const bills = run.map((ballot) => ({ ballot, bill: formatBillTitle(ballot.vote.title) }));
  const desk = choices(
    'knesset',
    { ...head, body: [words.standfirst] },
    bills.map(({ ballot, bill }) => ({
      id: ballot.vote.id,
      label: bill.headline,
      opens: ballot.vote.id,
    }))
  );
  const asked = bills.map(
    ({ ballot, bill }, index): DayScreen => ({
      ...question(
        input,
        { ...ballot, vote: { ...ballot.vote, title: bill.headline } },
        bill.kicker,
        1,
        bill.qualifier ?? said(input, ballot, false)
      ),
      steps: { forward: bills[index + 1]?.ballot.vote.id ?? after, back: 'knesset' },
    })
  );
  return [desk, ...asked];
}

/**
 * How to join: the ask with its routes as choices; each route is a screen off
 * the run whose one choice leaves for the page the route starts on.
 */
function join(input: DayInput, after: string): DayScreen[] {
  const words = HOW_TO_JOIN_COPY[input.locale];
  const ask = choices(
    'join',
    { header: words.kicker, title: words.headline, body: [words.standfirst] },
    words.routes.map((route) => ({
      id: route.index,
      label: route.label,
      opens: `route-${route.index}`,
    }))
  );
  const routes = words.routes.map(
    (route): DayScreen => ({
      ...choices(
        `route-${route.index}`,
        { header: words.kicker, title: route.label, body: [route.body] },
        [{ id: 'go', label: route.cta, leaves: route.href }]
      ),
      steps: { forward: after, back: 'join' },
    })
  );
  return [ask, ...routes];
}

/** The argument: the four claims, one screen each. */
function argument(input: DayInput): DayScreen[] {
  const { locale, titleScale } = input;
  return THESIS_BEATS[locale].map((beat, index) => ({
    id: `claim-${index}`,
    ballot: null,
    content: {
      header: COLOPHON_COPY[locale].wordmark,
      title: plainOf(beat.head),
      titleScale,
      body: beat.note ? [plainOf(beat.note)] : [],
    },
    opens: {},
  }));
}

/** The colophon: the ask to stay, the tagline, and the pages it leaves for. */
function colophon(input: DayInput): DayScreen {
  const words = COLOPHON_COPY[input.locale];
  const next = input.civic.open.length > 0 ? words.subHeadRedLive : words.subHeadRed;
  return choices(
    'colophon',
    { header: words.kicker, title: `${words.subHead} ${next}`, body: [words.tagline] },
    COLOPHON_PAGES.map((page) => ({ id: page, label: words[page], leaves: page }))
  );
}

/** The site of a version: its run, then its off-run screens, each placed on the rail. */
export function composeSite(variant: DayVariant, input: SiteInput): DayScreen[] {
  const day = composeDay(variant, input);
  const told = argument(input);
  const national = nationalDesk(input, 'join');
  const [ask, ...routes] = join(input, told[0]?.id ?? 'colophon');
  const run = [opening(input), ...day, ...national, ask, ...told, colophon(input)];
  return placed([
    ...run.filter(({ steps }) => !steps),
    ...run.filter(({ steps }) => steps),
    ...routes,
  ]);
}
