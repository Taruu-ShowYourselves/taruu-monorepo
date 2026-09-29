import { press } from '@sync/design-tokens';
import { describe, expect, it } from 'vitest';
import { PRESS_INKS } from './press';

describe('the press inks the browser tests read', () => {
  it('are the press palette', () => {
    expect(PRESS_INKS).toEqual({
      paper: press.colors.paper,
      ink: press.colors.ink,
      red: press.colors.red,
    });
  });
});
