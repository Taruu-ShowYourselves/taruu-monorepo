import { describe, expect, it } from 'vitest';
import { resolvePilotResidence } from './residence';

describe('pilot residence', () => {
  it('takes the town the reader confirmed, and flags a position that disagrees', () => {
    expect(resolvePilotResidence('חיפה', 'נשר', 'עכו')).toEqual({
      resolved: 'חיפה',
      resolution: 'manual',
      mismatch: true,
    });
    expect(resolvePilotResidence('חיפה', 'חיפה', null).mismatch).toBe(false);
  });

  it('falls back to the profile, never to the position', () => {
    expect(resolvePilotResidence(null, 'נשר', 'עכו')).toEqual({
      resolved: 'עכו',
      resolution: 'profile',
      mismatch: false,
    });
  });

  it('resolves nothing from a position alone', () => {
    expect(resolvePilotResidence(null, 'נשר', null)).toEqual({
      resolved: null,
      resolution: 'none',
      mismatch: false,
    });
  });
});
