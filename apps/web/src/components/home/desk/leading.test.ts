import { describe, expect, it } from 'vitest';
import { KNESSET_SCOPE, KNESSET_SEATS } from '@sync/shared';
import { chamberOf } from '@sync/civic/living-consensus/chamber';
import { deskTickAt } from '@sync/civic/living-consensus/demo-desk';
import { tallyOf, type TallyOption } from '@sync/civic/living-consensus/tally';
import { demoDeskBallots, leadingByScope, scopeOf, type DeskBallot } from '@/lib/vote-desk';
import { leadingBallots, seatingOf } from './leading';

const AT = '2026-12-01T06:00:00.000Z';

const options = (id: string, votes: readonly number[]): TallyOption[] =>
  votes.map((count, index) => ({
    id: `${id}-${index}`,
    label: ['בעד', 'נגד', 'נמנע'][index] ?? `${index}`,
    votes: count,
    createdAt: AT,
  }));

const ballot = (
  id: string,
  place: string,
  votes: readonly number[],
  councilSeats?: number
): DeskBallot => ({
  id,
  title: id,
  brief: null,
  place,
  scope: scopeOf(place),
  stage: null,
  endDate: '2026-12-20T00:00:00.000Z',
  chamber: chamberOf(place, councilSeats),
  chamberVote: null,
  options: options(id, votes),
});

const read = (item: DeskBallot) => tallyOf(item.options);

describe('leadingByScope (docs/HOME_VOTE_DESK.md §2 Hero)', () => {
  it('takes the most voters in each scope, the Knesset first', () => {
    const items = [
      { id: 'town-small', scope: 'municipal', voters: 10 },
      { id: 'bill-small', scope: 'knesset', voters: 40 },
      { id: 'town-large', scope: 'municipal', voters: 90 },
      { id: 'bill-large', scope: 'knesset', voters: 400 },
    ] as const;
    const lead = leadingByScope(
      items,
      (item) => item.scope,
      (item) => item.voters
    );
    expect(lead.map((item) => item.id)).toEqual(['bill-large', 'town-large']);
  });

  it('gives a tie to the one listed first, whatever the order of the rest', () => {
    const items = [
      { id: 'first', voters: 50 },
      { id: 'second', voters: 50 },
      { id: 'fewer', voters: 49 },
    ];
    const lead = leadingByScope(
      items,
      () => 'knesset',
      (item) => item.voters
    );
    expect(lead.map((item) => item.id)).toEqual(['first']);
    const turned = leadingByScope(
      [...items].reverse(),
      () => 'knesset',
      (item) => item.voters
    );
    expect(turned.map((item) => item.id)).toEqual(['second']);
  });

  it('leaves out a scope with no item, and leads with an unanswered one', () => {
    const lead = leadingByScope(
      [{ id: 'quiet', voters: 0 }],
      () => 'municipal',
      (item) => item.voters
    );
    expect(lead.map((item) => item.id)).toEqual(['quiet']);
    expect(
      leadingByScope(
        [],
        () => 'knesset',
        () => 0
      )
    ).toEqual([]);
  });
});

describe('seatingOf', () => {
  it('seats the whole chamber, the larger answer never with fewer seats', () => {
    const tally = tallyOf(options('b', [610, 320, 70]));
    const { seats, tones } = seatingOf(tally, chamberOf(KNESSET_SCOPE));
    expect(seats.reduce((sum, count) => sum + count, 0)).toBe(KNESSET_SEATS);
    expect(seats[0]).toBeGreaterThan(seats[1] ?? 0);
    expect(tones).toHaveLength(KNESSET_SEATS);
  });

  it('lays the blocks in print order: for from the start, abstain between, against at the end', () => {
    const { seats, tones } = seatingOf(tallyOf(options('b', [5, 3, 2])), chamberOf('חיפה', 10));
    expect(seats).toEqual([5, 3, 2]);
    expect(tones).toEqual([
      ...Array.from({ length: 5 }, () => 'for'),
      ...Array.from({ length: 2 }, () => 'abstain'),
      ...Array.from({ length: 3 }, () => 'against'),
    ]);
  });

  it('seats no one before the first answer', () => {
    const { seats, tones } = seatingOf(tallyOf(options('b', [0, 0, 0])), chamberOf('חיפה', 9));
    expect(seats).toEqual([0, 0, 0]);
    expect(tones).toEqual([]);
  });
});

describe('leadingBallots', () => {
  it('prints one ballot per scope, tallied by the caller and seated in its own chamber', () => {
    const lead = leadingBallots(
      [
        ballot('bill-a', KNESSET_SCOPE, [10, 5, 1]),
        ballot('town-a', 'חיפה', [30, 10, 2], 31),
        ballot('bill-b', KNESSET_SCOPE, [40, 20, 4]),
      ],
      read
    );
    expect(lead.map((item) => item.ballot.id)).toEqual(['bill-b', 'town-a']);
    expect(lead.map((item) => item.tally.total)).toEqual([64, 42]);
    expect(lead.map((item) => item.seating.tones.length)).toEqual([KNESSET_SEATS, 31]);
  });

  it('follows the live counts: a ballot the stream carries past the read takes the lead', () => {
    const ballots = [
      ballot('bill-a', KNESSET_SCOPE, [10, 5, 1]),
      ballot('bill-b', KNESSET_SCOPE, [12, 5, 1]),
    ];
    expect(leadingBallots(ballots, read).map((item) => item.ballot.id)).toEqual(['bill-b']);
    const live = new Map([['bill-a-0', 30]]);
    const lead = leadingBallots(ballots, (item) => tallyOf(item.options, live));
    expect(lead.map((item) => item.ballot.id)).toEqual(['bill-a']);
    expect(lead[0]?.tally.total).toBe(36);
  });

  it("leads the demo's two scopes with their busiest ballots, in the Knesset and a council", () => {
    const ballots = demoDeskBallots(deskTickAt(Date.UTC(2026, 11, 15, 10)));
    const lead = leadingBallots(ballots, read);
    expect(lead.map((item) => item.ballot.scope)).toEqual(['knesset', 'municipal']);
    for (const item of lead) {
      const rivals = ballots.filter((other) => other.scope === item.ballot.scope);
      expect(Math.max(...rivals.map((other) => read(other).total))).toBe(item.tally.total);
    }
    expect(lead[0]?.ballot.chamber.seats).toBe(KNESSET_SEATS);
    expect(lead[1]?.ballot.chamber.kind).toBe('council');
  });
});
