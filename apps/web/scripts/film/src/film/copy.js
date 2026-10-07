// @ts-check
/**
 * Every word the film prints. The brand lines and the mechanism's steps are
 * the site's own copy modules (packages/civic/src/press), read, never
 * restated; the captions are built from words capture.mjs read off the page
 * on screen. The only words of the film's own are the search caption and the
 * counter's noun, both plain descriptions of the action on screen.
 */
import { MASTHEAD_COPY } from '../../../../../../packages/civic/src/press/Masthead.copy.ts';
import { BENTO_COPY } from '../../../../../../packages/civic/src/press/Bento.copy.ts';
import { BALLOT, DESK, ROSTER } from './captures';

const LOCALE = 'he';
const masthead = MASTHEAD_COPY[LOCALE];
const bento = BENTO_COPY[LOCALE];

/** A step of the mechanism, as the home prints it. */
const step = (/** @type {number} */ n) => {
  const s = bento.steps[n];
  if (!s) throw new Error(`BENTO_COPY.he.steps[${n}] is missing; the film reads the mechanism from it`);
  return s.label;
};

/**
 * A line with one stressed word, checked against the line: a stress that is
 * not in the copy any more fails the render rather than printing unstressed.
 * @param {string} line
 * @param {string} stress
 */
const stressed = (line, stress) => {
  const words = line.split(/\s+/).filter(Boolean);
  if (!words.includes(stress)) throw new Error(`"${stress}" is not a word of "${line}"`);
  return words.map((text) => ({ text, stress: text === stress }));
};

/** "a, b or c", the way Hebrew lists a ballot's options. */
const either = (/** @type {string[]} */ items) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} או ${items[items.length - 1]}`;

const lastWord = (/** @type {string} */ line) => line.trim().split(/\s+/).pop() ?? '';

export const COPY = {
  wordmark: masthead.wordmark,
  /** The masthead's tagline under the opening wordmark. */
  kicker: masthead.tagR,
  /** The bento's display line under the closing wordmark. */
  tagline: bento.display,
  /** Step one floats beside the topic it describes, its last word marked. */
  note: { line: step(0), stress: lastWord(step(0)) },
  cards: {
    vote: stressed(step(1), lastWord(step(1))),
    mandate: stressed(step(3), lastWord(step(3))),
  },
  captions: {
    search: 'מוצאים את הרשות שלכם',
    desk: `${DESK.words.town} · ${DESK.words.table}`,
    ballot: either(BALLOT.words.options),
    roster: ROSTER.words.heading,
  },
  /** The ballot counter's noun; its figure is the count of options captured. */
  options: 'אפשרויות',
};
