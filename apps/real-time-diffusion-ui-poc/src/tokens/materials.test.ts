import { press } from '@sync/design-tokens';
import { describe, expect, it } from 'vitest';
import { glyphInk, inkPaper, paperInk, printPalette, rendererStyle } from './materials';

describe('the ink paper', () => {
  it('prints on the paper row’s dark twin under every look, its glyphs in the paper', () => {
    expect(inkPaper('ink')).toBe(true);
    expect(inkPaper('paper-2')).toBe(false);
    expect(rendererStyle('ink')).toBe('letterpress-dark');
    expect(rendererStyle('ink', 'riso')).toBe('letterpress-dark');
    expect(rendererStyle('paper-2', 'riso')).toBe('riso-look');
    expect(glyphInk('ink')).toBe('paper');
    expect(glyphInk('paper')).toBe('ink');
    expect(printPalette('ink')).toEqual({
      paper: press.colors.ink,
      ink: press.colors.paper,
      spots: [press.colors['red-dark']],
    });
    expect(printPalette('paper').paper).toBe(press.colors.paper);
  });

  it('prints the site’s paper as the glyph ink inside a knockout, bare elsewhere', () => {
    expect(paperInk('ink')).toBe('glyph');
    expect(paperInk('receipt')).toBe('bare');
  });
});
