import { describe, expect, it } from 'vitest';
import { captureTimeOf, inputLatency, rateWindow, spanWindow } from './print-metrics';

describe('print metrics', () => {
  it('counts events per second over the trailing window', () => {
    const window = rateWindow(1000);
    for (let at = 0; at < 1000; at += 20) window.tick(at);
    expect(window.rate(999)).toBe(50);
    expect(window.rate(1500)).toBe(24); // 520…980
  });

  it('measures an input to the first frame captured after it', () => {
    const latency = inputLatency(8);
    latency.input(100);
    latency.input(105); // same burst: the first input is the one measured
    latency.printed(90, 110); // captured before the input: not it
    expect(latency.median()).toBeNull();
    latency.printed(101, 140);
    expect(latency.median()).toBe(40);
    latency.input(200);
    latency.printed(210, 220);
    expect(latency.median()).toBe(30);
  });

  it('keeps the median of the most recent spans', () => {
    const spans = spanWindow(3);
    expect(spans.median()).toBeNull();
    [500, 40, 60, 50].forEach(spans.add);
    expect(spans.median()).toBe(50);
  });

  it('trusts a capture stamp only on the page clock', () => {
    expect(captureTimeOf(990, 1000, 16, 1000)).toEqual({ at: 990, source: 'capture' });
    expect(captureTimeOf(5e9, 1000, 16, 1000)).toEqual({ at: 984, source: 'arrival' });
    expect(captureTimeOf(null, 1000, 16, 1000)).toEqual({ at: 984, source: 'arrival' });
  });
});
