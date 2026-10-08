import { describe, expect, it } from 'vitest';
import type { Ledger } from '../living-consensus/ledger';
import type { HeardTopic } from '../living-consensus/heard';
import { tickerLinesOf } from './ticker';

const topic = (id: string, town: string, title: string): HeardTopic => ({
  id,
  title,
  summary: null,
  town,
  category: null,
  urgency: null,
  comments: 0,
  reactions: 0,
  heardAt: '2026-10-07T09:00:00.000Z',
});

const reading = (votesOpen: number, dispatch: readonly HeardTopic[]): Ledger => ({
  at: '2026-10-08T03:00:00.000Z',
  readout: {
    heardWeek: 312,
    heardAll: 2480,
    townsWeek: 41,
    votesOpen,
    votesClosed: 2452,
    knessetItems: 58,
    sourcesWatched: 7741,
  },
  towns: [],
  dispatch,
});

describe('tickerLinesOf', () => {
  it('runs the figures of one reading, the newest topics heard set between them', () => {
    const lines = tickerLinesOf(
      reading(0, [topic('a', 'רעננה', 'נגישות לחוף'), topic('b', 'חדרה', 'מעבר חצייה')]),
      'he'
    );
    expect(lines).toEqual([
      'אין כרגע הצבעה פתוחה',
      'נשמע ברעננה: נגישות לחוף',
      '312 נושאים נשמעו השבוע',
      'נשמע בחדרה: מעבר חצייה',
      '41 ערים נשמעו השבוע',
      '2,452 הצבעות נסגרו',
      '7,741 קבוצות ציבוריות במעקב',
    ]);
  });

  it('says how many are open when any are, and runs no topic it was not given', () => {
    const lines = tickerLinesOf(reading(3, []), 'en');
    expect(lines[0]).toBe('3 votes open now');
    expect(lines).toHaveLength(5);
  });

  it('runs at most the topics its param allows', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) => topic(id, 'Haifa', id));
    expect(tickerLinesOf(reading(0, many), 'en').filter((line) => line.startsWith('Heard in'))).toHaveLength(3);
  });
});
