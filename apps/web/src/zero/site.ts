/**
 * The zero-DOM surface's site (docs/ZERO_DOM.md §4, "The site around the day"):
 * a version's day inside the homepage's own order - the opening, the day, how
 * to join, the argument, the colophon. Every word is the copy the readable site
 * prints; none is written for the canvas.
 */

import { COLOPHON_COPY } from '@/components/press/sections/Colophon.copy';
import { HOW_TO_JOIN_COPY } from '@/components/press/sections/HowToJoin.copy';
import { OPENING_COPY, plainOf, THESIS_BEATS } from '@/components/press/CinematicIntro/thesisBeats';
import { choices, composeDay, placed, type DayInput, type DayScreen, type DayVariant } from './day';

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
export function composeSite(variant: DayVariant, input: DayInput): DayScreen[] {
  const day = composeDay(variant, input);
  const told = argument(input);
  const [ask, ...routes] = join(input, told[0]?.id ?? 'colophon');
  const run = [opening(input), ...day, ask, ...told, colophon(input)];
  return placed([
    ...run.filter(({ steps }) => !steps),
    ...day.filter(({ steps }) => steps),
    ...routes,
  ]);
}
