import { afterEach, describe, expect, it } from 'vitest';
import { isLivingConsensusEnabled, isLivingConsensusLiveEnabled } from './living-consensus';

const original = {
  field: process.env.LIVING_CONSENSUS_ENABLED,
  live: process.env.LIVING_CONSENSUS_LIVE,
};

afterEach(() => {
  const restore = (name: string, value: string | undefined) => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  };
  restore('LIVING_CONSENSUS_ENABLED', original.field);
  restore('LIVING_CONSENSUS_LIVE', original.live);
});

describe('isLivingConsensusEnabled', () => {
  it('is off when unset - the existing desk ships unchanged', () => {
    delete process.env.LIVING_CONSENSUS_ENABLED;
    expect(isLivingConsensusEnabled()).toBe(false);
  });

  it('is on only for exactly "true"', () => {
    for (const value of ['1', 'yes', 'TRUE', ' true', 'false']) {
      process.env.LIVING_CONSENSUS_ENABLED = value;
      expect(isLivingConsensusEnabled()).toBe(false);
    }
    process.env.LIVING_CONSENSUS_ENABLED = 'true';
    expect(isLivingConsensusEnabled()).toBe(true);
  });
});

describe('isLivingConsensusLiveEnabled', () => {
  it('needs its own gate and the field gate', () => {
    process.env.LIVING_CONSENSUS_LIVE = 'true';
    delete process.env.LIVING_CONSENSUS_ENABLED;
    expect(isLivingConsensusLiveEnabled()).toBe(false);
    process.env.LIVING_CONSENSUS_ENABLED = 'true';
    expect(isLivingConsensusLiveEnabled()).toBe(true);
    delete process.env.LIVING_CONSENSUS_LIVE;
    expect(isLivingConsensusLiveEnabled()).toBe(false);
  });
});
