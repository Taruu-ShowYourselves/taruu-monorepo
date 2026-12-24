/**
 * The hero's strip of what is heard (docs/HOME_CANVAS_BUILD.md §4.1; the canvas hero's foot,
 * "על מה מדברים ברשויות"): every topic heard, the categories that wear a family as one bar of
 * shares, and their latest topics taking the quote in turn. Pure: the reads are the listening
 * ledger (`heardLedger`) and each category's latest topics (`latestHeard`); nothing is invented,
 * and a category with nothing to quote still holds its share of the bar.
 */
import type { CivicCategory } from '@sync/shared';
import type { Family } from '@sync/design-tokens/uxy/policy';
import { familyOf } from '@sync/civic/living-consensus/category-series';
import type { HeardLedger } from '@sync/civic/living-consensus/claims';
import type { HeardTopic } from '@sync/civic/living-consensus/heard';

/** A topic as the strip quotes it: its town and its words. */
export interface StripTopic {
  readonly town: string;
  readonly title: string;
}

/** A category on the strip: its family, its name, its count and share, and what it quotes. */
export interface StripTheme {
  readonly key: CivicCategory;
  readonly family: Family;
  readonly label: string;
  readonly count: number;
  /** Of every topic heard, as a whole percent. */
  readonly percent: number;
  readonly topics: readonly StripTopic[];
}

export interface HeardStrip {
  /** Every topic heard, a category with no family or no name included. */
  readonly total: number;
  /** The categories that wear a family, the most heard first. */
  readonly themes: readonly StripTheme[];
}

interface StripReads {
  readonly ledger: HeardLedger;
  /** Each category's latest topics; a category whose read failed is missing. */
  readonly examples: ReadonlyMap<CivicCategory, readonly HeardTopic[]>;
  readonly labelOf: (category: CivicCategory) => string;
  /** How many of a category's latest topics the strip quotes. */
  readonly perTheme: number;
}

/**
 * The strip, or null when there is nothing to quote: no topic heard, or no category with a
 * family has a topic to show. The bar keeps the ledger's order (the most heard first).
 */
export const heardStripOf = ({
  ledger,
  examples,
  labelOf,
  perTheme,
}: StripReads): HeardStrip | null => {
  if (ledger.total <= 0) return null;
  const themes = ledger.categories.flatMap(({ key, count }): StripTheme[] => {
    const family = familyOf(key);
    if (family === null || count <= 0) return [];
    const topics = (examples.get(key) ?? [])
      .slice(0, perTheme)
      .map(({ town, title }) => ({ town, title }));
    return [
      {
        key,
        family,
        label: labelOf(key),
        count,
        percent: Math.round((count / ledger.total) * 100),
        topics,
      },
    ];
  });
  return themes.some((theme) => theme.topics.length > 0) ? { total: ledger.total, themes } : null;
};

/** The strip's place in its turning: which theme holds the quote, and which of its topics. */
export interface StripStep {
  readonly theme: StripTheme;
  readonly topic: StripTopic;
}

/**
 * The quote at `step`: the themes with topics take it in turn, and each full round moves every
 * theme on to its next topic (the canvas hero's rule). `step` counts from 0 and may run on.
 */
export const stripStepOf = (strip: HeardStrip, step: number): StripStep | null => {
  const quoted = strip.themes.filter((theme) => theme.topics.length > 0);
  if (quoted.length === 0) return null;
  const turn = Math.max(0, Math.floor(step));
  const theme = quoted[turn % quoted.length];
  const topic = theme?.topics[Math.floor(turn / quoted.length) % theme.topics.length];
  return theme && topic ? { theme, topic } : null;
};
