import { KNESSET_SCOPE } from '@sync/shared';
import type { RecordScope } from '@sync/shared/contracts';
import { countOf, formatCivicDay } from '@sync/civic/living-consensus/civic-format';
import type { DeskTabsCopy } from '@sync/civic/press/DeskTabs.copy';
import type { RecordCopy } from '@sync/civic/press/Record.copy';
import type { PlanRow } from '@/components/press/bento/PlanList';
import { navHref, type Locale } from '@/lib/i18n';
import type { RecordEntry } from '@/server/read/latest-closures';
import type { DeskTab } from '@/components/press/sections/deskTabsModel';

/** Which record a desk edition reads. */
export const RECORD_SCOPE_OF: Readonly<Record<DeskTab, RecordScope>> = {
  local: 'municipal',
  national: 'national',
};

/** Where the media tile's hotspots sit, in reading order. */
export const HOTSPOT_CORNERS = ['top-start', 'top-end', 'bottom-end'] as const;

/** What one edition of the desk stands on; null where its read failed. */
export interface ScopeTally {
  readonly open: number | null;
  readonly latest: readonly RecordEntry[] | null;
  readonly closed: number | null;
}

/** The open votes of each edition: the Knesset's are national, every other authority's local. */
export function openByScope(votes: readonly { readonly town: string }[]): Record<DeskTab, number> {
  const national = votes.filter((vote) => vote.town === KNESSET_SCOPE).length;
  return { local: votes.length - national, national };
}

/**
 * The councils' closed count: every town's closed votes, summed from the one
 * reading of the closed towns (which leaves the Knesset out), never derived
 * by subtracting two totals cached apart.
 */
export function closedOfTowns(towns: ReadonlyMap<string, number>): number {
  return [...towns.values()].reduce((sum, count) => sum + count, 0);
}

/**
 * The head's headline, as the record stands (docs/HOME_SHEETS.md §3.1): so
 * many open now, or nothing open and how the latest closed, its state
 * stressed (printed in one ink, docs/HOME_SPOTLIGHT.md §4). Null when the
 * open ledger could not be read: the head says so rather than claim that
 * nothing is open.
 */
export function scopeHeadline(
  tally: ScopeTally,
  t: DeskTabsCopy,
  r: RecordCopy,
  locale: Locale
): string | null {
  if (tally.open === null) return null;
  if (tally.open > 0) return t.openHeadline(countOf(tally.open, locale));
  const latest = tally.latest?.[0];
  return latest ? `${t.noneOpen} ${t.latestState(r.states[latest.state])}` : t.noneOpen;
}

/**
 * The latest closures as plan rows: each vote's title and its state, opening
 * its record; the first expanded with its town, the day it closed and its
 * ballots (none printed for a vote nobody answered).
 */
export function recordRows(
  entries: readonly RecordEntry[],
  r: RecordCopy,
  locale: Locale
): PlanRow[] {
  return entries.map((entry) => {
    const day = entry.closedAt ? formatCivicDay(entry.closedAt, locale) : null;
    return {
      key: entry.id,
      href: navHref(locale, `votes/${entry.id}`),
      label: entry.title,
      side: r.states[entry.state],
      detail: [
        entry.town,
        day === null ? null : r.closedOn(day),
        entry.state === 'unanswered' ? null : r.ballots(countOf(entry.participants, locale)),
      ]
        .filter((part): part is string => part !== null)
        .join(' · '),
    };
  });
}

/** The towns of the newest entries, each once, the Knesset not being a town. */
export function newestTowns(towns: readonly string[], count: number): string[] {
  return [...new Set(towns.filter((town) => town !== KNESSET_SCOPE))].slice(0, count);
}
