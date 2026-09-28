import { describe, expect, it } from 'vitest';
import { openingChoice, parsePendingChoice } from './openingChoice';

const base = {
  voteId: 'vote-1',
  optionIds: ['for', 'against', 'abstain'],
  explicit: null,
  pending: null,
  query: null,
} as const;

describe('openingChoice', () => {
  it('opens on the option just pressed, over a choice kept from an earlier visit', () => {
    expect(
      openingChoice({ ...base, explicit: 'against', pending: { voteId: 'vote-1', optionId: 'for' } })
    ).toBe('against');
  });

  it('opens on the option just pressed, over a deep link', () => {
    expect(openingChoice({ ...base, explicit: 'against', query: 'for' })).toBe('against');
  });

  it('restores the kept choice after a round-trip when nothing was pressed', () => {
    expect(
      openingChoice({ ...base, pending: { voteId: 'vote-1', optionId: 'abstain' }, query: 'for' })
    ).toBe('abstain');
  });

  it('ignores a choice kept for another ballot', () => {
    expect(openingChoice({ ...base, pending: { voteId: 'vote-2', optionId: 'for' } })).toBeNull();
  });

  it('falls back to the deep link', () => {
    expect(openingChoice({ ...base, query: 'for' })).toBe('for');
  });

  it("never opens on an option that is not this ballot's", () => {
    expect(
      openingChoice({
        ...base,
        explicit: 'elsewhere',
        pending: { voteId: 'vote-1', optionId: 'gone' },
        query: 'against',
      })
    ).toBe('against');
    expect(openingChoice({ ...base, explicit: 'elsewhere' })).toBeNull();
  });
});

describe('parsePendingChoice', () => {
  it('reads a stored choice', () => {
    expect(parsePendingChoice('{"voteId":"v","optionId":"o"}')).toEqual({
      voteId: 'v',
      optionId: 'o',
    });
  });

  it('drops nothing, malformed JSON and non-objects', () => {
    for (const raw of [null, '', '{', 'null', '42', '"x"']) {
      expect(parsePendingChoice(raw)).toBeNull();
    }
  });

  it('keeps only string fields', () => {
    expect(parsePendingChoice('{"voteId":7,"optionId":"o"}')).toEqual({
      voteId: undefined,
      optionId: 'o',
    });
  });
});
