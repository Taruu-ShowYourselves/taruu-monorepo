import { describe, expect, it } from 'vitest';
import {
  APP_CALL_SPAN,
  markerSelector,
  NO_MARKERS,
  placeOf,
  showsBetween,
  type MarkerPlace,
} from './between-markers';
import { initialsOf } from '@/components/press/Masthead/navParts';
import { returnTargetOf, signInHrefOf } from './sign-in-return';

describe('a census marker against the viewport', () => {
  it('is within while it reaches both above the foot and below the head', () => {
    expect(placeOf({ up: true, down: true })).toBe('within');
  });

  it('is above once nothing of it is below the head, below while nothing is above the foot', () => {
    expect(placeOf({ up: true, down: false })).toBe('above');
    expect(placeOf({ up: false, down: true })).toBe('below');
  });
});

describe('the floating app call shows between its two markers', () => {
  const places: readonly (MarkerPlace | null)[] = [null, 'above', 'within', 'below'];
  const cases = places.flatMap((after) => places.map((until) => ({ after, until })));

  it('after the desk and before the join section, and only then', () => {
    const shown = cases.filter((span) => showsBetween(span));
    expect(shown).toEqual([
      { after: null, until: 'below' },
      { after: 'above', until: null },
      { after: 'above', until: 'below' },
    ]);
  });

  it('never with neither marker on the page', () => {
    expect(showsBetween(NO_MARKERS)).toBe(false);
  });

  it('bounds itself by the desk and the join section, by their census names', () => {
    expect(APP_CALL_SPAN).toEqual({ after: 'opening', until: 'join' });
    expect(markerSelector('join')).toBe('[data-section="join"]');
  });
});

describe('signing in from the chrome comes back to the page', () => {
  it('returns to the page in view, its query kept', () => {
    expect(returnTargetOf('he', '/', '')).toBe('/');
    expect(returnTargetOf('en', '/en', '?demo=1')).toBe('/en?demo=1');
  });

  it('falls back to the locale home for anything that is not a same-origin path', () => {
    expect(returnTargetOf('he', '//evil.example')).toBe('/');
    expect(returnTargetOf('en', '/\\evil.example')).toBe('/en');
  });

  it('carries the target to the sign-in page without script', () => {
    expect(signInHrefOf('he', '/?demo=1')).toBe('/sign-in?redirect=%2F%3Fdemo%3D1');
    expect(signInHrefOf('en', '/en')).toBe('/en/sign-in?redirect=%2Fen');
  });
});

describe('a member without a photo shows their initials', () => {
  it('takes the first letter of each name', () => {
    expect(initialsOf('נועה', 'כהן')).toBe('נכ');
    expect(initialsOf(' Noa ', undefined)).toBe('N');
  });

  it('falls back to a mark when the profile has no name', () => {
    expect(initialsOf('', '  ')).toBe('●');
    expect(initialsOf(undefined, undefined)).toBe('●');
  });
});
