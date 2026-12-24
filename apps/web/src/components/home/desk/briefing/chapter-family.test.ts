import { describe, expect, it } from 'vitest';
import { FAMILIES } from '@sync/design-tokens/uxy/policy';
import { CHAPTER_FAMILY, chapterVars } from './chapter-family';
import { CHAPTER_ORDER } from './chapters';

describe("the chapters' colours", () => {
  it('give every chapter a family of its own, the in-brief chapter the opening’s', () => {
    const families = CHAPTER_ORDER.map((kind) => CHAPTER_FAMILY[kind]);
    expect(new Set(families).size).toBe(CHAPTER_ORDER.length);
    expect(CHAPTER_FAMILY.brief).toBe('opening');
    families
      .filter((family) => family !== 'opening')
      .forEach((family) => {
        expect(FAMILIES).toContain(family);
      });
  });

  it('follow the sheet’s chapter table', () => {
    expect(CHAPTER_FAMILY).toEqual({
      brief: 'opening',
      history: 'amber',
      impact: 'red',
      proposers: 'purple',
      gap: 'blue',
      live: 'magenta',
      map: 'teal',
    });
  });

  it('draw a closed tab in the text band with white words, the open tab and folder in the tint', () => {
    expect(chapterVars('gap')).toEqual({
      '--fill': 'var(--uxy-color-family-blue-text)',
      '--on': 'var(--uxy-color-surface-raised)',
      '--tint': 'var(--uxy-color-family-blue-tint)',
      '--mark': 'var(--uxy-color-family-blue-text)',
    });
    expect(chapterVars('brief')).toEqual({
      '--fill': 'var(--uxy-color-neutral-night)',
      '--on': 'var(--uxy-color-surface-raised)',
      '--tint': 'var(--uxy-color-surface-well)',
      '--mark': 'var(--uxy-color-text-primary)',
    });
  });
});
