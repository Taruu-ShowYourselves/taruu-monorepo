/**
 * Feed search - a reader arriving with a city or an issue in mind must find
 * it, so the matching rules get executable proof rather than a demo.
 */

import { describe, it, expect } from 'vitest';
import { KNESSET_SCOPE } from '@sync/shared';
import {
  filterFeed,
  isFiltering,
  matchesTokens,
  normalizeText,
  NO_FILTER,
  queryTokens,
  scopeFacets,
  type FeedFilter,
} from '@/lib/feed/search';

interface Row {
  readonly id: string;
  readonly scope: string;
  readonly isNational: boolean;
  readonly text: string;
}

const rows: Row[] = [
  { id: 'bus', scope: 'חיפה', isNational: false, text: 'קו אוטובוס לילי לרמות' },
  { id: 'park', scope: 'חיפה', isNational: false, text: 'גן ציבורי בשכונה' },
  { id: 'rail', scope: 'אשדוד', isNational: false, text: 'תחבורה ציבורית בשבת' },
  { id: 'law', scope: KNESSET_SCOPE, isNational: true, text: 'הצעת חוק התחבורה' },
];

const textOf = (row: Row) => row.text;
const ids = (result: Row[]) => result.map((row) => row.id);
const filter = (partial: Partial<FeedFilter>): FeedFilter => ({
  ...NO_FILTER,
  ...partial,
});

describe('normalizeText', () => {
  it('strips niqqud so a pointed headline matches an unpointed query', () => {
    expect(normalizeText('תַּרְאוּ')).toBe('תראו');
  });

  it('drops quote marks and punctuation, and folds case', () => {
    expect(normalizeText('חוק-יסוד: "הכנסת"')).toBe('חוק יסוד הכנסת');
    expect(normalizeText('  Bus   Lane ')).toBe('bus lane');
  });
});

describe('queryTokens', () => {
  it('yields nothing for an empty or whitespace query', () => {
    expect(queryTokens('')).toEqual([]);
    expect(queryTokens('   ')).toEqual([]);
  });

  it('splits on whitespace after folding', () => {
    expect(queryTokens(' תחבורה  ציבורית ')).toEqual(['תחבורה', 'ציבורית']);
  });
});

describe('matchesTokens', () => {
  it('matches every token, in any order', () => {
    expect(matchesTokens('תחבורה ציבורית בשבת', ['בשבת', 'תחבורה'])).toBe(true);
    expect(matchesTokens('תחבורה ציבורית בשבת', ['תחבורה', 'רכבת'])).toBe(false);
  });

  it('matches inside a word, so Hebrew prefixes do not hide a hit', () => {
    expect(matchesTokens('הצעת חוק התחבורה', ['תחבורה'])).toBe(true);
  });

  it('matches everything when the reader asked nothing', () => {
    expect(matchesTokens('anything', [])).toBe(true);
  });
});

describe('filterFeed', () => {
  it('returns the whole edition when nothing is asked', () => {
    expect(ids(filterFeed(rows, NO_FILTER, textOf))).toEqual([
      'bus',
      'park',
      'rail',
      'law',
    ]);
  });

  it('narrows to one desk', () => {
    expect(ids(filterFeed(rows, filter({ scope: 'חיפה' }), textOf))).toEqual([
      'bus',
      'park',
    ]);
  });

  it('narrows to the national desk by its scope', () => {
    expect(ids(filterFeed(rows, filter({ scope: KNESSET_SCOPE }), textOf))).toEqual([
      'law',
    ]);
  });

  it('combines desk and text as an AND', () => {
    expect(
      ids(filterFeed(rows, filter({ scope: 'חיפה', query: 'אוטובוס' }), textOf))
    ).toEqual(['bus']);
    expect(
      ids(filterFeed(rows, filter({ scope: 'אשדוד', query: 'אוטובוס' }), textOf))
    ).toEqual([]);
  });

  it('preserves the incoming order', () => {
    expect(ids(filterFeed(rows, filter({ query: 'תחבורה' }), textOf))).toEqual([
      'rail',
      'law',
    ]);
  });
});

describe('isFiltering', () => {
  it('is false for the unasked question and for whitespace', () => {
    expect(isFiltering(NO_FILTER)).toBe(false);
    expect(isFiltering(filter({ query: '   ' }))).toBe(false);
  });

  it('is true once a desk or a word is chosen', () => {
    expect(isFiltering(filter({ scope: 'חיפה' }))).toBe(true);
    expect(isFiltering(filter({ query: 'גן' }))).toBe(true);
  });
});

describe('scopeFacets', () => {
  const facets = scopeFacets(rows);

  it('leads with the national desk', () => {
    expect(facets[0]?.scope).toBe(KNESSET_SCOPE);
  });

  it('counts each desk and orders the rest by how much is open', () => {
    expect(facets.slice(1)).toEqual([
      { scope: 'חיפה', count: 2, isNational: false },
      { scope: 'אשדוד', count: 1, isNational: false },
    ]);
  });
});
