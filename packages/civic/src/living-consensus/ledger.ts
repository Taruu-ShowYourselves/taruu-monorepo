/**
 * The live ledger (docs/SITE_BENTO_LIVE.md §3-4): one timestamped reading
 * that the readout, the map and the dispatch all print from, so the three
 * never disagree. Composed here from plain reads; every count in it is a
 * count the reads returned, and a town is only ever one the site names.
 */

import type { HeardTopic } from './heard';

/** The readout's figures, each a count from a read. */
export interface LedgerReadout {
  /** Topics heard in the last `LEDGER.weekDays`. */
  readonly heardWeek: number;
  /** Every topic heard. */
  readonly heardAll: number;
  /** Towns heard from in the last `LEDGER.weekDays`. */
  readonly townsWeek: number;
  readonly votesOpen: number;
  readonly votesClosed: number;
  readonly knessetItems: number;
  /** Public groups the fleet watches. */
  readonly sourcesWatched: number;
}

/** One town on the map: what it holds in each state over the map's window. */
export interface LedgerTown {
  readonly town: string;
  readonly heard: number;
  readonly closed: number;
  readonly open: number;
}

export interface Ledger {
  /** When this reading was taken (ISO). */
  readonly at: string;
  readonly readout: LedgerReadout;
  /** Towns with anything to show, most heard first. */
  readonly towns: readonly LedgerTown[];
  /** The newest heard topics, newest first. */
  readonly dispatch: readonly HeardTopic[];
}

export interface LedgerReads {
  readonly at: string;
  readonly counts: Omit<LedgerReadout, 'townsWeek'>;
  /** The town of each topic heard in the readout's window. */
  readonly heardThisWeek: readonly string[];
  /** The town of each topic heard in the map's window. */
  readonly heardOnMap: readonly string[];
  /** The town of each vote closed in the map's window. */
  readonly closedOnMap: readonly string[];
  /** The town of each open vote. */
  readonly openNow: readonly string[];
  readonly dispatch: readonly HeardTopic[];
  /** The scope that is not a town (the Knesset); it never lands on the map. */
  readonly nationalScope: string;
}

const tally = (towns: readonly string[], skip: string): Map<string, number> => {
  const counts = new Map<string, number>();
  for (const town of towns) {
    if (town !== skip) counts.set(town, (counts.get(town) ?? 0) + 1);
  }
  return counts;
};

/** One reading of the ledger from its reads. */
export function composeLedger(reads: LedgerReads): Ledger {
  const heard = tally(reads.heardOnMap, reads.nationalScope);
  const closed = tally(reads.closedOnMap, reads.nationalScope);
  const open = tally(reads.openNow, reads.nationalScope);
  const names = new Set([...heard.keys(), ...closed.keys(), ...open.keys()]);
  const towns = [...names]
    .map((town) => ({
      town,
      heard: heard.get(town) ?? 0,
      closed: closed.get(town) ?? 0,
      open: open.get(town) ?? 0,
    }))
    .sort((a, b) => b.open - a.open || b.heard - a.heard || b.closed - a.closed || a.town.localeCompare(b.town));
  return {
    at: reads.at,
    readout: {
      ...reads.counts,
      townsWeek: new Set(reads.heardThisWeek.filter((town) => town !== reads.nationalScope)).size,
    },
    towns,
    dispatch: reads.dispatch,
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

const READOUT_FIELDS: readonly (keyof LedgerReadout)[] = [
  'heardWeek',
  'heardAll',
  'townsWeek',
  'votesOpen',
  'votesClosed',
  'knessetItems',
  'sourcesWatched',
];

/**
 * Whether a polled body is a ledger reading: a time, every readout count, and
 * towns and dispatch as lists with their counts and names. A body that is
 * not is a failed read, never a partial update.
 */
export function isLedger(value: unknown): value is Ledger {
  if (!isRecord(value) || typeof value.at !== 'string' || Number.isNaN(Date.parse(value.at))) {
    return false;
  }
  const { readout, towns, dispatch } = value;
  return (
    isRecord(readout) &&
    READOUT_FIELDS.every((field) => isCount(readout[field])) &&
    Array.isArray(towns) &&
    towns.every(
      (town) =>
        isRecord(town) &&
        typeof town.town === 'string' &&
        isCount(town.heard) &&
        isCount(town.closed) &&
        isCount(town.open)
    ) &&
    Array.isArray(dispatch) &&
    dispatch.every(
      (topic) =>
        isRecord(topic) &&
        typeof topic.id === 'string' &&
        typeof topic.title === 'string' &&
        typeof topic.town === 'string' &&
        typeof topic.heardAt === 'string'
    )
  );
}

