/**
 * The briefing's chapters (docs/HOME_CANVAS_BUILD.md §4.2): what the
 * briefing under the desk prints about one ballot, as typed, sourced records.
 *
 * A chapter is built from data that exists, or it is not built: a chapter
 * with no record does not print, and a ballot with no chapter carries no
 * cue and no briefing. One builder per kind, each returning null without its data:
 *
 * - the results, right now and the map, from the desk's own reads (the
 *   ballot's tally - the record's read and its live stream, or the demo's
 *   clock - and the desk's list of open ballots);
 * - in brief, history, impact and proposers, from the ballot's editorial
 *   briefing (`BallotBriefing`, @sync/civic/living-consensus/ballot-briefing),
 *   only as read through its boundary (`parseBallotBriefing`): its links are
 *   checked https addresses, and a record's unchecked briefing does not type
 *   as a chapter's input. Only the demo writes one today
 *   (`DEMO_DESK_BRIEFINGS`), for its invented ballots, and its chapters carry
 *   the demo's stamp; a ballot on the record has none until a record read
 *   returns one, and then they print by themselves.
 *
 * Pure: no React, no DOM, no clock but the instants passed in.
 */
import type {
  BallotBriefing,
  BriefRecord,
  HistoryRecord,
  ImpactRecord,
  ProposerRecord,
} from '@sync/civic/living-consensus/ballot-briefing';
import type { DeskArrival, DeskPlace } from '@sync/civic/living-consensus/demo-desk';
import type { BreakdownTable } from '@sync/civic/living-consensus/breakdown';
import { apportion, type Chamber } from '@sync/civic/living-consensus/chamber';
import type { Tally } from '@sync/civic/living-consensus/tally';
import type { DeskBallot } from '@/lib/vote-desk';

/** Every chapter a briefing may carry, in the order its tabs and its full report print them. */
export const CHAPTER_ORDER = [
  'brief',
  'history',
  'impact',
  'proposers',
  'gap',
  'live',
  'map',
] as const;

export type ChapterKind = (typeof CHAPTER_ORDER)[number];

/** The kinds the desk's own reads source: the tally and the open ballots. */
export type MeasuredKind = Extract<ChapterKind, 'gap' | 'live' | 'map'>;

/** The kinds a ballot's editorial briefing sources. */
export type EditorialKind = Exclude<ChapterKind, MeasuredKind>;

/** Where a chapter's figures come from: the record (the site's own reads) or the demo's clock. */
export type ChapterOrigin = 'record' | 'demo';

export interface ChapterSource {
  readonly origin: ChapterOrigin;
  /**
   * The instant its figures were read, where the source states one (the
   * page's read of the record). `null` where no instant is known: a live
   * stream carries no timestamp, and the demo's figures are invented.
   */
  readonly asOf: number | null;
}

/** The results: the answers seated in the chamber that decides, beside how that chamber voted. */
export interface GapParts {
  readonly chamber: Chamber;
  /** The voters' answers apportioned into the chamber's seats, per option in authoring order. */
  readonly publicSeats: readonly number[];
  /** How the chamber itself voted, per option in authoring order, where the source carries it. */
  readonly houseSeats: readonly number[] | null;
}

/** Right now: the answers coming in to this ballot, and the support over the last hours. */
export interface LiveParts {
  /** Support shares 0-1, oldest first; null where the source keeps no trend. */
  readonly trend: readonly number[] | null;
  /** This ballot's own arrivals, newest first. */
  readonly arrivals: readonly DeskArrival[];
}

/** Where the answers come from, town by town, sized by voters (a national ballot). */
export interface TurnoutView {
  readonly view: 'turnout';
  /** The towns with a point on the map, with their counts per option. */
  readonly places: readonly DeskPlace[];
}

/** Who may vote: the ballot's town, beside every other town with a ballot open on the desk. */
export interface ReachView {
  readonly view: 'reach';
  readonly town: string;
  /** The other towns with an open ballot in the same scope, each once, the ballot's own left out. */
  readonly open: readonly string[];
}

export interface MapParts {
  readonly where: TurnoutView | ReachView;
  /** Who votes what, by population, where the source holds the cuts. */
  readonly cuts: readonly BreakdownTable[];
}

interface ChapterOf<K extends ChapterKind, P> {
  readonly kind: K;
  readonly parts: P;
  readonly source: ChapterSource;
}

export type BriefChapter = ChapterOf<'brief', BriefRecord>;
export type HistoryChapter = ChapterOf<'history', HistoryRecord>;
export type ImpactChapter = ChapterOf<'impact', ImpactRecord>;
export type ProposersChapter = ChapterOf<'proposers', readonly ProposerRecord[]>;
export type GapChapter = ChapterOf<'gap', GapParts>;
export type LiveChapter = ChapterOf<'live', LiveParts>;
export type MapChapter = ChapterOf<'map', MapParts>;
export type BallotChapter =
  | BriefChapter
  | HistoryChapter
  | ImpactChapter
  | ProposersChapter
  | GapChapter
  | LiveChapter
  | MapChapter;

/** A chapter of one kind, by its kind. */
export type ChapterOfKind<K extends ChapterKind> = Extract<BallotChapter, { readonly kind: K }>;

/** What the desk holds about the ballot in the middle: every input a chapter may be built from. */
export interface ChapterInput {
  readonly ballot: DeskBallot;
  /** The ballot's tally as the desk prints it (the record's counts merged with the stream's). */
  readonly tally: Tally;
  readonly source: ChapterSource;
  readonly trend: readonly number[] | null;
  /** The source's arrivals, any ballot's; the chapter keeps this ballot's. */
  readonly arrivals: readonly DeskArrival[];
  readonly places: readonly DeskPlace[];
  readonly cuts: readonly BreakdownTable[] | null;
  /** The ballots open in the ballot's scope, for the other towns a vote is open in. */
  readonly scopeBallots: readonly DeskBallot[];
  /** Whether a town has a point on the map. */
  readonly mapped: (town: string) => boolean;
  /**
   * The ballot's editorial briefing, where a source writes one, read through
   * its boundary (`parseBallotBriefing`, so every link is checked); null for
   * every ballot on the record today.
   */
  readonly editorial: BallotBriefing | null;
}

/** The brief exists where the briefing says what is proposed or what each side says. */
export const briefChapterOf = (input: ChapterInput): BriefChapter | null => {
  const brief = input.editorial?.brief;
  if (!brief || (brief.opening === null && brief.sides === null && brief.changes === null)) {
    return null;
  }
  return { kind: 'brief', parts: brief, source: input.source };
};

/** Who tried before exists where the briefing records at least one earlier attempt. */
export const historyChapterOf = (input: ChapterInput): HistoryChapter | null => {
  const history = input.editorial?.history;
  return history && history.steps.length > 0
    ? { kind: 'history', parts: history, source: input.source }
    : null;
};

/** Who it affects exists where the briefing names at least one group. */
export const impactChapterOf = (input: ChapterInput): ImpactChapter | null => {
  const impact = input.editorial?.impact;
  return impact && impact.groups.length > 0
    ? { kind: 'impact', parts: impact, source: input.source }
    : null;
};

/** Who proposes exists where the briefing names its members: placeholders are never printed. */
export const proposersChapterOf = (input: ChapterInput): ProposersChapter | null => {
  const proposers = input.editorial?.proposers ?? [];
  return proposers.length > 0
    ? { kind: 'proposers', parts: proposers, source: input.source }
    : null;
};

/**
 * The results exist once anyone has answered: the voters' answers seated in
 * the chamber, and the chamber's own vote where the source carries one.
 */
export const gapChapterOf = (input: ChapterInput): GapChapter | null => {
  const { ballot, tally, source } = input;
  if (tally.total <= 0) return null;
  return {
    kind: 'gap',
    parts: {
      chamber: ballot.chamber,
      publicSeats: apportion(tally, ballot.chamber),
      houseSeats: ballot.chamberVote,
    },
    source,
  };
};

/**
 * Right now exists where the source keeps what comes in: a trend of at least
 * two readings, or this ballot's own arrivals. A count alone is the
 * briefing's header, not a chapter.
 */
export const liveChapterOf = (input: ChapterInput): LiveChapter | null => {
  const trend = input.trend && input.trend.length > 1 ? input.trend : null;
  const arrivals = input.arrivals.filter((arrival) => arrival.voteId === input.ballot.id);
  if (trend === null && arrivals.length === 0) return null;
  return { kind: 'live', parts: { trend, arrivals }, source: input.source };
};

/**
 * The map exists where the ballot has a place on it: a national ballot's
 * towns with their answers, or a municipal ballot's own town among the other
 * towns open on the desk. A Knesset ballot with no record by town, or a town
 * the map cannot place, has no map.
 */
export const mapChapterOf = (input: ChapterInput): MapChapter | null => {
  const { ballot, mapped, source } = input;
  const cuts = input.cuts ?? [];
  const places = input.places.filter((place) => mapped(place.town));
  if (ballot.scope === 'knesset') {
    return places.length > 0
      ? { kind: 'map', parts: { where: { view: 'turnout', places }, cuts }, source }
      : null;
  }
  if (!mapped(ballot.place)) return null;
  const open = [
    ...new Set(
      input.scopeBallots
        .filter((item) => item.scope === ballot.scope)
        .map((item) => item.place)
        .filter((town) => town !== ballot.place && mapped(town))
    ),
  ];
  return {
    kind: 'map',
    parts: { where: { view: 'reach', town: ballot.place, open }, cuts },
    source,
  };
};

/** One builder per kind: the tab order and the builders cannot drift apart (a missing kind fails the type check). */
const BUILDERS: { readonly [K in ChapterKind]: (input: ChapterInput) => ChapterOfKind<K> | null } =
  {
    brief: briefChapterOf,
    history: historyChapterOf,
    impact: impactChapterOf,
    proposers: proposersChapterOf,
    gap: gapChapterOf,
    live: liveChapterOf,
    map: mapChapterOf,
  };

/** The chapters a ballot has, in `CHAPTER_ORDER`; empty when it has none, and then neither the cue nor the briefing prints. */
export const ballotChapters = (input: ChapterInput): readonly BallotChapter[] =>
  CHAPTER_ORDER.flatMap((kind): BallotChapter[] => {
    const chapter = BUILDERS[kind](input);
    return chapter ? [chapter] : [];
  });

const ofKind =
  <K extends ChapterKind>(kind: K) =>
  (chapter: BallotChapter): chapter is ChapterOfKind<K> =>
    chapter.kind === kind;

/** The chapter of a kind among those a ballot has, if it has it. */
export const chapterOf = <K extends ChapterKind>(
  chapters: readonly BallotChapter[],
  kind: K
): ChapterOfKind<K> | null => chapters.find(ofKind(kind)) ?? null;

/** What the briefing shows: one chapter, or every chapter in sequence (the full report). */
export type BriefingView = ChapterKind | 'all';

/**
 * The view the briefing can show of the chapters it has: the one asked for
 * while the ballot has it, otherwise the first chapter; the full report only
 * where there is more than one chapter to put in sequence.
 */
export const viewOf = (
  asked: BriefingView | null,
  chapters: readonly BallotChapter[]
): BriefingView | null => {
  const first = chapters[0];
  if (!first) return null;
  if (asked === 'all') return chapters.length > 1 ? 'all' : first.kind;
  return chapters.some((chapter) => chapter.kind === asked) ? (asked ?? first.kind) : first.kind;
};

/** The chapter after `kind`, round to the first: where the folder's own "next" leads. */
export const chapterAfter = (
  kind: ChapterKind,
  chapters: readonly BallotChapter[]
): ChapterKind | null => {
  if (chapters.length < 2) return null;
  const at = chapters.findIndex((chapter) => chapter.kind === kind);
  return chapters[(at + 1) % chapters.length]?.kind ?? null;
};

/* ---- the results' reading --------------------------------------------------- */

export type Lean = 'for' | 'against' | 'split';

/**
 * Two shares of support closer than this, in whole points, read as "almost
 * agree" (the canvas board's own rule for the results chapter's line).
 */
export const CLOSE_POINTS = 5;

export type GapVerdict =
  | { readonly kind: 'opposed'; readonly forSide: 'public' | 'house' }
  | { readonly kind: 'close' }
  | { readonly kind: 'publicMore' }
  | { readonly kind: 'houseMore' };

export type GapReading =
  /** Before the visitor answers: the split stays veiled. */
  | { readonly kind: 'veiled' }
  /** The voters' split, with no vote of the chamber on the record. */
  | {
      readonly kind: 'public';
      readonly lean: Lean;
      readonly forPercent: number;
      readonly againstPercent: number;
    }
  /** The voters beside the chamber: the share for in each, and the points between them. */
  | {
      readonly kind: 'gap';
      readonly forPercent: number;
      readonly houseForPercent: number;
      readonly points: number;
      readonly verdict: GapVerdict;
    };

const leanOf = (forCount: number, againstCount: number): Lean =>
  forCount > againstCount ? 'for' : againstCount > forCount ? 'against' : 'split';

const percentAt = (tally: Tally, position: number): number =>
  tally.segments.find((segment) => segment.position === position)?.percent ?? 0;

/**
 * What the results chapter says: nothing before the visitor answers; then
 * the voters' lean, and where the chamber's vote is known, how far apart the
 * two stand. For and against are the first two options in authoring order
 * (`tones.ts`); the chamber's share counts the members who voted.
 */
export function gapReadingOf(
  tally: Tally,
  houseSeats: readonly number[] | null,
  revealed: boolean
): GapReading {
  if (!revealed) return { kind: 'veiled' };
  const forPercent = percentAt(tally, 0);
  const againstPercent = percentAt(tally, 1);
  const houseVoted = houseSeats ? houseSeats.reduce((sum, seats) => sum + seats, 0) : 0;
  if (!houseSeats || houseVoted <= 0) {
    return { kind: 'public', lean: leanOf(forPercent, againstPercent), forPercent, againstPercent };
  }
  const houseFor = houseSeats[0] ?? 0;
  const houseForPercent = Math.round((houseFor / houseVoted) * 100);
  const points = forPercent - houseForPercent;
  const publicLean = leanOf(forPercent, againstPercent);
  const houseLean = leanOf(houseFor, houseSeats[1] ?? 0);
  const opposed = publicLean !== 'split' && houseLean !== 'split' && publicLean !== houseLean;
  const verdict: GapVerdict = opposed
    ? { kind: 'opposed', forSide: publicLean === 'for' ? 'public' : 'house' }
    : Math.abs(points) < CLOSE_POINTS
      ? { kind: 'close' }
      : points > 0
        ? { kind: 'publicMore' }
        : { kind: 'houseMore' };
  return { kind: 'gap', forPercent, houseForPercent, points: Math.abs(points), verdict };
}

/** The town the most answers come from, on a turnout map; null on an empty one. */
export const busiestTownOf = (places: readonly DeskPlace[]): string | null =>
  places.reduce<{ readonly town: string; readonly total: number } | null>((held, place) => {
    const total = place.counts.reduce((sum, count) => sum + count, 0);
    return held === null || total > held.total ? { town: place.town, total } : held;
  }, null)?.town ?? null;
