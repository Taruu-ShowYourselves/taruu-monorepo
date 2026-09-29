import { press } from '@sync/design-tokens';
import { describe, expect, it } from 'vitest';
import { PRESS_INKS, PRESS_SNAP_MS } from './press';

describe('the press inks the browser tests read', () => {
  it('are the press palette', () => {
    expect(PRESS_INKS).toEqual({
      paper: press.colors.paper,
      ink: press.colors.ink,
      red: press.colors.red,
      shade: press.colors.shade,
    });
    expect(PRESS_SNAP_MS).toBe(press.motion.durationSnapMs);
  });
});
