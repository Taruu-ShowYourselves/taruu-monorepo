import { describe, expect, it } from 'vitest';
import { LAUNCH_AT, hasLaunched, wordsAt, type LaunchWords } from './launch';

interface Words {
  readonly lead: string;
  readonly cta: string;
}

const COPY: LaunchWords<Words> = {
  lead: 'The first vote opens on 04.08.26.',
  cta: 'Join the founders group',
  live: { lead: 'Voting opened on 04.08.26.' },
};

describe('the launch', () => {
  it('turns at the launch moment, not a millisecond before', () => {
    expect(hasLaunched(LAUNCH_AT - 1)).toBe(false);
    expect(hasLaunched(LAUNCH_AT)).toBe(true);
  });

  it('reads the pre-launch words before it', () => {
    expect(wordsAt(COPY, LAUNCH_AT - 1).lead).toBe('The first vote opens on 04.08.26.');
  });

  it('lays the live words over them from it, and keeps the words that do not turn', () => {
    const words = wordsAt(COPY, LAUNCH_AT);
    expect(words.lead).toBe('Voting opened on 04.08.26.');
    expect(words.cta).toBe('Join the founders group');
  });

  it('hands back the record alone, without its live words', () => {
    expect('live' in wordsAt(COPY, LAUNCH_AT)).toBe(false);
    expect('live' in wordsAt(COPY, LAUNCH_AT - 1)).toBe(false);
  });
});
