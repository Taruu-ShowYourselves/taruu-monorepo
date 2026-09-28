import { describe, expect, it } from 'vitest';
import { sizeAtStep, typeScale, typography } from './typography';

describe('the type scale', () => {
  it('holds every size in the px table, to a tenth', () => {
    for (const [name, step] of Object.entries(typeScale.steps)) {
      const size = typography.sizes[name as keyof typeof typography.sizes];
      expect(Math.abs(sizeAtStep(step) - size)).toBeLessThan(0.1);
    }
  });

  it('is one rule at any base', () => {
    expect(sizeAtStep(3, 32)).toBeCloseTo(32 * typeScale.ratio ** 3, 6);
  });
});
