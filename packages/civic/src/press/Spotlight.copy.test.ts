/**
 * The spotlight's head (docs/HOME_SPOTLIGHT.md §4): a count the record
 * vouches for prints as a figure, none is said in words, and an unread
 * count prints no figure at all.
 */

import { describe, expect, it } from 'vitest';
import { countOf } from '../living-consensus/civic-format';
import { SPOTLIGHT_COPY } from './Spotlight.copy';

describe('the spotlight head', () => {
  it('says none in words, never a bare 0', () => {
    for (const locale of ['he', 'en'] as const) {
      const head = SPOTLIGHT_COPY[locale].heading(countOf(0, locale));
      expect(head).not.toMatch(/\d/);
    }
  });

  it('prints a count of several as its figure', () => {
    expect(SPOTLIGHT_COPY.he.heading(countOf(166, 'he'))).toContain('166');
    expect(SPOTLIGHT_COPY.en.heading(countOf(166, 'en'))).toContain('166');
  });

  it('prints no figure while the record cannot vouch for one', () => {
    for (const locale of ['he', 'en'] as const) {
      expect(SPOTLIGHT_COPY[locale].heading(null)).not.toMatch(/\d/);
    }
  });
});
