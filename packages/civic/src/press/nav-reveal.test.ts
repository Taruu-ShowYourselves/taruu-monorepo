import { describe, expect, it } from 'vitest';
import { dockRevealed, NAV_REVEAL, NAV_REVEAL_SLACK_PX, navRevealAttr } from './nav-reveal';

const DOCK = 72;

describe('the nav reveal', () => {
  it("names the homepage's sentinels as the site marks them", () => {
    expect(NAV_REVEAL).toEqual({ 'consensus-desk': 'latch', 'locality-desk': 'hold', claim: 'hold' });
    expect(navRevealAttr('consensus-desk')).toBe('');
    expect(navRevealAttr('locality-desk')).toBe('hold');
  });

  it('shows the dock once a section is within the dock and the slack of the top', () => {
    const desk = (top: number) => ({ mode: 'latch' as const, top, bottom: top + 2000 });
    expect(dockRevealed([desk(DOCK + NAV_REVEAL_SLACK_PX + 1)], DOCK)).toBe(false);
    expect(dockRevealed([desk(DOCK + NAV_REVEAL_SLACK_PX)], DOCK)).toBe(true);
    expect(dockRevealed([desk(DOCK - 3)], DOCK)).toBe(true);
  });

  it('keeps a latched section for the rest of the page, and a held one only while under the dock', () => {
    const scrolledPast = { top: -5000, bottom: -3000 };
    expect(dockRevealed([{ mode: 'latch', ...scrolledPast }], DOCK)).toBe(true);
    expect(dockRevealed([{ mode: 'hold', ...scrolledPast }], DOCK)).toBe(false);
    // A held section's foot still within the slack of the dock keeps it.
    expect(dockRevealed([{ mode: 'hold', top: -900, bottom: DOCK - NAV_REVEAL_SLACK_PX }], DOCK)).toBe(
      true
    );
    expect(dockRevealed([], DOCK)).toBe(false);
  });
});
