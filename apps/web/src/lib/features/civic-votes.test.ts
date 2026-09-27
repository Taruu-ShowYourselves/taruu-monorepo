import { afterEach, describe, expect, it } from 'vitest';
import { civicVotesVariant } from './civic-votes';

const original = { ...process.env };

describe('civicVotesVariant', () => {
  afterEach(() => {
    process.env = { ...original };
  });

  it('is off unless the Living Consensus gate is on and the variant is known', () => {
    process.env.LIVING_CONSENSUS_ENABLED = 'true';
    process.env.CIVIC_VOTES_VARIANT = 'next';
    expect(civicVotesVariant()).toBe('next');
    process.env.CIVIC_VOTES_VARIANT = 'nope';
    expect(civicVotesVariant()).toBeNull();
    process.env.CIVIC_VOTES_VARIANT = 'next';
    process.env.LIVING_CONSENSUS_ENABLED = 'false';
    expect(civicVotesVariant()).toBeNull();
  });
});
