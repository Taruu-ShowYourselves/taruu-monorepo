/**
 * A spotlight card's facts (docs/HOME_SPOTLIGHT.md §3.2, S2).
 *
 * What breaks if this fails: the card at the centre and the same vote in
 * the cascade print different facts; the server or the first paint prints a
 * time left that was already wrong; a window closing within the day is not
 * said in the accent; or an opening is said as new long after it opened.
 */

import { describe, expect, it } from 'vitest';
import { formatAgo, formatTimeLeft } from '@sync/civic/living-consensus/civic-format';
import { SPOTLIGHT } from '@sync/civic/living-consensus/params';
import { tallyOf } from '@sync/civic/living-consensus/tally';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { SPOTLIGHT_COPY } from '@sync/civic/press/Spotlight.copy';
import type { BoothBox, BoothVote } from './home-bento';
import { cardFactsOf } from './home-spotlight';

const NOW = Date.parse('2026-12-06T12:00:00.000Z');
const HOUR_MS = 3_600_000;
const at = (hours: number) => new Date(NOW + hours * HOUR_MS).toISOString();

const boxOf = (vote: Partial<BoothVote> = {}): BoothBox => {
  const whole: BoothVote = {
    id: '9fbe9d65-f059-4584-a4f6-0754a22d145a',
    title: 'הצללה בתחנות',
    place: 'כנסת ישראל',
    endDate: at(4 * 24),
    openedAt: at(-10 * 24),
    reopenedAt: null,
    options: [
      { id: 'a', label: 'בעד', votes: 7, createdAt: at(-240) },
      { id: 'b', label: 'נגד', votes: 5, createdAt: at(-240) },
    ],
    ...vote,
  };
  return { vote: whole, tally: tallyOf(whole.options) };
};

describe('cardFactsOf (S2)', () => {
  it('prints the same facts for a vote wherever it stands, the centre or the cascade', () => {
    const box = boxOf();
    expect(cardFactsOf(box, NOW, 'he')).toEqual(cardFactsOf({ ...box }, NOW, 'he'));
    expect(cardFactsOf(box, NOW, 'he')).toMatchObject({
      place: 'כנסת ישראל',
      title: 'הצללה בתחנות',
      answers: { value: 12, text: '12' },
    });
  });

  it('prints no clock phrase while the minute clock has not run', () => {
    expect(cardFactsOf(boxOf(), null, 'he').clock).toBeNull();
    expect(cardFactsOf(boxOf({ endDate: at(3) }), null, 'en').clock).toBeNull();
  });

  it('says a window closing within the day as its hours left, in the accent', () => {
    const box = boxOf({ endDate: at(SPOTLIGHT.closingHours - 2) });
    const left = formatTimeLeft(box.vote.endDate, NOW, 'he') ?? '';
    expect(cardFactsOf(box, NOW, 'he').clock).toEqual({
      tone: 'closing',
      phrase: LIVE_TALLY_COPY.he.closes(left),
    });
  });

  it('says a window opened within the day as new, and a closing one as closing first', () => {
    const fresh = boxOf({ openedAt: at(-3) });
    const ago = formatAgo(fresh.vote.openedAt, NOW, 'he') ?? '';
    expect(cardFactsOf(fresh, NOW, 'he').clock).toEqual({
      tone: 'opened',
      phrase: SPOTLIGHT_COPY.he.opened(ago),
    });
    const both = boxOf({ openedAt: at(-3), endDate: at(5) });
    expect(cardFactsOf(both, NOW, 'he').clock?.tone).toBe('closing');
  });

  it('says any other open window by its close, in the plain ink', () => {
    const box = boxOf({ openedAt: at(-(SPOTLIGHT.freshHours + 1)) });
    const left = formatTimeLeft(box.vote.endDate, NOW, 'en') ?? '';
    expect(cardFactsOf(box, NOW, 'en').clock).toEqual({
      tone: 'open',
      phrase: LIVE_TALLY_COPY.en.closes(left),
    });
  });

  it('prints no clock for a window already closed', () => {
    expect(cardFactsOf(boxOf({ endDate: at(-1) }), NOW, 'he').clock).toBeNull();
  });
});
