import { describe, expect, it } from 'vitest';
import { chamberOf } from '@sync/civic/living-consensus/chamber';
import type { DeskArrival } from '@sync/civic/living-consensus/demo-desk';
import { tallyOf, type TallyOption } from '@sync/civic/living-consensus/tally';
import {
  parseBallotBriefing,
  type BallotBriefing,
  type BallotBriefingRecord,
} from '@sync/civic/living-consensus/ballot-briefing';
import { DEMO_DESK_BRIEFINGS } from '@sync/civic/living-consensus/demo-desk-briefing';
import { KNESSET_SCOPE } from '@sync/shared';
import { scopeOf, type DeskBallot } from '@/lib/vote-desk';
import {
  CHAPTER_ORDER,
  CLOSE_POINTS,
  ballotChapters,
  busiestTownOf,
  chapterAfter,
  chapterOf,
  gapReadingOf,
  viewOf,
  type BallotChapter,
  type ChapterInput,
} from './chapters';

const NO_COUNTS: ReadonlyMap<string, number> = new Map();

const options = (votes: readonly number[]): TallyOption[] =>
  votes.map((count, at) => ({
    id: `o${at}`,
    label: ['for', 'against', 'abstain'][at] ?? `o${at}`,
    createdAt: `2026-01-0${at + 1}T00:00:00Z`,
    votes: count,
  }));

const ballotOf = (place: string, votes: readonly number[], extra: Partial<DeskBallot> = {}) => {
  const ballot: DeskBallot = {
    id: `${place}-1`,
    title: 'A question',
    brief: null,
    place,
    scope: scopeOf(place),
    stage: null,
    endDate: '2027-01-01T00:00:00Z',
    chamber: chamberOf(place),
    chamberVote: null,
    options: options(votes),
    ...extra,
  };
  return ballot;
};

const MAPPED = new Set(['תל אביב-יפו', 'חיפה', 'ירושלים']);

const inputOf = (ballot: DeskBallot, extra: Partial<ChapterInput> = {}): ChapterInput => ({
  ballot,
  tally: tallyOf(ballot.options, NO_COUNTS),
  source: { origin: 'record', asOf: 1_000 },
  trend: null,
  arrivals: [],
  places: [],
  cuts: null,
  scopeBallots: [ballot],
  mapped: (town) => MAPPED.has(town),
  editorial: null,
  ...extra,
});

const kinds = (chapters: readonly BallotChapter[]) => chapters.map((chapter) => chapter.kind);

const arrival = (voteId: string, tick: number): DeskArrival => ({
  tick,
  voteId,
  optionId: 'o0',
  position: 0,
  age: '25_34',
  town: 'חיפה',
});

describe('a chapter with no record does not print', () => {
  it('a record Knesset ballot nobody has answered has no chapter, so no cue and no briefing', () => {
    expect(ballotChapters(inputOf(ballotOf(KNESSET_SCOPE, [0, 0, 0])))).toEqual([]);
  });

  it('a record Knesset ballot with voters has the results only: no trend, no arrivals, no towns', () => {
    const chapters = ballotChapters(inputOf(ballotOf(KNESSET_SCOPE, [60, 30, 10])));
    expect(kinds(chapters)).toEqual(['gap']);
    const [gap] = chapters;
    expect(gap?.kind === 'gap' && gap.parts.houseSeats).toBeNull();
    expect(gap?.kind === 'gap' && gap.parts.publicSeats.reduce((a, b) => a + b, 0)).toBe(120);
    expect(gap?.source).toEqual({ origin: 'record', asOf: 1_000 });
  });

  it('a record town ballot on the map has the results and where it is open', () => {
    const own = ballotOf('תל אביב-יפו', [3, 1, 0]);
    const others = [
      ballotOf('חיפה', [1, 1, 0], { id: 'h1' }),
      ballotOf('חיפה', [2, 0, 0], { id: 'h2' }),
      ballotOf('תל אביב-יפו', [0, 1, 0], { id: 't2' }),
      ballotOf('נתיבות', [0, 1, 0], { id: 'n1' }),
      ballotOf(KNESSET_SCOPE, [9, 9, 9], { id: 'k1' }),
    ];
    const chapters = ballotChapters(inputOf(own, { scopeBallots: [own, ...others] }));
    expect(kinds(chapters)).toEqual(['gap', 'map']);
    const map = chapters[1];
    // Each other town once, the ballot's own left out, an unmapped town and another scope dropped.
    expect(map?.kind === 'map' && map.parts.where).toEqual({
      view: 'reach',
      town: 'תל אביב-יפו',
      open: ['חיפה'],
    });
  });

  it('a town the map cannot place has no map, even with voters', () => {
    expect(kinds(ballotChapters(inputOf(ballotOf('נתיבות', [3, 1, 0]))))).toEqual(['gap']);
  });

  it('keeps no arrival of another ballot, and no trend of a single reading', () => {
    const ballot = ballotOf(KNESSET_SCOPE, [5, 5, 0]);
    const elsewhere = inputOf(ballot, { arrivals: [arrival('other', 2)], trend: [0.5] });
    expect(kinds(ballotChapters(elsewhere))).toEqual(['gap']);

    const own = inputOf(ballot, { arrivals: [arrival(ballot.id, 3), arrival('other', 2)] });
    const live = ballotChapters(own).find((chapter) => chapter.kind === 'live');
    expect(live?.kind === 'live' && live.parts.arrivals.map((item) => item.tick)).toEqual([3]);
  });
});

describe('the demo sources every chapter it invents, stamped as the demo', () => {
  it('a national demo ballot has the results with the house, right now and the towns', () => {
    const ballot = ballotOf(KNESSET_SCOPE, [70, 40, 10], { chamberVote: [40, 60, 5] });
    const chapters = ballotChapters(
      inputOf(ballot, {
        source: { origin: 'demo', asOf: null },
        trend: [0.4, 0.5, 0.6],
        places: [
          { town: 'חיפה', counts: [3, 2, 1] },
          { town: 'נתיבות', counts: [9, 9, 9] },
        ],
        cuts: [],
      })
    );
    expect(kinds(chapters)).toEqual(['gap', 'live', 'map']);
    expect(chapters.every((chapter) => chapter.source.origin === 'demo')).toBe(true);
    const map = chapters[2];
    expect(map?.kind === 'map' && map.parts.where).toEqual({
      view: 'turnout',
      places: [{ town: 'חיפה', counts: [3, 2, 1] }],
    });
  });

  it('prints in the order the tabs keep, whatever the builders return', () => {
    const ballot = ballotOf(KNESSET_SCOPE, [1, 0, 0]);
    const chapters = ballotChapters(inputOf(ballot, { trend: [0.1, 0.2] }));
    const order = chapters.map((chapter) => CHAPTER_ORDER.indexOf(chapter.kind));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

describe('the view the briefing shows', () => {
  const gapOnly = ballotChapters(inputOf(ballotOf(KNESSET_SCOPE, [1, 0, 0])));
  const two = ballotChapters(inputOf(ballotOf(KNESSET_SCOPE, [1, 0, 0]), { trend: [0.1, 0.2] }));

  it('keeps the chapter asked for while the ballot has it, and falls back to the first', () => {
    expect(viewOf('live', two)).toBe('live');
    expect(viewOf('live', gapOnly)).toBe('gap');
    expect(viewOf('map', two)).toBe('gap');
    expect(viewOf(null, two)).toBe('gap');
    expect(viewOf('gap', [])).toBeNull();
  });

  it('offers the full report only where there is more than one chapter', () => {
    expect(viewOf('all', two)).toBe('all');
    expect(viewOf('all', gapOnly)).toBe('gap');
  });

  it('leads from each chapter to the next, round to the first, and nowhere from a lone one', () => {
    expect(chapterAfter('gap', two)).toBe('live');
    expect(chapterAfter('live', two)).toBe('gap');
    expect(chapterAfter('gap', gapOnly)).toBeNull();
  });
});

describe("the results' reading", () => {
  const tally = (votes: readonly number[]) => tallyOf(options(votes), NO_COUNTS);

  it('says nothing before the visitor answers', () => {
    expect(gapReadingOf(tally([60, 40, 0]), [10, 90, 0], false)).toEqual({ kind: 'veiled' });
  });

  it("reads the voters' lean where the chamber's vote is not on the record", () => {
    expect(gapReadingOf(tally([60, 30, 10]), null, true)).toEqual({
      kind: 'public',
      lean: 'for',
      forPercent: 60,
      againstPercent: 30,
    });
    expect(gapReadingOf(tally([30, 60, 10]), null, true)).toMatchObject({ lean: 'against' });
    expect(gapReadingOf(tally([45, 45, 10]), null, true)).toMatchObject({ lean: 'split' });
    // A chamber with nobody voting is no record of its vote.
    expect(gapReadingOf(tally([60, 40, 0]), [0, 0, 0], true)).toMatchObject({ kind: 'public' });
  });

  it('names the side that is for when the voters and the chamber part ways', () => {
    expect(gapReadingOf(tally([70, 30, 0]), [40, 70, 10], true)).toEqual({
      kind: 'gap',
      forPercent: 70,
      houseForPercent: 33,
      points: 37,
      verdict: { kind: 'opposed', forSide: 'public' },
    });
    expect(gapReadingOf(tally([30, 70, 0]), [70, 40, 10], true)).toMatchObject({
      verdict: { kind: 'opposed', forSide: 'house' },
    });
  });

  it('reads close, more or less support when both lean the same way', () => {
    const near = 50 + CLOSE_POINTS - 1;
    expect(gapReadingOf(tally([50, 40, 10]), [near, 100 - near, 0], true)).toMatchObject({
      verdict: { kind: 'close' },
    });
    expect(gapReadingOf(tally([80, 20, 0]), [60, 40, 0], true)).toMatchObject({
      points: 20,
      verdict: { kind: 'publicMore' },
    });
    expect(gapReadingOf(tally([55, 45, 0]), [90, 10, 0], true)).toMatchObject({
      verdict: { kind: 'houseMore' },
    });
  });
});

describe('the busiest town on a turnout map', () => {
  it('is the one with the most answers, the first of equals', () => {
    expect(
      busiestTownOf([
        { town: 'a', counts: [1, 1] },
        { town: 'b', counts: [3, 0] },
        { town: 'c', counts: [2, 1] },
      ])
    ).toBe('b');
    expect(busiestTownOf([])).toBeNull();
  });
});

describe('the editorial chapters come from a briefing, or not at all', () => {
  const ballot = ballotOf(KNESSET_SCOPE, [5, 3, 1]);
  const teachers = DEMO_DESK_BRIEFINGS['demo-desk-teachers'] ?? null;
  const transit = DEMO_DESK_BRIEFINGS['demo-desk-transit'] ?? null;
  const editorial = ['brief', 'history', 'impact', 'proposers'];

  it('a ballot on the record, with no briefing, has none of them', () => {
    expect(
      kinds(ballotChapters(inputOf(ballot))).filter((kind) => editorial.includes(kind))
    ).toEqual([]);
  });

  it('the researched demo ballot has its brief, history and impact, stamped as the demo', () => {
    const chapters = ballotChapters(
      inputOf(ballot, { editorial: teachers, source: { origin: 'demo', asOf: null } })
    );
    expect(kinds(chapters)).toEqual(['brief', 'history', 'impact', 'gap']);
    expect(chapters.every((chapter) => chapter.source.origin === 'demo')).toBe(true);
  });

  it('a drafted demo ballot has its sides and groups, and no history it never had', () => {
    expect(kinds(ballotChapters(inputOf(ballot, { editorial: transit })))).toEqual([
      'brief',
      'impact',
      'gap',
    ]);
  });

  it('prints no proposers without names, and no brief with nothing to say', () => {
    const empty: BallotBriefing = {
      brief: {
        opening: null,
        compare: null,
        changes: null,
        why: null,
        sides: null,
        unknown: 'only an unknown',
        sources: [],
      },
      history: { lead: '', sub: '', say: '', steps: [], charts: [], sources: [] },
      impact: { lead: null, groups: [] },
      proposers: [],
    };
    expect(kinds(ballotChapters(inputOf(ballot, { editorial: empty })))).toEqual(['gap']);
    const named: BallotBriefing = {
      ...empty,
      proposers: [{ name: 'A member', role: 'initiator', faction: null, slug: null }],
    };
    expect(kinds(ballotChapters(inputOf(ballot, { editorial: named })))).toEqual([
      'proposers',
      'gap',
    ]);
  });

  it('prints only the checked links of a briefing read through its boundary', () => {
    const good = 'https://www.gov.il/he/pages/teachers-agreement';
    const written = [
      { label: 'script', href: 'javascript:alert(1)' },
      { label: 'data', href: 'data:text/html,<b>x</b>' },
      { label: 'plain', href: 'http://www.gov.il/' },
      { label: 'record', href: good },
    ];
    const record: BallotBriefingRecord = {
      brief: {
        opening: 'what is proposed',
        compare: null,
        changes: null,
        why: null,
        sides: null,
        unknown: null,
        sources: written,
      },
      history: {
        lead: 'lead',
        sub: 'sub',
        say: 'say',
        steps: [{ year: '2022', government: '37', who: 'a minister', change: 'a change' }],
        charts: [],
        sources: written,
      },
      impact: null,
      proposers: [],
    };
    // @ts-expect-error A record's links are unchecked: a chapter takes a briefing only through its boundary.
    const unchecked: ChapterInput['editorial'] = record;
    expect(unchecked).toBe(record);

    const chapters = ballotChapters(inputOf(ballot, { editorial: parseBallotBriefing(record) }));
    const kept = [{ label: 'record', href: good }];
    expect(chapterOf(chapters, 'brief')?.parts.sources).toEqual(kept);
    expect(chapterOf(chapters, 'history')?.parts.sources).toEqual(kept);
  });
});
