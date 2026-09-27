import { describe, expect, it } from 'vitest';
import { debugMetricsLine } from './debug';

describe('debugMetricsLine', () => {
  it('reads out draw cost, event rate and scene age', () => {
    const line = debugMetricsLine(
      120_000,
      { frames: 600, drawMsAvg: 1.234, drawMsMax: 9.87 },
      { status: 'live', events: 30, since: 0, lastEventAt: 115_000 },
      { reads: 3, failures: 1, lastSuccessAt: 90_000 }
    );
    expect(line).toBe(
      [
        'draw 1.2ms avg · 9.9ms max · 600 frames',
        'live live · 15.0 events/min · last 5s ago',
        'scene read 30s ago · 3 reads · 1 failed',
      ].join('\n')
    );
  });

  it('says what it does not know', () => {
    expect(debugMetricsLine(0, undefined, null, null)).toBe('draw n/a\nlive off');
    expect(
      debugMetricsLine(
        1000,
        undefined,
        { status: 'connecting', events: 0, since: 1000, lastEventAt: 0 },
        null
      )
    ).toContain('last never');
  });
});
