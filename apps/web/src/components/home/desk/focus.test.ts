import { describe, expect, it } from 'vitest';
import { tallyOf } from '@sync/civic/living-consensus/tally';
import { voteDetailOf, type VoteDetail } from '@/hooks/useVoteDetail';
import type { DeskBallot } from '@/lib/vote-desk';
import { focusViewOf, safeHref, type FocusInput } from './focus';

/** Options are authored in order: the tally lays them out by when each was written. */
const written = (minute: number) => `2026-12-01T06:0${minute}:00.000Z`;
const NOW = Date.parse('2026-12-10T06:00:00.000Z');

const ballot: DeskBallot = {
  id: 'vote-a',
  title: 'Extend the night bus line',
  brief: null,
  place: 'Haifa',
  scope: 'municipal',
  stage: null,
  endDate: '2026-12-20T06:00:00.000Z',
  chamber: { kind: 'council', seats: 31 },
  chamberVote: null,
  options: [
    { id: 'for', label: 'For', createdAt: written(0), votes: 60 },
    { id: 'against', label: 'Against', createdAt: written(1), votes: 30 },
    { id: 'abstain', label: 'Abstain', createdAt: written(2), votes: 10 },
  ],
};

const detail: VoteDetail = {
  id: 'vote-a',
  description: 'The line runs until two in the morning on weekdays.',
  status: 'active',
  startDate: '2026-12-01T06:00:00.000Z',
  reopenedAt: null,
  userVote: null,
  knesset: null,
};

const input = (over: Partial<FocusInput> = {}): FocusInput => ({
  ballot,
  tally: tallyOf(ballot.options),
  revealed: false,
  source: 'record',
  detail,
  locale: 'en',
  now: NOW,
  ...over,
});

describe('voteDetailOf', () => {
  it('reads the record a body carries, wrapped or bare', () => {
    const body = {
      id: 'vote-a',
      description: 'Text',
      status: 'ended',
      userVote: { optionId: 'for' },
    };
    expect(voteDetailOf({ vote: body }, 'vote-a')).toMatchObject({
      description: 'Text',
      status: 'ended',
      userVote: 'for',
      knesset: null,
    });
    expect(voteDetailOf(body, 'vote-a')?.userVote).toBe('for');
  });

  it("never reads another vote's body as this one's (F1)", () => {
    expect(voteDetailOf({ vote: { id: 'vote-b', description: 'B' } }, 'vote-a')).toBeNull();
    expect(voteDetailOf(null, 'vote-a')).toBeNull();
    expect(voteDetailOf('oops', 'vote-a')).toBeNull();
  });

  it('keeps a status it knows and an empty text as none', () => {
    const read = voteDetailOf({ id: 'vote-a', status: 'archived', description: '  ' }, 'vote-a');
    expect(read?.status).toBe('active');
    expect(read?.description).toBeNull();
  });
});

describe('focusViewOf', () => {
  it("prints the record's description and dates for the ballot in focus", () => {
    const view = focusViewOf(input());
    expect(view.title).toBe(ballot.title);
    expect(view.about).toBe(detail.description);
    expect(view.dates.map((fact) => fact.term)).toEqual(['Opened', 'Closes']);
    expect(view.dates[1]?.value).toMatch(/· in \d+ days$/);
  });

  it("never prints another ballot's record under this one (F1)", () => {
    const view = focusViewOf(input({ detail: { ...detail, id: 'vote-b' } }));
    expect(view.about).toBeNull();
    expect(view.dates.map((fact) => fact.term)).toEqual(['Closes']);
  });

  it('veils the split until the visitor answers, the total always printed (F2)', () => {
    const veiled = focusViewOf(input());
    expect(veiled.split).toBeNull();
    expect(veiled.voters).toContain('100');

    const open = focusViewOf(input({ revealed: true }));
    expect(open.split?.map((share) => [share.id, share.tone, share.percent])).toEqual([
      ['for', 'for', 60],
      ['abstain', 'abstain', 10],
      ['against', 'against', 30],
    ]);
    expect(open.split?.[0]?.answers).toBe('60 votes');
  });

  it('prints no split for a ballot with no answers yet, even once answered', () => {
    const empty = ballot.options.map((option) => ({ ...option, votes: 0 }));
    expect(focusViewOf(input({ revealed: true, tally: tallyOf(empty) })).split).toBeNull();
  });

  it("links a record ballot to its own page, and the demo to none (F3's demo half)", () => {
    expect(focusViewOf(input()).onward).toEqual({
      kind: 'page',
      link: { href: '/en/votes/vote-a', label: "The vote's full page →" },
    });
    expect(focusViewOf(input({ source: 'demo', detail: null })).onward.kind).toBe('demo');
  });

  it("prints the demo's brief where the record has no description", () => {
    const view = focusViewOf(
      input({ source: 'demo', detail: null, ballot: { ...ballot, brief: 'Brief.' } })
    );
    expect(view.about).toBe('Brief.');
  });

  it("prints a Knesset item's background, each fact only where the record holds it", () => {
    const view = focusViewOf(
      input({
        detail: {
          ...detail,
          knesset: {
            knessetNum: 25,
            sessionNumber: null,
            sessionDate: '2026-12-08T10:00:00.000Z',
            ordinal: 4,
            itemType: 'Bill',
            isDiscussion: false,
            summary: 'A summary.',
            docUrl: 'https://fs.knesset.gov.il/doc.pdf',
            docGroup: null,
          },
        },
      })
    );
    const facts = Object.fromEntries((view.background?.facts ?? []).map((f) => [f.term, f.value]));
    expect(view.background?.summary).toBe('A summary.');
    expect(view.background?.note).not.toBeNull();
    // The session's date prints though the record holds no session number.
    expect(Object.keys(facts)).toHaveLength(5);
    expect(view.background?.document?.href).toBe('https://fs.knesset.gov.il/doc.pdf');
  });
});

describe('safeHref', () => {
  it('passes https only', () => {
    expect(safeHref('https://fs.knesset.gov.il/a.pdf')).not.toBeNull();
    expect(safeHref('http://fs.knesset.gov.il/a.pdf')).toBeNull();
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('not a url')).toBeNull();
    expect(safeHref(null)).toBeNull();
  });
});
