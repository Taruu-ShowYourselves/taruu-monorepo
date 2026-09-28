/**
 * The zero-DOM surface's site (docs/ZERO_DOM.md §4, "The site around the day"):
 * a version's day inside the homepage's own order - the opening, the day, the
 * national desk, the locality desk, how to join, the argument, the colophon. Every word is the copy the readable site
 * prints; none is written for the canvas.
 */

import { COLOPHON_COPY } from '@/components/press/sections/Colophon.copy';
import { HOW_TO_JOIN_COPY } from '@/components/press/sections/HowToJoin.copy';
import { LOCALITY_DESK_COPY } from '@/components/press/GeoGate/LocalityDesk.copy';
import { KNESSET_DESK_COPY } from '@/components/press/sections/KnessetDesk.copy';
import {
  FRONT_PAGE_CHAPTERS,
  OPENING_COPY,
  plainOf,
  THESIS_BEATS,
} from '@/components/press/CinematicIntro/thesisBeats';
import { CHAPTER_DOORS, chapterDoor } from '@/components/press/sections/ChapterCta.copy';
import { formatBillTitle } from '@/lib/knesset/billTitle';
import { printRun } from '@/lib/knesset/printRun';
import { hasLaunched } from '@/lib/launch';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { ClosedRecord } from '@/lib/living-consensus/closed';
import { quickPicksFor } from '@/lib/locality';
import { ANSWER_SYMBOLS } from '@/lib/zero-dom/limits';
import {
  choices,
  composeDay,
  joined,
  placed,
  question,
  recordOf,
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

/** Why asking the device where it is found no town. */
export type LocateFailure = 'unsupported' | 'nearby' | 'permission';

/** Where the reader stands. */
export interface Locality {
  /** The reader's own town - their standing choice - or null before they chose one. */
  readonly home: string | null;
  /** The town the device's position matched, waiting for the reader to confirm it. */
  readonly detected: string | null;
  readonly failed: LocateFailure | null;
}

export interface SiteInput extends DayInput {
  readonly national: National;
  readonly locality: Locality;
}

/** The site's first screen; the day starts on the run's next one. */
export const OPENING = 'opening';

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
    id: OPENING,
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
  const run = printRun(
    national.open,
    { heat: ({ vote }) => vote.heat, id: ({ vote }) => vote.id },
    ANSWER_SYMBOLS.length
  );
  const decided = recordOf(
    input,
    { id: 'knesset-record', name: copy.recordKnesset, closed: national.record },
    run[0]?.vote.id ?? null
  );
  return [...openDesk(input, run, decided[0]?.id ?? after), ...decided];
}

/** The desk and its questions; `after` is where a step past the last question goes. */
function openDesk(input: SiteInput, run: readonly CivicBallot[], after: string): DayScreen[] {
  const { copy, national } = input;
  const words = KNESSET_DESK_COPY[input.locale];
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
  // Two amendments to one law share a subject; their clauses tell them apart.
  const shared = (headline: string) =>
    bills.filter(({ bill }) => bill.headline === headline).length > 1;
  const desk = choices(
    'knesset',
    { ...head, body: [words.standfirst] },
    bills.map(({ ballot, bill }) => ({
      id: ballot.vote.id,
      label: shared(bill.headline) ? joined(bill.headline, bill.qualifier) : bill.headline,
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
        // An agenda item was not raised by residents: no prompt, only its clause.
        bill.qualifier
      ),
      steps: { forward: bills[index + 1]?.ballot.vote.id ?? after, back: 'knesset' },
    })
  );
  return [desk, ...asked];
}

/**
 * The locality desk: whose day this is. It asks for the reader's town - or,
 * once they chose, names it - and offers the device's position and the largest
 * towns as choices, each reading that town's day. A position the device matched
 * is a screen off the run that asks before it counts: a guess is never
 * committed on its own. The position never leaves the device.
 */
function locality(input: SiteInput, after: string): DayScreen[] {
  const { locale, titleScale } = input;
  const { home, detected, failed } = input.locality;
  const words = LOCALITY_DESK_COPY[locale];
  const failure = failed
    ? {
        unsupported: words.errNoGeoSupport,
        nearby: words.errNoMatchNearby,
        permission: words.errNoPermission,
      }[failed]
    : null;
  const face = home
    ? {
        header: words.settledKicker,
        title: `${words.settledLede} ${home}`,
        lede: words.settledNote,
      }
    : { header: words.kicker, title: words.askHeadline, lede: words.askLede };
  const desk = choices(
    'locality',
    {
      header: face.header,
      title: face.title,
      titleScale,
      body: [failure ?? face.lede, words.privacy],
    },
    [
      { id: 'locate', label: words.locateCta, acts: { kind: 'locate' } },
      ...quickPicksFor(home).map(({ name }, index) => ({
        id: `town-${index}`,
        label: name,
        acts: { kind: 'town', town: name } as const,
      })),
    ]
  );
  if (!detected) return [desk];
  const confirm: DayScreen = {
    ...choices(
      'locality-confirm',
      {
        header: words.kicker,
        title: `${words.confirmLede} ${detected}`,
        titleScale,
        body: [words.confirmAsk],
      },
      [
        { id: 'yes', label: words.confirmYes, acts: { kind: 'town', town: detected } },
        { id: 'no', label: words.cancel, opens: 'locality' },
      ]
    ),
    steps: { forward: after, back: 'locality' },
  };
  return [desk, confirm];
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

/**
 * The argument as the front page prints it: its claims (`FRONT_PAGE_CHAPTERS`),
 * one screen each, each with the door to the part of the site that makes it
 * true - the reader's own town's where they chose one.
 */
function argument(input: SiteInput): DayScreen[] {
  const { locale, titleScale } = input;
  const beats = THESIS_BEATS[locale];
  return FRONT_PAGE_CHAPTERS.flatMap((index) => {
    const beat = beats[index];
    if (!beat) return [];
    const door = chapterDoor(CHAPTER_DOORS[index], input.locality.home, locale);
    return [
      choices(
        `claim-${index}`,
        {
          header: COLOPHON_COPY[locale].wordmark,
          title: plainOf(beat.head),
          titleScale,
          body: beat.note ? [plainOf(beat.note)] : [],
        },
        [{ id: 'door', label: door.label, leaves: door.path }]
      ),
    ];
  });
}

/**
 * The colophon: the ask to stay - not to miss the first vote, or the next once
 * the national launch has passed, as the readable colophon asks - the tagline,
 * and the pages it leaves for.
 */
function colophon(input: DayInput): DayScreen {
  const words = COLOPHON_COPY[input.locale];
  const next = hasLaunched(input.now) ? words.subHeadRedLive : words.subHeadRed;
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
  const national = nationalDesk(input, 'locality');
  const [ask, ...routes] = join(input, told[0]?.id ?? 'colophon');
  const run = [
    opening(input),
    ...day,
    ...national,
    ...locality(input, 'join'),
    ask,
    ...told,
    colophon(input),
  ];
  return placed([
    ...run.filter(({ steps }) => !steps),
    ...run.filter(({ steps }) => steps),
    ...routes,
  ]);
}
