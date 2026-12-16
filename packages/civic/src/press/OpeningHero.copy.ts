/**
 * The hero's words (docs/HOME_VOTE_DESK.md §2 Hero, §6). The reminder is
 * the paper's own (`OPENING_COPY`: its headline with its stress, its
 * standfirst and its call), under the masthead's tagline; the chambers, the
 * trend, the arrivals and their rate speak the desk's words
 * (`VOTE_DESK_COPY`). Only what neither says is written here: the line over
 * the two chambers, the name over each, and a chamber's spoken name. Pure:
 * no React.
 */
import type { Locale } from '../i18n/config';
import type { ChamberKind } from '../living-consensus/chamber';
import type { Count } from '../living-consensus/civic-format';
import { MASTHEAD_COPY } from './Masthead.copy';
import { OPENING_COPY } from './thesisBeats';
import { VOTE_DESK_COPY, type DeskScope } from './VoteDesk.copy';

export interface OpeningHeroCopy {
  /** Above the headline: the masthead's tagline. */
  readonly kicker: string;
  /** The paper's reminder; `*text*` is its stress. */
  readonly headline: string;
  readonly standfirst: string;
  /** The one action: down to the ballot. */
  readonly cta: string;
  /** Over the two chambers. */
  readonly leadingTitle: string;
  /**
   * Over each chamber, the house it stands for. By scope, not by seating: a
   * council seated per hundred voters is still the councils' chamber.
   */
  readonly scopeHeads: Readonly<Record<DeskScope, string>>;
  /** A chamber read aloud: its name, the ballot, and the split. */
  readonly chamberAria: (chamber: string, title: string, split: string) => string;
  readonly publicChamber: Readonly<Record<ChamberKind, string>>;
  readonly voters: (count: Count) => string;
  readonly trendTitle: (hours: Count) => string;
  readonly trendAria: (first: number, last: number) => string;
  readonly arrivalsTitle: string;
  /** Under a chamber: the answers that landed on its ballot in the last minute. */
  readonly arrivalsSummary: (count: Count) => string;
  readonly demoMark: string;
  /** While the record's ballots are being read. */
  readonly waiting: string;
}

type HeroOwnCopy = Pick<OpeningHeroCopy, 'leadingTitle' | 'scopeHeads' | 'chamberAria'>;

/** The hero in one edition: the house's words, read from their modules, and its own. */
const heroCopyOf = (locale: Locale, own: HeroOwnCopy): OpeningHeroCopy => {
  const opening = OPENING_COPY[locale];
  const desk = VOTE_DESK_COPY[locale];
  return {
    kicker: MASTHEAD_COPY[locale].tagR,
    headline: opening.headline,
    standfirst: opening.standfirst,
    cta: opening.cta,
    publicChamber: desk.publicChamber,
    voters: desk.voters,
    trendTitle: desk.trendTitle,
    trendAria: desk.trendAria,
    arrivalsTitle: desk.arrivalsTitle,
    arrivalsSummary: desk.arrivalsSummary,
    demoMark: desk.demoMark,
    waiting: desk.waiting,
    ...own,
  };
};

export const OPENING_HERO_COPY: Record<Locale, OpeningHeroCopy> = {
  he: heroCopyOf('he', {
    leadingTitle: 'ההצבעות הפתוחות עם הכי הרבה מצביעים',
    scopeHeads: { knesset: 'כנסת ישראל', municipal: 'מועצות מקומיות' },
    chamberAria: (chamber, title, split) => `${chamber}: ${title}. ${split}`,
  }),
  en: heroCopyOf('en', {
    leadingTitle: 'The open votes with the most voters',
    scopeHeads: { knesset: 'The Knesset', municipal: 'Local councils' },
    chamberAria: (chamber, title, split) => `${chamber}: ${title}. ${split}`,
  }),
};
