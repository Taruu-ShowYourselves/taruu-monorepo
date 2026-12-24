import { describe, expect, it } from 'vitest';
import { KNESSET_SCOPE } from '@sync/shared';
import type { MunicipalityCivicStats } from '@sync/shared/contracts';
import { APP_JOIN_COPY } from '@sync/civic/press/AppJoin.copy';
import type { BoothVote } from '@/lib/home-bento';
import {
  closesOn,
  guestNotes,
  leadOf,
  memberNotes,
  scoreReadingOf,
  scoreTableOf,
  sentenceOf,
  venueOf,
  type JoinNote,
  type JoinReading,
  type LeadBallot,
} from './app-join';

const he = APP_JOIN_COPY.he;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Thursday 24 December 2026, 10:00 in Israel (UTC+2). */
const NOW = Date.parse('2026-12-24T08:00:00Z');

const vote = (place: string, votes: readonly number[], id = place): BoothVote => ({
  id,
  title: `הצבעה ב${place}`,
  place,
  endDate: new Date(NOW + 3 * DAY).toISOString(),
  openedAt: new Date(NOW - 5 * HOUR).toISOString(),
  reopenedAt: null,
  options: votes.map((count, index) => ({
    id: `${id}-${index}`,
    label: `option ${index}`,
    createdAt: new Date(NOW - DAY + index).toISOString(),
    votes: count,
  })),
});

const stats = (municipality: string, overallScore: number | null): MunicipalityCivicStats => ({
  municipality,
  kind: 'municipality',
  residents: null,
  platformUsers: 0,
  activeParticipants: 0,
  openTopics: 0,
  engagementScore: null,
  cooperationScore: null,
  satisfactionScore: null,
  overallScore,
});

const lead = (overrides: Partial<LeadBallot> = {}): LeadBallot => ({
  title: 'הקמת פארק שכונתי ברובע ז׳',
  venue: { kind: 'town', name: 'אשדוד' },
  openedAt: new Date(NOW - 5 * HOUR).toISOString(),
  endDate: new Date(NOW + 3 * DAY).toISOString(),
  voters: 25_576,
  ...overrides,
});

/** Every word a notification prints, the score as its digits. */
const printed = (note: JoinNote): string =>
  [
    note.title,
    note.when ?? '',
    ...note.body.map((part) => (part.kind === 'text' ? part.text : String(part.score))),
  ].join(' ');

const scoreOf = (note: JoinNote): number | null =>
  note.body.flatMap((part) => (part.kind === 'score' ? [part.score] : []))[0] ?? null;

describe('the ballot the notifications follow', () => {
  it("is an authority's when one is open, else the Knesset's", () => {
    const knesset = vote(KNESSET_SCOPE, [3, 4]);
    const town = vote('אשדוד', [10, 2, 1]);
    expect(leadOf([knesset, town])?.venue).toEqual({ kind: 'town', name: 'אשדוד' });
    expect(leadOf([knesset])?.venue).toEqual({ kind: 'knesset' });
    expect(leadOf([])).toBeNull();
  });

  it('carries its answers counted, the sum of its options', () => {
    expect(leadOf([vote('אשדוד', [10, 2, 1])])?.voters).toBe(13);
    expect(leadOf([vote('אשדוד', [0, 0])])?.voters).toBe(0);
  });

  it('names the Knesset by its scope and an authority by its code', () => {
    expect(venueOf(KNESSET_SCOPE)).toEqual({ kind: 'knesset' });
    expect(venueOf('חיפה')).toEqual({ kind: 'town', name: 'חיפה' });
  });
});

describe("an authority's score", () => {
  const table = scoreTableOf([stats('אשדוד', 41), stats('חיפה', null)]);

  it('is measured, not measured yet, or not read - three states, never merged', () => {
    expect(scoreReadingOf(table, { kind: 'town', name: 'אשדוד' })).toEqual({
      kind: 'measured',
      score: 41,
    });
    expect(scoreReadingOf(table, { kind: 'town', name: 'חיפה' })).toEqual({ kind: 'unmeasured' });
    expect(scoreReadingOf(table, { kind: 'town', name: 'עכו' })).toEqual({ kind: 'unread' });
    expect(scoreReadingOf(null, { kind: 'town', name: 'אשדוד' })).toEqual({ kind: 'unread' });
    expect(scoreReadingOf(table, { kind: 'knesset' })).toEqual({ kind: 'unread' });
  });

  it('keeps a measured zero a measurement', () => {
    expect(
      scoreReadingOf(scoreTableOf([stats('אשדוד', 0)]), { kind: 'town', name: 'אשדוד' })
    ).toEqual({
      kind: 'measured',
      score: 0,
    });
  });
});

describe('when a ballot closes', () => {
  it('says the hour on its last day, the weekday within the week, the date after', () => {
    expect(closesOn('2026-12-24T16:00:00Z', NOW, 'he')).toBe('18:00');
    expect(closesOn('2026-12-27T10:00:00Z', NOW, 'he')).toBe('יום ראשון');
    expect(closesOn('2026-12-27T10:00:00Z', NOW, 'en')).toBe('Sunday');
    expect(closesOn('2027-01-06T12:00:00Z', NOW, 'he')).toBe('6 בינואר');
    expect(closesOn('2027-01-06T12:00:00Z', NOW, 'en')).toBe('January 6');
  });

  it('is unsaid for a date that cannot be read', () => {
    expect(closesOn('not a date', NOW, 'he')).toBeNull();
  });
});

describe("a ballot's title as a sentence", () => {
  it('keeps its own closing mark, or ends with a full stop', () => {
    expect(sentenceOf('הקמת פארק')).toBe('הקמת פארק.');
    expect(sentenceOf('האם להקים פארק?')).toBe('האם להקים פארק?');
    expect(sentenceOf(' הקמת פארק. ')).toBe('הקמת פארק.');
  });
});

describe("a guest's lock screen", () => {
  const read: JoinReading = {
    lead: lead(),
    scores: scoreTableOf([stats('אשדוד', 41)]),
  };

  it('tells the four notifications in order', () => {
    expect(guestNotes(read, he, 'he', NOW).map((note) => note.kind)).toEqual([
      'opening',
      'counted',
      'rate',
      'score',
    ]);
  });

  it('prints every figure from the reading', () => {
    const [opening, counted, rate, score] = guestNotes(read, he, 'he', NOW);
    expect(opening?.title).toBe('עולה להצבעה באשדוד');
    expect(opening?.body).toEqual([
      { kind: 'text', text: 'הקמת פארק שכונתי ברובע ז׳. ההצבעה פתוחה עד יום ראשון.' },
    ]);
    expect(opening?.when).toBe('לפני 5 שעות');
    expect(printed(counted!)).toContain('25,576 תושבים');
    expect(rate?.title).toBe('איך ייצגה אתכם המועצה?');
    expect(score?.title).toBe('הציון של אשדוד');
    expect(scoreOf(score!)).toBe(41);
  });

  it('agrees the count with its noun, citizens for the Knesset', () => {
    const one = guestNotes({ ...read, lead: lead({ voters: 1 }) }, he, 'he', NOW)[1];
    expect(printed(one!)).toContain('תושב אחד');
    const knesset = guestNotes(
      { ...read, lead: lead({ venue: { kind: 'knesset' }, voters: 120 }) },
      he,
      'he',
      NOW
    );
    expect(printed(knesset[1]!)).toContain('120 אזרחים');
    expect(knesset[0]?.title).toBe('עולה להצבעה בכנסת');
  });

  it('prints a ballot with no answers yet without a count', () => {
    const counted = guestNotes({ ...read, lead: lead({ voters: 0 }) }, he, 'he', NOW)[1];
    expect(counted?.body).toEqual([{ kind: 'text', text: he.notes.counted.unread }]);
  });

  it('prints no figure that was not read', () => {
    const notes = guestNotes({ lead: null, scores: null }, he, 'he', NOW);
    expect(notes).toHaveLength(4);
    for (const note of notes) expect(printed(note)).not.toMatch(/\d/u);
    expect(notes[0]?.when).toBeNull();
  });

  it('never prints a failed score read as not measured yet', () => {
    const failed = guestNotes({ ...read, scores: null }, he, 'he', NOW)[3];
    const unmeasured = guestNotes(
      { ...read, scores: scoreTableOf([stats('אשדוד', null)]) },
      he,
      'he',
      NOW
    )[3];
    expect(failed?.body).toEqual([{ kind: 'text', text: he.notes.score.unread(read.lead!.venue) }]);
    expect(unmeasured?.body).toEqual([{ kind: 'text', text: he.notes.score.unmeasured }]);
    expect(printed(failed!)).not.toContain('טרם');
  });

  it('reads the same in English', () => {
    const [opening, counted, , score] = guestNotes(read, APP_JOIN_COPY.en, 'en', NOW);
    expect(opening?.body[0]).toEqual({
      kind: 'text',
      text: 'הקמת פארק שכונתי ברובע ז׳. Voting is open until Sunday.',
    });
    expect(printed(counted!)).toContain('25,576 residents');
    expect(scoreOf(score!)).toBe(41);
  });
});

describe("a member's lock screen", () => {
  const read: JoinReading = {
    lead: lead(),
    scores: scoreTableOf([stats('חיפה', -12), stats('עכו', null)]),
  };

  it("prints their own authority's score, from their profile and the score table", () => {
    const notes = memberNotes({ municipality: 'חיפה' }, read, he);
    expect(notes.map((note) => note.kind)).toEqual(['score']);
    expect(notes[0]?.title).toBe('הציון של חיפה');
    expect(scoreOf(notes[0]!)).toBe(-12);
    expect(memberNotes({ municipality: 'עכו' }, read, he)[0]?.body).toEqual([
      { kind: 'text', text: he.notes.score.unmeasured },
    ]);
  });

  it('prints nothing a read of theirs does not back', () => {
    expect(memberNotes({ municipality: '' }, read, he)).toEqual([]);
    expect(memberNotes({ municipality: KNESSET_SCOPE }, read, he)).toEqual([]);
    const failed = memberNotes({ municipality: 'חיפה' }, { ...read, scores: null }, he);
    for (const note of failed) expect(printed(note)).not.toMatch(/\d|טרם/u);
  });

  it('greets them by first name, or without one', () => {
    expect(he.member.greeting('נועה')).toBe('שלום, נועה.');
    expect(he.member.greeting('')).toBe('שלום.');
  });
});
