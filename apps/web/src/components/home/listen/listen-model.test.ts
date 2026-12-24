import { describe, expect, it } from 'vitest';
import { CIVIC_CATEGORY_LABELS, type CivicCategory } from '@sync/shared';
import {
  tallyHeard,
  type HeardLedger,
  type HeardLedgerRow,
} from '@sync/civic/living-consensus/claims';
import type { HeardTopic } from '@sync/civic/living-consensus/heard';
import { LISTEN_SECTION_COPY } from '@sync/civic/press/ListenSection.copy';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import {
  civicDaysAgo,
  cloudOf,
  heardWhen,
  listenStageOf,
  mapColours,
  rankOf,
  reachOf,
  shareText,
  townMapOf,
} from './listen-model';
import { familyInk, familyVars } from '@/components/home/family-ink';
import { nextQuoted, quotedOf } from './example-cycle';

const NOW = Date.parse('2026-12-24T10:00:00Z');

/** `n` topics heard in a town about a category. */
const heard = (town: string | null, category: string, n: number): HeardLedgerRow[] =>
  Array.from({ length: n }, (_, k) => ({
    town,
    category,
    heardAt: `2026-12-${String(1 + (k % 20)).padStart(2, '0')}T08:00:00Z`,
  }));

const ledgerOf = (...rows: HeardLedgerRow[][]): HeardLedger =>
  tallyHeard(rows.flat(), '2026-12-24');

// Safety leads most towns, then infrastructure, governance, then budget (no family), then traffic.
const LEDGER = ledgerOf(
  heard('רעננה', 'infrastructure', 40),
  heard('רעננה', 'safety', 4),
  heard('רחובות', 'safety', 30),
  heard('חולון', 'safety', 20),
  heard('רמלה', 'governance', 12),
  heard('אילת', 'budget', 30),
  heard('עכו', 'traffic', 9),
  heard('לוד', 'traffic', 9),
  heard(null, 'culture', 5)
);

const topic = (id: string, town: string, heardAt: string): HeardTopic => ({
  id,
  title: `נושא ${id}`,
  summary: null,
  town,
  category: null,
  urgency: null,
  comments: 0,
  reactions: 0,
  heardAt,
});

describe('a mark sized by its count', () => {
  it('reaches the square root of its share of the largest, so its area follows the count', () => {
    expect(reachOf(100, 100)).toBe(1);
    expect(reachOf(25, 100)).toBe(0.5);
    expect(reachOf(0, 100)).toBe(0);
    expect(reachOf(5, 0)).toBe(0);
    expect(reachOf(200, 100)).toBe(1);
  });

  it('ranks by competition: a tie shares its place and the next skips', () => {
    const counts = [9, 7, 7, 3];
    expect(counts.map((count) => rankOf(counts, count))).toEqual([1, 2, 2, 4]);
  });
});

describe('the town map', () => {
  const map = townMapOf(LEDGER);

  it('draws the busiest towns first, a tie in name order, each with its place among all', () => {
    expect(map.bubbles.map((bubble) => bubble.key)).toEqual([
      'רעננה',
      'אילת',
      'רחובות',
      'חולון',
      'רמלה',
      'לוד',
      'עכו',
    ]);
    expect(map.bubbles.map((bubble) => bubble.rank)).toEqual([1, 2, 2, 4, 5, 6, 6]);
    expect(map.towns).toBe(7);
    expect(map.bubbles[0]?.reach).toBe(1);
  });

  it('draws no more towns than its limit, ranking them among all', () => {
    const top = townMapOf(LEDGER, 2);
    expect(top.bubbles).toHaveLength(2);
    expect(top.towns).toBe(7);
    expect(top.bubbles.reduce((sum, bubble) => sum + bubble.share, 0)).toBeCloseTo(1);
  });

  it('colours every bubble by its leading category’s family and names every family it shows', () => {
    // budget leads Eilat but wears no family: its bubble is the neutral, named as "another topic".
    expect(map.legend).toEqual([
      { key: 'safety', family: 'red' },
      { key: 'infrastructure', family: 'blue' },
      { key: 'traffic', family: 'amber' },
      { key: 'governance', family: 'purple' },
    ]);
    const familyAt = (town: string) => map.bubbles.find((bubble) => bubble.key === town)?.family;
    expect(familyAt('רחובות')).toBe('red');
    expect(familyAt('רעננה')).toBe('blue');
    expect(familyAt('רמלה')).toBe('purple');
    expect(familyAt('אילת')).toBeNull();
    expect(map.neutral).toBe(true);
  });

  it('colours the same families and legend whatever order the rows were read in', () => {
    // Four towns, each led by a category heard as often as the others: a four-way tie.
    const rows = [
      heard('נתניה', 'education', 5),
      heard('חדרה', 'traffic', 5),
      heard('טבריה', 'governance', 5),
      heard('צפת', 'safety', 5),
    ];
    const forwards = townMapOf(ledgerOf(...rows));
    const backwards = townMapOf(ledgerOf(...[...rows].reverse()));
    expect(backwards).toEqual(forwards);
    // The taxonomy's order breaks the tie (CIVIC_CATEGORIES).
    expect(forwards.legend.map((entry) => entry.key)).toEqual([
      'safety',
      'governance',
      'traffic',
      'education',
    ]);
  });

  it('colours only what leads a town on the map', () => {
    expect(
      mapColours(
        ['governance'],
        [
          { key: 'safety', count: 10 },
          { key: 'governance', count: 2 },
        ]
      )
    ).toEqual([{ key: 'governance', family: 'purple' }]);
  });

  it('turns each bubble into the phrase of what leads its town', () => {
    expect(map.bubbles.find((bubble) => bubble.key === 'רעננה')?.leading).toBe('infrastructure');
  });
});

describe('the phrase cloud', () => {
  it('prints every category heard, the most first, its share of every topic and its family', () => {
    const cloud = cloudOf(LEDGER);
    expect(cloud.map((word) => word.key)).toEqual([
      'safety',
      'infrastructure',
      'budget',
      'traffic',
      'governance',
      'culture',
    ]);
    expect(cloud.reduce((sum, word) => sum + word.share, 0)).toBeCloseTo(1);
    expect(cloud[0]?.reach).toBe(1);
    expect(cloud.find((word) => word.key === 'budget')?.family).toBeNull();
    expect(cloud.find((word) => word.key === 'governance')?.family).toBe('purple');
  });
});

describe('how the section says it', () => {
  it('writes a share as a whole percent, rounding as Intl does', () => {
    expect(shareText(0.244, 'en')).toBe('24%');
    expect(shareText(0.005, 'en')).toBe('1%');
    expect(shareText(0, 'en')).toBe('0%');
    expect(shareText(1, 'en')).toBe('100%');
  });

  it('never rounds a share onto none or all: under 1% and over 99% say so', () => {
    expect(shareText(0.002, 'en')).toBe('<1%');
    expect(shareText(0.002, 'he')).toBe('\u200E<1%');
    expect(shareText(0.996, 'en')).toBe('>99%');
    expect(shareText(0.996, 'he')).toBe('\u200E>99%');
  });

  it('counts days on the civic calendar, not the UTC one', () => {
    // 23:30 in Jerusalem on the 23rd is 21:30 UTC; at 00:30 on the 24th it was yesterday.
    expect(civicDaysAgo('2026-12-23T21:30:00Z', Date.parse('2026-12-23T22:30:00Z'))).toBe(1);
    expect(civicDaysAgo('2026-12-24T06:00:00Z', NOW)).toBe(0);
    expect(civicDaysAgo('not a time', NOW)).toBeNull();
  });

  it('says when a topic was heard as Intl says a day', () => {
    expect(heardWhen('2026-12-24T06:00:00Z', NOW, 'he')).toBe('היום');
    expect(heardWhen('2026-12-23T06:00:00Z', NOW, 'he')).toBe('אתמול');
    expect(heardWhen('2026-12-19T06:00:00Z', NOW, 'en')).toBe('5 days ago');
  });

  it('names a family by its token, white on its band, and the sheet’s neutral where none', () => {
    expect(familyInk('blue', 'text')).toBe('var(--uxy-color-family-blue-text)');
    expect(familyInk('blue', 'tint')).toBe('var(--uxy-color-family-blue-tint)');
    expect(familyInk('blue', 'on')).toBe('var(--uxy-color-surface-raised)');
    expect(familyVars('red')).toEqual({
      '--family': 'var(--uxy-color-family-red-text)',
      '--family-on': 'var(--uxy-color-surface-raised)',
      '--family-bright': 'var(--uxy-color-family-red-bright)',
      '--family-tint': 'var(--uxy-color-family-red-tint)',
    });
    expect(familyVars(null)).toEqual({
      '--family': 'var(--uxy-color-text-secondary)',
      '--family-on': 'var(--uxy-color-surface-raised)',
      '--family-bright': 'var(--uxy-color-neutral-ink-4)',
      '--family-tint': 'var(--uxy-color-surface-ground)',
    });
  });
});

describe('the stage the island draws', () => {
  const labelOf = (category: CivicCategory) => CIVIC_CATEGORY_LABELS[category].he;
  const examples = new Map<CivicCategory, readonly HeardTopic[]>([
    [
      'safety',
      [
        topic('a', 'חיפה', '2026-12-24T06:00:00Z'),
        topic('b', 'עכו', '2026-12-23T06:00:00Z'),
        topic('c', 'לוד', '2026-12-22T06:00:00Z'),
      ],
    ],
    ['infrastructure', []],
  ]);
  const stage = listenStageOf({ ledger: LEDGER, examples, labelOf, locale: 'he', now: NOW });

  it('opens on the phrases and offers the map', () => {
    expect(stage?.first).toBe('phrases');
    expect(stage?.views).toEqual(['phrases', 'map']);
  });

  it('quotes two of a category’s latest topics, none where none were heard, and stays silent where its read failed', () => {
    const exampleOf = (key: CivicCategory) =>
      stage?.words.find((word) => word.key === key)?.examples;
    expect(exampleOf('safety')).toEqual([
      { id: 'a', town: 'חיפה', when: 'היום', title: 'נושא a' },
      { id: 'b', town: 'עכו', when: 'אתמול', title: 'נושא b' },
    ]);
    expect(exampleOf('infrastructure')).toEqual([]);
    expect(exampleOf('budget')).toBeNull();
  });

  it('formats every figure from the ledger: counts, places, shares', () => {
    const first = stage?.towns[0];
    expect(first?.key).toBe('רעננה');
    expect(first?.count.text).toBe('44');
    expect(first?.rank.value).toBe(1);
    expect(first?.leadingLabel).toBe('תשתיות');
    expect(stage?.townsHeard.value).toBe(7);
    expect(stage?.townsOnMap.value).toBe(7);
    expect(stage?.legendRest).toBe(true);
    expect(stage?.towns.map((town) => town.order)).toEqual(
      [0, 1, 2, 3, 4, 5, 6].map((index) => index / 7)
    );
  });

  it('draws nothing when nothing was heard, and only the phrases when no town can be named', () => {
    expect(
      listenStageOf({ ledger: ledgerOf(), examples, labelOf, locale: 'he', now: NOW })
    ).toBeNull();
    const nameless = listenStageOf({
      ledger: ledgerOf(heard(null, 'safety', 3)),
      examples,
      labelOf,
      locale: 'he',
      now: NOW,
    });
    expect(nameless?.views).toEqual(['phrases']);
    expect(nameless?.towns).toEqual([]);
  });
});

describe('the section’s words', () => {
  const he = LISTEN_SECTION_COPY.he;
  const en = LISTEN_SECTION_COPY.en;

  it('says how much was heard where, its nouns agreeing with their counts', () => {
    expect(he.heard(countOf(4158, 'he'), countOf(107, 'he'))).toBe(
      '4,158 נושאים נשמעו ב־107 רשויות.'
    );
    expect(he.heard(countOf(1, 'he'), countOf(1, 'he'))).toBe('נושא אחד נשמע ברשות אחת.');
    expect(en.heard(countOf(4158, 'en'), countOf(107, 'en'))).toBe(
      '4,158 topics heard in 107 authorities.'
    );
  });

  it('names a bubble’s category in words, since two families can look alike', () => {
    expect(he.bubbleAria('רעננה', countOf(644, 'he'), 'תשתיות')).toBe(
      'רעננה, 644 נושאים, הכי הרבה על תשתיות'
    );
    expect(en.bubbleAria('Raanana', countOf(1, 'en'), 'Infrastructure')).toBe(
      'Raanana, one topic, most of all about Infrastructure'
    );
  });

  it('sets the figure and the category of a sentence in bold runs', () => {
    expect(he.townHeard(countOf(644, 'he'), 'תשתיות')).toEqual([
      { text: '644', strong: true },
      { text: ' נושאים נשמעו כאן, הכי הרבה על ', strong: false },
      { text: 'תשתיות', strong: true },
      { text: '.', strong: false },
    ]);
    expect(
      he
        .categoryHeard(countOf(760, 'he'), 'תשתיות', true)
        .map((run) => run.text)
        .join('')
    ).toBe('נושאים על תשתיות. למשל:');
    expect(
      he
        .categoryHeard(countOf(760, 'he'), 'תשתיות', false)
        .map((run) => run.text)
        .join('')
    ).toBe('נושאים על תשתיות.');
  });
});

describe('the examples’ cycle', () => {
  const word = (key: CivicCategory, examples: number | null) => ({
    key,
    label: key,
    count: countOf(1, 'he'),
    share: '1%',
    reach: 1,
    order: 0,
    family: null,
    examples:
      examples === null
        ? null
        : Array.from({ length: examples }, (_, k) => ({
            id: `${key}${k}`,
            town: 'חיפה',
            when: 'היום',
            title: 'x',
          })),
  });

  it('visits only the categories with examples, in the cloud’s order, round the ring', () => {
    const quoted = quotedOf([
      word('safety', 2),
      word('budget', 0),
      word('traffic', null),
      word('housing', 1),
    ]);
    expect(quoted).toEqual(['safety', 'housing']);
    expect(nextQuoted(quoted, 'safety')).toBe('housing');
    expect(nextQuoted(quoted, 'housing')).toBe('safety');
    expect(nextQuoted(quoted, 'budget')).toBe('safety');
    expect(nextQuoted([], 'budget')).toBe('budget');
  });
});
