/**
 * The listening section's two pictures from the ledger (docs/HOME_CANVAS_BUILD.md §4.3, §3): the
 * town map, a bubble a town sized by what was heard there, and the phrase cloud, a category's name
 * sized by its share. Pure: the reads hand it their records, the server formats what it returns
 * and the island draws it. Every figure here is a read count or a share of read counts.
 */

import { CIVIC_TIME_ZONE, type CivicCategory } from '@sync/shared';
import type { HeardLedger, Tally } from '@sync/civic/living-consensus/claims';
import { familyOf } from '@sync/civic/living-consensus/category-series';
import { countOf, formatRelative, type Count } from '@sync/civic/living-consensus/civic-format';
import type { HeardTopic } from '@sync/civic/living-consensus/heard';
import { LISTEN_SECTION_COPY, type ListenView } from '@sync/civic/press/ListenSection.copy';
import type { Family } from '@sync/design-tokens/uxy/policy';
import type { Locale } from '@/lib/i18n';

/** How many towns the map draws, the busiest first (the canvas board's map). */
export const MAP_TOWNS = 30;

/** How many of a category's latest topics its panel quotes. */
export const EXAMPLES_PER_CATEGORY = 2;

/** The view the page opens on (board `Listen-D`: from the phrases to the map). */
export const FIRST_VIEW: ListenView = 'phrases';

/** Each view's counterpart: the one the switch and the scroll turn it into. */
export const OTHER_VIEW: Readonly<Record<ListenView, ListenView>> = {
  phrases: 'map',
  map: 'phrases',
};

/** A mark's reach: the square root of its count's share of the largest, so its area follows it. */
export const reachOf = (count: number, most: number): number =>
  most > 0 ? Math.sqrt(Math.min(1, Math.max(0, count) / most)) : 0;

/** Competition rank: one more than the number of strictly larger counts ("1, 2, 2, 4"). */
export const rankOf = (counts: readonly number[], count: number): number =>
  1 + counts.filter((other) => other > count).length;

/* ---- the town map ------------------------------------------------------------------------ */

export interface MapBubble {
  /** The town, as the site names it. */
  readonly key: string;
  readonly count: number;
  /** Its place among every town heard in. */
  readonly rank: number;
  readonly reach: number;
  /** What was heard there most: the phrase the bubble turns into. */
  readonly leading: CivicCategory;
  /** The family its leading category wears, or null: the neutral. */
  readonly family: Family | null;
  /** Its share of what was heard in the map's towns. */
  readonly share: number;
}

export interface LegendEntry {
  readonly key: CivicCategory;
  readonly family: Family;
}

export interface TownMap {
  readonly bubbles: readonly MapBubble[];
  /** Every family the map shows, by the category wearing it, the most heard first. */
  readonly legend: readonly LegendEntry[];
  /** Whether some bubble wears the neutral, so the legend names it too. */
  readonly neutral: boolean;
  /** Every town heard in, drawn or not. */
  readonly towns: number;
}

/**
 * The families the map shows (board `Listen-B`: every bubble in its town's leading category's
 * colour): those of the categories leading a town on it, the most heard overall first. The words
 * carry what colour alone cannot (two families can look alike to a colour-blind reader): each
 * bubble's name says its category, and the legend names every family.
 */
export const mapColours = (
  leaders: readonly CivicCategory[],
  categories: readonly Tally<CivicCategory>[]
): readonly LegendEntry[] =>
  categories.flatMap(({ key }) => {
    const family = familyOf(key);
    return family !== null && leaders.includes(key) ? [{ key, family }] : [];
  });

/** The map: the busiest towns, each sized by its count and coloured by what leads it. */
export const townMapOf = (ledger: HeardLedger, limit: number = MAP_TOWNS): TownMap => {
  const drawn = ledger.towns.slice(0, Math.max(0, limit));
  const most = Math.max(0, ...drawn.map((town) => town.count));
  const heard = drawn.reduce((sum, town) => sum + town.count, 0);
  const counts = ledger.towns.map((town) => town.count);
  const legend = mapColours(
    drawn.map((town) => town.leading.key),
    ledger.categories
  );
  const bubbles = drawn.map(
    (town): MapBubble => ({
      key: town.key,
      count: town.count,
      rank: rankOf(counts, town.count),
      reach: reachOf(town.count, most),
      leading: town.leading.key,
      family: familyOf(town.leading.key),
      share: heard > 0 ? town.count / heard : 0,
    })
  );
  return {
    bubbles,
    legend,
    neutral: bubbles.some((bubble) => bubble.family === null),
    towns: ledger.towns.length,
  };
};

/* ---- the phrase cloud -------------------------------------------------------------------- */

export interface CloudWord {
  readonly key: CivicCategory;
  readonly count: number;
  /** Its share of every topic heard. */
  readonly share: number;
  readonly reach: number;
  /** Its category's family, or null: the neutral. */
  readonly family: Family | null;
}

/** The cloud: every category heard, the most first, each sized by its count. */
export const cloudOf = (ledger: HeardLedger): readonly CloudWord[] => {
  const heard = ledger.categories.filter((category) => category.count > 0);
  const most = Math.max(0, ...heard.map((category) => category.count));
  return heard.map((category) => ({
    key: category.key,
    count: category.count,
    share: ledger.total > 0 ? category.count / ledger.total : 0,
    reach: reachOf(category.count, most),
    family: familyOf(category.key),
  }));
};

/* ---- how the server says it -------------------------------------------------------------- */

/** The fraction digits a share prints with: whole percents. */
const SHARE_DIGITS = 0;

/** The least share a printed percent tells from none: one step of its last digit (1%). */
const SHARE_STEP = 10 ** -(2 + SHARE_DIGITS);

/**
 * A share as Intl writes a whole percent, rounded to the nearest. A share it would round onto 0%
 * or 100% though it is neither prints under the least step or over the last, in the copy's words
 * ("<1%", ">99%"): never a figure that says nothing, or everything, was heard, and never a floor
 * that lifts a small share to a figure it did not reach.
 */
export const shareText = (share: number, locale: Locale): string => {
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: SHARE_DIGITS,
  });
  const printed = percent.format(share);
  const copy = LISTEN_SECTION_COPY[locale];
  if (share > 0 && printed === percent.format(0)) {
    return copy.shareUnder(percent.format(SHARE_STEP));
  }
  if (share < 1 && printed === percent.format(1)) {
    return copy.shareOver(percent.format(1 - SHARE_STEP));
  }
  return printed;
};

const CIVIC_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: CIVIC_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The civic calendar day a moment falls on, as UTC midnight (ms). */
const civicDayOf = (at: number): number => {
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(CIVIC_DAY.formatToParts(at).find((p) => p.type === type)?.value);
  return Date.UTC(part('year'), part('month') - 1, part('day'));
};

/** Whole civic days from a moment to now: 0 today, 1 yesterday; null for no moment. */
export const civicDaysAgo = (iso: string, now: number): number | null => {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  return Math.max(0, Math.round((civicDayOf(now) - civicDayOf(at)) / 86_400_000));
};

/** When a topic was heard, as Intl says a day: "היום", "אתמול", "לפני 5 ימים". */
export const heardWhen = (iso: string, now: number, locale: Locale): string | null => {
  const days = civicDaysAgo(iso, now);
  return days === null ? null : formatRelative(days === 0 ? 0 : -days, 'day', locale, 'auto');
};

/* ---- what the island draws --------------------------------------------------------------- */

export interface ListenTown {
  readonly key: string;
  readonly count: Count;
  readonly rank: Count;
  readonly reach: number;
  /** Where it stands in the map's order, 0 to 1: the morph's stagger. */
  readonly order: number;
  readonly family: Family | null;
  /** The phrase it turns into, and that phrase's name. */
  readonly leading: CivicCategory;
  readonly leadingLabel: string;
  readonly share: string;
}

export interface ListenExample {
  readonly id: string;
  readonly town: string;
  readonly when: string;
  readonly title: string;
}

export interface ListenWord {
  readonly key: CivicCategory;
  readonly label: string;
  readonly count: Count;
  readonly share: string;
  readonly reach: number;
  readonly order: number;
  readonly family: Family | null;
  /** Its latest topics; null where they could not be read (the panel prints without them). */
  readonly examples: readonly ListenExample[] | null;
}

export interface ListenLegend {
  readonly key: CivicCategory;
  readonly label: string;
  readonly family: Family;
}

export interface ListenStageModel {
  readonly first: ListenView;
  /** The views there is something to draw in, the first one first. */
  readonly views: readonly ListenView[];
  readonly towns: readonly ListenTown[];
  /** Every town heard in, and those the map draws. */
  readonly townsHeard: Count;
  readonly townsOnMap: Count;
  readonly legend: readonly ListenLegend[];
  readonly legendRest: boolean;
  readonly words: readonly ListenWord[];
}

export interface ListenStageInput {
  readonly ledger: HeardLedger;
  /** Each category's latest topics as read; a category missing here could not be read. */
  readonly examples: ReadonlyMap<CivicCategory, readonly HeardTopic[]>;
  readonly labelOf: (category: CivicCategory) => string;
  readonly locale: Locale;
  readonly now: number;
}

const orderOf = (index: number, length: number): number => (length > 1 ? index / length : 0);

const examplesOf = (
  topics: readonly HeardTopic[] | undefined,
  now: number,
  locale: Locale
): readonly ListenExample[] | null =>
  topics === undefined
    ? null
    : topics.slice(0, EXAMPLES_PER_CATEGORY).flatMap((topic) => {
        const when = heardWhen(topic.heardAt, now, locale);
        return when === null ? [] : [{ id: topic.id, town: topic.town, when, title: topic.title }];
      });

/** The stage as the island draws it, every figure formatted; null when nothing was heard. */
export const listenStageOf = ({
  ledger,
  examples,
  labelOf,
  locale,
  now,
}: ListenStageInput): ListenStageModel | null => {
  const words = cloudOf(ledger);
  if (ledger.total === 0 || words.length === 0) return null;
  const map = townMapOf(ledger);
  // The map needs a town to draw; without one the phrases are the only view.
  const views: readonly ListenView[] =
    map.bubbles.length > 0 ? [FIRST_VIEW, OTHER_VIEW[FIRST_VIEW]] : ['phrases'];
  return {
    first: views[0] ?? 'phrases',
    views,
    towns: map.bubbles.map((bubble, index) => ({
      key: bubble.key,
      count: countOf(bubble.count, locale),
      rank: countOf(bubble.rank, locale),
      reach: bubble.reach,
      order: orderOf(index, map.bubbles.length),
      family: bubble.family,
      leading: bubble.leading,
      leadingLabel: labelOf(bubble.leading),
      share: shareText(bubble.share, locale),
    })),
    townsHeard: countOf(map.towns, locale),
    townsOnMap: countOf(map.bubbles.length, locale),
    legend: map.legend.map((entry) => ({ ...entry, label: labelOf(entry.key) })),
    legendRest: map.neutral,
    words: words.map((word, index) => ({
      key: word.key,
      label: labelOf(word.key),
      count: countOf(word.count, locale),
      share: shareText(word.share, locale),
      reach: word.reach,
      order: orderOf(index, words.length),
      family: word.family,
      examples: examplesOf(examples.get(word.key), now, locale),
    })),
  };
};
