import { describe, expect, it } from 'vitest';
import { DEMO_DESK_BRIEFINGS } from '@sync/civic/living-consensus/demo-desk-briefing';
import type { BallotChapter, ChapterSource } from './chapters';
import { briefingSteps, stepSpanOf, type StepInput } from './steps';

const DEMO: ChapterSource = { origin: 'demo', asOf: null };

const WORDS: StepInput['words'] = {
  onTable: (title) => `on the table: ${title}`,
  sidesSay: 'both sides',
  impactSay: 'who it touches',
  standsVeiled: (voters) => `${voters} voted; results wait`,
  forLabel: 'for',
  againstLabel: 'against',
  votersRow: 'voters',
  closesRow: 'closes',
};

const chaptersOf = (id: string, withGap = false): BallotChapter[] => {
  const briefing = DEMO_DESK_BRIEFINGS[id];
  if (!briefing) throw new Error(id);
  return [
    ...(briefing.brief ? [{ kind: 'brief' as const, parts: briefing.brief, source: DEMO }] : []),
    ...(briefing.history
      ? [{ kind: 'history' as const, parts: briefing.history, source: DEMO }]
      : []),
    ...(briefing.impact ? [{ kind: 'impact' as const, parts: briefing.impact, source: DEMO }] : []),
    ...(withGap
      ? [
          {
            kind: 'gap' as const,
            parts: {
              chamber: { kind: 'knesset' as const, seats: 120 },
              publicSeats: [60, 50, 10],
              houseSeats: null,
            },
            source: DEMO,
          },
        ]
      : []),
  ];
};

const input = (chapters: BallotChapter[], extra: Partial<StepInput> = {}): StepInput => ({
  chapters,
  title: 'A question',
  brief: 'Its brief.',
  voters: '1,204',
  closes: '24 Dec 2026',
  result: null,
  words: WORDS,
  ...extra,
});

describe("the briefing player's steps", () => {
  it('tells the researched ballot in all six steps, in the canvas order', () => {
    const steps = briefingSteps(input(chaptersOf('demo-desk-teachers', true)));
    expect(steps.map((step) => step.name)).toEqual([
      'proposal',
      'changes',
      'history',
      'sides',
      'impact',
      'stands',
    ]);
    expect(steps[0]?.figure?.kind).toBe('bars');
    expect(steps[2]?.chapter).toBe('history');
    expect(steps[5]?.chapter).toBe('gap');
  });

  it('tells a drafted ballot only what its chapters hold, opening on its own brief', () => {
    const steps = briefingSteps(input(chaptersOf('demo-desk-transit')));
    expect(steps.map((step) => step.name)).toEqual(['proposal', 'sides', 'impact', 'stands']);
    expect(steps[0]?.text).toBe('Its brief.');
    expect(steps[0]?.figure).toBeNull();
    expect(steps[3]?.chapter).toBe('brief');
  });

  it('keeps the results back until the visitor answers, then says them', () => {
    const veiled = briefingSteps(input(chaptersOf('demo-desk-transit')));
    expect(veiled.at(-1)?.text).toBe('1,204 voted; results wait');
    const open = briefingSteps(input(chaptersOf('demo-desk-transit'), { result: '60% for.' }));
    expect(open.at(-1)?.text).toBe('60% for.');
  });

  it('has no player without an in-brief chapter', () => {
    expect(briefingSteps(input([]))).toEqual([]);
  });

  it('names the sides by the ballot’s own answers, in their tones', () => {
    const sides = briefingSteps(input(chaptersOf('demo-desk-transit'))).find(
      (step) => step.name === 'sides'
    );
    expect(
      sides?.figure?.kind === 'rows' && sides.figure.rows.map((row) => [row.figure, row.tone])
    ).toEqual([
      ['for', 'for'],
      ['against', 'against'],
    ]);
  });
});

describe('how long a step stands', () => {
  it('is one loop and a tenth more for every word', () => {
    expect(stepSpanOf('')).toBe(1);
    expect(stepSpanOf('one two three four five')).toBeCloseTo(1.5);
    expect(stepSpanOf('  spaced   out  ')).toBeCloseTo(1.2);
  });
});
