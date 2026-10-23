/**
 * The live tally's bar says what the count is (docs/LIVE_TALLY.md §2, §3, §6).
 *
 * What breaks if this fails: a closed vote nobody answered reads "no votes
 * yet", as if it could still be answered; a screen reader hears no split, or
 * a split in another order than the bar's; or a bar grows in from zero, a
 * movement no ballot caused.
 */

import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { tallyOf, type TallyOption } from '@sync/civic/living-consensus/tally';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import { DEFAULT_BALLOT_OPTIONS } from '@sync/shared';
import { TallyBar } from '@/components/press/bento/TallyBar';

const ballot = (counts: readonly number[]): TallyOption[] =>
  DEFAULT_BALLOT_OPTIONS.map((label, index) => ({
    id: `option-${index}`,
    label,
    votes: counts[index] ?? 0,
    createdAt: '2026-10-01T00:00:00.000Z',
  }));

const markup = (counts: readonly number[], closed = false) =>
  renderToStaticMarkup(
    createElement(TallyBar, { tally: tallyOf(ballot(counts)), locale: 'he', closed })
  );

describe('TallyBar', () => {
  it('prints an open vote with no answers as none yet, with no split', () => {
    const html = markup([0, 0, 0]);
    expect(html).toContain(`aria-label="${LIVE_TALLY_COPY.he.noVotes}"`);
    expect(html).not.toContain('%');
  });

  it("prints a closed vote with no answers in the record's words", () => {
    const html = markup([0, 0, 0], true);
    expect(html).toContain(`aria-label="${RECORD_COPY.he.states.unanswered}"`);
    expect(html).not.toContain(LIVE_TALLY_COPY.he.noVotes);
  });

  it('names every option and its whole percent for a screen reader, in authoring order', () => {
    const html = markup([1, 1, 1]);
    const parts = DEFAULT_BALLOT_OPTIONS.map((label, index) =>
      LIVE_TALLY_COPY.he.part(label, [34, 33, 33][index] ?? 0)
    );
    expect(html).toContain(parts.join(', '));
  });

  it('prints each segment at its share on first paint, never grown in from zero', () => {
    const widths = [...markup([2, 1, 1]).matchAll(/style="width:([\d.]+)%"/g)].map(
      (match) => match[1]
    );
    expect(widths).toEqual(['50', '25', '25']);
  });
});
