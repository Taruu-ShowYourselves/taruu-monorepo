import { describe, expect, it } from 'vitest';
import { CIVIC_CATEGORIES } from '@sync/shared';
import { FAMILIES } from '@sync/design-tokens/uxy/policy';
import { CATEGORY_FAMILY, familyBreaks, familyOf } from './category-series';

describe('the hue family each heard-topic category wears', () => {
  it('passes its own load-time rules', () => {
    expect(familyBreaks()).toEqual([]);
  });

  it('follows the canvas token sheet’s topic table and leaves the rest neutral', () => {
    expect(CATEGORY_FAMILY).toEqual({
      safety: 'red',
      infrastructure: 'blue',
      governance: 'purple',
      sanitation: 'teal',
      traffic: 'amber',
      education: 'magenta',
      green_space: 'green',
      housing: 'brown',
    });
    expect(familyOf('budget')).toBeNull();
    expect(familyOf('culture')).toBeNull();
    expect(familyOf('other')).toBeNull();
    expect(familyOf('housing')).toBe('brown');
  });

  it('answers every category in the taxonomy with a family Uxy has, or none', () => {
    for (const category of CIVIC_CATEGORIES) {
      const family = familyOf(category);
      expect(family === null || FAMILIES.includes(family)).toBe(true);
    }
  });

  it('reports a table that repeats a family, invents a category or names an unknown family', () => {
    expect(familyBreaks({ ...CATEGORY_FAMILY, housing: 'red' })).toEqual([
      'family red is worn by more than one category',
    ]);
    expect(familyBreaks({ ...CATEGORY_FAMILY, parking: 'vote' })).toEqual([
      'category parking is not in CIVIC_CATEGORIES',
    ]);
    expect(familyBreaks({ ...CATEGORY_FAMILY, budget: 'cyan' })).toEqual([
      'category budget wears cyan, which is not in FAMILIES',
    ]);
  });
});
