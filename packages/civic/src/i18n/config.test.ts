/**
 * Locale paths (`config.ts`).
 *
 * What breaks if this fails: a link names a host instead of a page
 * ('//votes/x' resolves to https://votes/x), lands in the other edition, or
 * an anchor resolves against whatever page the reader is on.
 */

import { describe, expect, it } from 'vitest';
import { navHref } from './config';

describe('navHref', () => {
  it('roots a route segment in its locale', () => {
    expect(navHref('he', 'votes')).toBe('/votes');
    expect(navHref('en', 'government/x')).toBe('/en/government/x');
  });

  it('reads a segment written rooted as the same route, never as a host', () => {
    expect(navHref('he', '/votes/x')).toBe('/votes/x');
    expect(navHref('en', '//votes/x')).toBe('/en/votes/x');
  });

  it('keeps an anchor on the locale home', () => {
    expect(navHref('he', '#live')).toBe('/#live');
    expect(navHref('en', '#live')).toBe('/en#live');
  });
});
