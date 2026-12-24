import { describe, expect, it } from 'vitest';
import { OPENING_HERO_COPY, stressRuns, wordsOf } from './OpeningHero.copy';
import { emphasisParts, OPENING_COPY, plainOf } from './thesisBeats';

describe('the hero names its bold runs without writing the standfirst twice', () => {
  it('marks each run it finds, once, in place', () => {
    expect(stressRuns('a b c b', ['b', 'c'])).toBe('a *b* *c* b');
  });

  it('leaves out a run the sentence no longer holds, keeping every word', () => {
    expect(stressRuns('a rewritten line', ['gone', 'line'])).toBe('a rewritten *line*');
    expect(stressRuns('nothing', [''])).toBe('nothing');
  });

  it.each(['he', 'en'] as const)('prints the paper standfirst, word for word (%s)', (locale) => {
    const { lead } = OPENING_HERO_COPY[locale];
    expect(plainOf(lead)).toBe(OPENING_COPY[locale].standfirst);
    expect(emphasisParts(lead).filter((part) => part.stressed)).toHaveLength(3);
  });
});

describe('a fitted headline measures its words', () => {
  it('splits at the spaces a line breaks at, drops the stress marks, keeps each run once', () => {
    expect(wordsOf('to do *a democracy* a.')).toEqual(['to', 'do', 'a', 'democracy', 'a.']);
    expect(wordsOf(' spaced\tout\n ')).toEqual(['spaced', 'out']);
  });

  it('holds words joined by a no-break space as one run', () => {
    expect(wordsOf('keep\u00a0these together\u202fnow')).toEqual([
      'keep\u00a0these',
      'together\u202fnow',
    ]);
  });

  it('measures the canvas headline by its runs: its middle line held whole', () => {
    expect(wordsOf(OPENING_HERO_COPY.he.headline)).toEqual([
      'אנחנו',
      'כאן',
      'כדי\u00a0לעשות',
      'דמוקרטיה.',
    ]);
  });
});
