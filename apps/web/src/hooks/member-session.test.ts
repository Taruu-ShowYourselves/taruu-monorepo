import { describe, expect, it } from 'vitest';
import type { UserProfile } from '@sync/shared';
import { memberOf, memberSessionOf } from './member-session';

const user = { id: 'u1' } as UserProfile;
const facts = { hydrated: true, isLoading: false, isAuthenticated: true, user };

describe('who an island speaks to', () => {
  it('is pending before hydration and while the session loads, whatever the store remembers', () => {
    expect(memberSessionOf({ ...facts, hydrated: false })).toEqual({ state: 'pending' });
    expect(memberSessionOf({ ...facts, isLoading: true })).toEqual({ state: 'pending' });
    expect(memberOf(memberSessionOf({ ...facts, hydrated: false }))).toBeNull();
  });

  it('is the member once the session has landed, and a guest without one', () => {
    expect(memberSessionOf(facts)).toEqual({ state: 'member', user });
    expect(memberSessionOf({ ...facts, isAuthenticated: false })).toEqual({ state: 'guest' });
    expect(memberSessionOf({ ...facts, user: null })).toEqual({ state: 'guest' });
    expect(memberOf(memberSessionOf(facts))).toBe(user);
  });
});
