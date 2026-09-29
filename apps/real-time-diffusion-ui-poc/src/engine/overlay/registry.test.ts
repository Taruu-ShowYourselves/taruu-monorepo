import { describe, expect, it } from 'vitest';
import { CONTROL_ID } from '../../pages/control';
import { DOCK_ID } from '../../pages/dock';
import { DOCUMENT_STACK, OVERLAYS, overlayOf, stackOf } from './index';

describe('the overlay registry', () => {
  it('holds each root once, in the order it stacks, the document under all of them', () => {
    expect(OVERLAYS.map(({ id }) => id)).toEqual([DOCK_ID, CONTROL_ID]);
    expect(new Set(OVERLAYS.map(({ id }) => id)).size).toBe(OVERLAYS.length);
    expect(stackOf(undefined)).toBe(DOCUMENT_STACK);
    expect(stackOf('opening')).toBe(DOCUMENT_STACK);
    expect(stackOf(DOCK_ID)).toBeGreaterThan(DOCUMENT_STACK);
    expect(stackOf(CONTROL_ID)).toBeGreaterThan(stackOf(DOCK_ID));
  });

  it('says how each root stands and what it does to the page under it', () => {
    expect(overlayOf(DOCK_ID)).toMatchObject({ policy: 'fixed', stands: 'nav' });
    expect(overlayOf(CONTROL_ID)).toMatchObject({ policy: 'fixed', stands: 'composed' });
    expect(overlayOf('opening')).toBeUndefined();
  });
});
