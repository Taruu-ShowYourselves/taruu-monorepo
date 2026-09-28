import { describe, expect, it } from 'vitest';
import type { CivicBallot } from './ballot';
import { composeQueue } from './civic-votes';
import { composeNotices, forwardNotice, holdNotices, whatsappHref, type NoticeWords } from './notice';
import { localePrefix, type Locale } from '../i18n/config';
import { CIVIC_VOTES } from './params';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 8, 28, 9);
const SITE = 'https://taruu.co.il';

/** The section's route, as CivicVotesClient builds it. */
const at = (locale: Locale) => ({
  now: NOW,
  locale,
  site: SITE,
  topicHref: (voteId: string) => `${localePrefix(locale)}/votes/${voteId}`,
});

const ballot = (id: string, heat: number, closesIn = 30 * HOUR): CivicBallot => ({
  vote: {
    id,
    title: `נושא ${id}`,
    municipality: 'רעננה',
    category: null,
    heat,
    participants: 0,
    endDate: new Date(NOW + closesIn).toISOString(),
  },
  openedAt: null,
  summary: null,
  options: [
    { id: `${id}-a`, label: 'בעד' },
    { id: `${id}-b`, label: 'נגד' },
    { id: `${id}-c`, label: 'נמנע' },
  ],
  source: null,
});

const words: NoticeWords = {
  byline: (town) => `שאלה לתושבי ${town}`,
  closes: (left, at) => `נסגרת ${left} (${at})`,
  invite: 'עונים כאן:',
};

describe('composeNotices', () => {
  it("pins the head of the day's queue, in its order", () => {
    const ballots = Array.from({ length: 20 }, (_, index) => ballot(`t${index}`, index));
    const { notices, total } = composeNotices(ballots, NOW);
    expect(notices).toHaveLength(CIVIC_VOTES.noticeboard.notices);
    expect(notices.map((b) => b.vote.id)).toEqual(
      composeQueue(ballots, NOW)
        .queue.slice(0, CIVIC_VOTES.noticeboard.notices)
        .map((b) => b.vote.id)
    );
    expect(total).toBe(20);
  });
});

describe('holdNotices', () => {
  const a = ballot('a', 1);
  const b = ballot('b', 2, HOUR);
  const c = ballot('c', 3);

  it('keeps the places while the resident is inside the board', () => {
    expect(holdNotices([a, b], [c, a], NOW, true)).toEqual([a, b]);
  });

  it('lets a notice that closed leave, even then', () => {
    expect(holdNotices([a, b], [c, a], NOW + 2 * HOUR, true)).toEqual([a]);
  });

  it('takes the fresh order once the resident is out', () => {
    expect(holdNotices([a, b], [c, a], NOW, false)).toEqual([c, a]);
  });
});

describe('forwardNotice', () => {
  it('says the question, whose it is, when it closes in words and as a date, and links its page', () => {
    const notice = forwardNotice(ballot('x1', 5), at('he'), words);
    expect(notice).not.toBeNull();
    const lines = notice?.text.split('\n') ?? [];
    expect(lines[0]).toBe('נושא x1');
    expect(lines[1]).toBe('שאלה לתושבי רעננה');
    expect(lines[2]).toMatch(/^נסגרת בעוד 30 שעות \(.*2026.*\)$/);
    expect(lines[3]).toBe('עונים כאן:');
    expect(notice?.title).toBe('נושא x1');
    expect(notice?.url).toBe(`${SITE}/votes/x1`);
  });

  it('writes the date on the civic clock, whatever the device zone', () => {
    const notice = forwardNotice(ballot('x2', 5, 10 * HOUR), at('en'), words);
    // NOW + 10 h = 19:00 UTC = 22:00 in Jerusalem (IDT, UTC+3).
    expect(notice?.text).toMatch(/10:00\s?PM/);
  });

  it("links the English page under the locale's prefix", () => {
    const notice = forwardNotice(ballot('x3', 5), at('en'), words);
    expect(notice?.url).toBe(`${SITE}/en/votes/x3`);
  });

  it('carries no option, count or stance, and does not change with them', () => {
    const plain = ballot('x4', 5);
    const counted: CivicBallot = {
      ...plain,
      vote: { ...plain.vote, participants: 812 },
      options: [...plain.options].reverse(),
      source: { comments: 40, reactions: 300, posts: 2, url: null, observedAt: new Date(NOW).toISOString() },
    };
    const context = at('he');
    const a = forwardNotice(plain, context, words);
    const b = forwardNotice(counted, context, words);
    expect(b).toEqual(a);
    for (const option of plain.options) expect(a?.text).not.toContain(option.label);
    expect(a?.text).not.toMatch(/812|300|40\b/);
  });

  it('is null once the topic has closed - a closed question is never sent on as open', () => {
    expect(
      forwardNotice(ballot('x5', 5, HOUR), { ...at('he'), now: NOW + 2 * HOUR }, words)
    ).toBeNull();
  });
});

describe('whatsappHref', () => {
  it('sends the message and its link once, spaces as %20', () => {
    const notice = forwardNotice(ballot('x6', 5), at('he'), words);
    if (!notice) throw new Error('expected a notice');
    const href = whatsappHref(notice);
    expect(href.startsWith('https://wa.me/?text=')).toBe(true);
    expect(href).not.toContain('+');
    const text = decodeURIComponent(href.slice('https://wa.me/?text='.length));
    expect(text).toBe(`${notice.text}\n${notice.url}`);
    expect(text.split(notice.url)).toHaveLength(2);
  });
});
