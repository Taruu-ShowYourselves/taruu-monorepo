/**
 * A ballot's editorial briefing (docs/HOME_CANVAS_BUILD.md §4.2): the records
 * the desk's in-brief, history, impact and proposers chapters print. One
 * shape for every source: the desk's demo writes it for its invented
 * ballots (`demo-desk-briefing.ts`), and a record read will return it for
 * ballots on the record. Every part is optional: a part with no record is
 * `null` (or empty), and its chapter is not built.
 *
 * A source writes a `BallotBriefingRecord`; what the desk prints is a
 * `BallotBriefing`, the record read through `parseBallotBriefing` at its
 * boundary. The two differ only in their links: a printed link is an
 * absolute https URL (`SourceHref`), and any other a record writes is
 * dropped there, so no chapter can hold, and no page can print, a
 * `javascript:`, `data:` or plain-http address.
 *
 * Words are written in the briefing's language as they print; figures are
 * numbers, formatted where they print.
 */

/** A link the briefing's facts are drawn from, as a record writes it: its address not yet checked. */
export interface BriefingSource {
  readonly label: string;
  readonly href: string;
}

declare const checkedHref: unique symbol;

/** An address checked to be an absolute https URL (`sourceHrefOf`): the only kind a briefing prints. */
export type SourceHref = string & { readonly [checkedHref]: true };

/** A link a briefing prints: its address checked. */
export interface SourceLink extends BriefingSource {
  readonly href: SourceHref;
}

/** The one scheme a briefing links out on. */
const PRINTED_PROTOCOL = 'https:';

const urlOf = (href: string): URL | null => {
  try {
    return new URL(href);
  } catch {
    return null;
  }
};

/**
 * The address as a briefing may print it, or null. Only an absolute https URL
 * to a host, with no credentials in it, passes, and it passes as the URL
 * parser writes it back: a relative, protocol-relative or broken address, and
 * every other scheme (`javascript:`, `data:`, `http:`), never does.
 */
export const sourceHrefOf = (href: string): SourceHref | null => {
  const url = urlOf(href);
  const printable =
    url?.protocol === PRINTED_PROTOCOL &&
    url.hostname !== '' &&
    url.username === '' &&
    url.password === '';
  return printable ? (url.href as SourceHref) : null;
};

/** The links a briefing prints from those a record writes: each one checked, any other dropped. */
export const sourceLinksOf = (sources: readonly BriefingSource[]): readonly SourceLink[] =>
  sources.flatMap((source) => {
    const href = sourceHrefOf(source.href);
    return href ? [{ label: source.label, href }] : [];
  });

/** How a figure prints: a sum in shekels, or a count. */
export type BriefingUnit = 'nis' | 'count';

/** One bar of a chart: its label, its value, and whether it is the proposal's own. */
export interface BriefingBar {
  readonly label: string;
  readonly value: number;
  readonly proposed?: boolean;
}

/** A chart of bars on one scale from zero. */
export interface BriefingChart {
  readonly title: string;
  readonly unit: BriefingUnit;
  readonly bars: readonly BriefingBar[];
}

/** A row of the briefing: a figure or a name, and what it means. */
export interface BriefingRow {
  readonly figure: string;
  readonly note: string;
}

/** A change measured between two readings, earlier first. */
export interface BriefingShift {
  readonly title: string;
  readonly text: string;
  readonly from: { readonly label: string; readonly value: number };
  readonly to: { readonly label: string; readonly value: number };
  /** What the two readings count, and where they come from. */
  readonly note: string;
}

/** What is proposed, the two sides, and what is not known yet; its links checked unless it says otherwise. */
export interface BriefRecord<Source extends BriefingSource = SourceLink> {
  /** The line the briefing opens on; the ballot's own brief prints where there is none. */
  readonly opening: string | null;
  /** Today beside the proposal, where measured. */
  readonly compare: BriefingChart | null;
  /** What changes, said once and then row by row. */
  readonly changes: { readonly say: string; readonly rows: readonly BriefingRow[] } | null;
  /** Why it comes up now. */
  readonly why: BriefingShift | null;
  /** One argument for each side, written equal in length and tone. */
  readonly sides: { readonly for: string; readonly against: string } | null;
  readonly unknown: string | null;
  readonly sources: readonly Source[];
}

/** One earlier attempt at the same question. */
export interface HistoryStep {
  readonly year: string;
  readonly government: string;
  readonly who: string;
  readonly change: string;
}

/** Who tried before, in order, with what the record measured over the years; its links checked unless it says otherwise. */
export interface HistoryRecord<Source extends BriefingSource = SourceLink> {
  /** The chapter's one sentence. */
  readonly lead: string;
  /** The line under it. */
  readonly sub: string;
  /** How the briefing's player says it in one line. */
  readonly say: string;
  readonly steps: readonly HistoryStep[];
  readonly charts: readonly BriefingChart[];
  readonly sources: readonly Source[];
}

/** A group the proposal touches: its name, and where measured, its figure and what it counts. */
export interface ImpactGroup {
  readonly who: string;
  readonly figure: string | null;
  readonly note: string | null;
}

export interface ImpactRecord {
  /** The chapter's one sentence, where the record says more than how many groups it touches. */
  readonly lead: string | null;
  readonly groups: readonly ImpactGroup[];
}

/** A member who proposed or joined the proposal, linked to their profile where it has one. */
export interface ProposerRecord {
  readonly name: string;
  readonly role: 'initiator' | 'joined';
  readonly faction: string | null;
  /** The profile's slug under `/government/`. */
  readonly slug: string | null;
}

/** A ballot's briefing as the desk prints it: every link checked (`parseBallotBriefing`). */
export interface BallotBriefing<Source extends BriefingSource = SourceLink> {
  readonly brief: BriefRecord<Source> | null;
  readonly history: HistoryRecord<Source> | null;
  readonly impact: ImpactRecord | null;
  readonly proposers: readonly ProposerRecord[];
}

/** A ballot's briefing as a source writes it: its links not yet checked. */
export type BallotBriefingRecord = BallotBriefing<BriefingSource>;

/**
 * The briefing a record writes, as the desk may print it: the boundary every
 * source's briefing passes before a chapter is built from it. Its links are
 * checked (`sourceLinksOf`); everything else passes as written.
 */
export const parseBallotBriefing = (record: BallotBriefingRecord): BallotBriefing => ({
  ...record,
  brief: record.brief && { ...record.brief, sources: sourceLinksOf(record.brief.sources) },
  history: record.history && { ...record.history, sources: sourceLinksOf(record.history.sources) },
});

/** The share a reading changed by, in whole percents: -22 for a fifth and more down. */
export const shiftPercentOf = (shift: BriefingShift): number =>
  shift.from.value === 0
    ? 0
    : Math.round(((shift.to.value - shift.from.value) / shift.from.value) * 100);
