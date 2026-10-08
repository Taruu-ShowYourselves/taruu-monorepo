/**
 * A signed score keeps its sign before its digits in a Hebrew line.
 *
 * What breaks if this fails: a Hebrew page prints "-100" as "100-" and "+12"
 * as "12+", so a reader sees the score's direction backwards.
 */

import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ScoreText } from '@/components/uikit/score-text';

const markup = (score: number | null) => renderToStaticMarkup(createElement(ScoreText, { score }));

describe('ScoreText', () => {
  it('isolates the signed run, so its direction comes from its own content', () => {
    expect(markup(-100)).toBe('<bdi>-100</bdi>');
    expect(markup(12)).toBe('<bdi>+12</bdi>');
    expect(markup(0)).toBe('<bdi>0</bdi>');
  });

  it('prints the unmeasured dash, never a zero', () => {
    expect(markup(null)).toBe('<bdi>-</bdi>');
  });
});
