/**
 * Feed search - finding the topic you came for.
 *
 * The stream is ordered for the reader (see `./order`), but ordering only
 * answers "what should I see first". A reader who arrives with a subject in
 * mind - their own town, or the one issue they care about - needs to *ask*.
 * This module is that question, kept pure so the rules are provable:
 *
 *   1. SCOPE - one desk at a time: a municipality name, the Knesset scope, or
 *              the whole country.
 *   2. TEXT  - every token must appear somewhere the card prints it.
 *
 * Hebrew is the primary language here, so matching is substring-based rather
 * than word-boundary based: "תחבורה" must find "והתחבורה", which a boundary
 * match would miss for every one of the ו/ה/ב/ל/כ/מ/ש prefixes.
 */

/** Niqqud and cantillation - typed by nobody, printed by some sources. */
const HEBREW_MARKS = /[֑-ׇ]/g;
/** Geresh/gershayim and their ASCII stand-ins: ״ ׳ " ' are noise in a query. */
const QUOTE_MARKS = /["'׳״‘’“”]/g;
const PUNCTUATION = /[\p{P}\p{S}]/gu;

/**
 * Fold a string to its searchable form: no niqqud, no quotes, no punctuation,
 * lower case, single spaces. Applied to both sides of every comparison.
 */
export function normalizeText(value: string): string {
  return value
    .replace(HEBREW_MARKS, '')
    .replace(QUOTE_MARKS, '')
    .replace(PUNCTUATION, ' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** The query as tokens - "" and whitespace yield none, which matches all. */
export function queryTokens(query: string): string[] {
  const normalized = normalizeText(query);
  return normalized ? normalized.split(' ') : [];
}

/** Every token present in the haystack. No tokens - everything matches. */
export function matchesTokens(haystack: string, tokens: readonly string[]): boolean {
  if (tokens.length === 0) return true;
  const folded = normalizeText(haystack);
  return tokens.every((token) => folded.includes(token));
}

/** What the reader is asking of the stream. */
export interface FeedFilter {
  /** Free text, as typed. */
  readonly query: string;
  /** Municipality name, KNESSET_SCOPE, or null for the whole country. */
  readonly scope: string | null;
}

/** The unasked question: the full edition, in reading order. */
export const NO_FILTER: FeedFilter = { query: '', scope: null };

/** Whether the filter narrows anything - drives the "clear" affordance. */
export function isFiltering(filter: FeedFilter): boolean {
  return filter.scope !== null || queryTokens(filter.query).length > 0;
}

/** Minimum an entry must carry to be filtered. */
export interface FilterableEntry {
  /** Municipality name, or the national scope for Knesset items. */
  readonly scope: string;
}

/**
 * Narrow the stream to what the reader asked for, preserving order.
 *
 * `textOf` keeps this module ignorant of card shape: the caller decides what
 * a card prints, this decides what counts as a match.
 */
export function filterFeed<T extends FilterableEntry>(
  items: readonly T[],
  filter: FeedFilter,
  textOf: (item: T) => string
): T[] {
  const tokens = queryTokens(filter.query);
  if (tokens.length === 0 && filter.scope === null) return [...items];

  return items.filter((item) => {
    if (filter.scope !== null && item.scope !== filter.scope) return false;
    return matchesTokens(textOf(item), tokens);
  });
}

/** One desk the reader can switch to, with how much is open on it. */
export interface ScopeFacet {
  readonly scope: string;
  readonly count: number;
  readonly isNational: boolean;
}

/**
 * The desks actually represented in this edition, busiest first, national
 * always leading - the country's table is everyone's, and a reader scanning
 * for their own town finds it faster in a list that is otherwise stable.
 */
export function scopeFacets<T extends FilterableEntry & { readonly isNational: boolean }>(
  items: readonly T[]
): ScopeFacet[] {
  const counts = new Map<string, ScopeFacet>();

  for (const item of items) {
    const seen = counts.get(item.scope);
    counts.set(item.scope, {
      scope: item.scope,
      isNational: item.isNational,
      count: (seen?.count ?? 0) + 1,
    });
  }

  return [...counts.values()].sort((a, b) => {
    if (a.isNational !== b.isNational) return a.isNational ? -1 : 1;
    if (a.count !== b.count) return b.count - a.count;
    return a.scope.localeCompare(b.scope, 'he');
  });
}
