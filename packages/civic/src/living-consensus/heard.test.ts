import { describe, expect, it } from 'vitest';
import { HEARD_TOPIC_COLUMNS, isPrintableSummary, toHeardTopic, type HeardTopicRow } from './heard';

const TOWNS = new Map([['il-500200316', 'אופקים']]);
const townOf = (slug: string) => TOWNS.get(slug) ?? null;

const row = (over: Partial<HeardTopicRow> = {}): HeardTopicRow => ({
  id: 't1',
  municipality_slug: 'il-500200316',
  title_he: 'חניה ליד בית הספר',
  summary: 'תושבים מדווחים על מחסור בחניה בשעות הבוקר.',
  category: 'traffic',
  urgency: 0.9,
  comments_count: 40,
  reactions: { like: 30, love: 2 },
  created_at: '2026-10-07T21:28:18Z',
  ...over,
});

describe('a heard topic', () => {
  it('projects a row to what the site prints, in the town the site names', () => {
    expect(toHeardTopic(row(), townOf)).toEqual({
      id: 't1',
      title: 'חניה ליד בית הספר',
      summary: 'תושבים מדווחים על מחסור בחניה בשעות הבוקר.',
      town: 'אופקים',
      category: 'traffic',
      urgency: 0.9,
      comments: 40,
      reactions: 32,
      heardAt: '2026-10-07T21:28:18Z',
    });
  });

  it('never selects the quoted posts or the source links', () => {
    expect(HEARD_TOPIC_COLUMNS).not.toMatch(/evidence_excerpt|source_post_url|source_group_url/);
    // The run's counts, shared by every topic it found, are not a topic's own.
    expect(HEARD_TOPIC_COLUMNS).not.toMatch(/sample_size|discussion_count/);
  });

  it('leaves out a topic whose town the site cannot name, or that has no title', () => {
    expect(toHeardTopic(row({ municipality_slug: 'il-1' }), townOf)).toBeNull();
    expect(toHeardTopic(row({ title_he: '  ' }), townOf)).toBeNull();
  });

  it('drops a summary that carries a contact detail, whole', () => {
    for (const leak of [
      'פנו אל dana.k@gmail.com לפרטים',
      'התקשרו 052-1234567',
      'ראו www.example.org',
      'כפי שכתב @yossi_cohen',
    ]) {
      expect(isPrintableSummary(leak)).toBe(false);
      expect(toHeardTopic(row({ summary: leak }), townOf)?.summary).toBeNull();
    }
  });

  it('keeps a category only from the shared list, and counts never below zero', () => {
    const topic = toHeardTopic(
      row({ category: 'gossip', comments_count: null, reactions: null }),
      townOf
    );
    expect(topic?.category).toBeNull();
    expect(topic?.comments).toBe(0);
    expect(topic?.reactions).toBe(0);
  });
});
