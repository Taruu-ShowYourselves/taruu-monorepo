/**
 * Effect styles (docs/FIGMA_PRINT.md §6): one per shadow token, and one per
 * viewport where the token's value differs between them.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EffectStyles } from './effects.mts';
import type { RawPage } from './raw.mts';
import type { EffectSpec } from './schema.mts';

const pageAt = (viewport: 'wide' | 'narrow', tokens: Record<string, string>): RawPage => ({ viewport, prints: { design: { tokens }, wire: { tokens } } }) as unknown as RawPage;
const shadow = (blur: number): EffectSpec[] => [{ type: 'DROP_SHADOW', color: { rgba: [0, 0, 0, 0.1] }, offset: [0, 1], radius: blur, spread: 0 }];

describe('effect styles', () => {
  it('share one style for a token alike at both viewports', () => {
    const styles = new EffectStyles([pageAt('wide', { '--np-shadow': '0 1px 2px #0001' }), pageAt('narrow', { '--np-shadow': '0 1px 2px #0001' })]);
    assert.equal(styles.use('--np-shadow', shadow(2), 'wide'), styles.use('--np-shadow', shadow(2), 'narrow'));
    assert.equal(styles.build().length, 1);
  });

  it('give a token that differs by viewport a style at each', () => {
    const styles = new EffectStyles([pageAt('wide', { '--np-shadow': '0 2px 8px #0002' }), pageAt('narrow', { '--np-shadow': '0 1px 2px #0001' })]);
    const wide = styles.use('--np-shadow', shadow(8), 'wide');
    const narrow = styles.use('--np-shadow', shadow(2), 'narrow');
    assert.notEqual(wide, narrow);
    assert.deepEqual(
      styles.build().map((style) => [style.key, style.effects[0]?.radius]),
      [
        ['effect:--np-shadow@narrow', 2],
        ['effect:--np-shadow@wide', 8],
      ]
    );
  });
});
