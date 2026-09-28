import { describe, expect, it } from 'vitest';
import { focusAfter } from './return-focus';

/** The few DOM calls `focusAfter` makes, over a hand-built tree. */
interface Node {
  isConnected: boolean;
  closest: (selector: string) => Node | null;
  querySelector: (selector: string) => Node | null;
  getAttribute: (name: string) => string | null;
  ownerDocument: { getElementById: (id: string) => Node | null };
}

function tree() {
  const byId = new Map<string, Node>();
  const doc = { getElementById: (id: string) => byId.get(id) ?? null };
  const node = (fields: Partial<Node> = {}): Node => ({
    isConnected: true,
    closest: () => null,
    querySelector: () => null,
    getAttribute: () => null,
    ownerDocument: doc,
    ...fields,
  });
  const heading = node();
  byId.set('civic-votes-next', heading);
  const section = node({
    getAttribute: (name) => (name === 'aria-labelledby' ? 'civic-votes-next' : null),
  });
  const answered = node();
  const group = node({ querySelector: () => answered });
  const pressed = node({
    closest: (selector) =>
      selector.includes('role="group"') ? group : selector.startsWith('section') ? section : null,
  });
  return { heading, section, group, answered, pressed };
}

const resolve = (from: Node | null) => focusAfter(from as unknown as HTMLElement)();

describe('focusAfter', () => {
  it('returns to the answer that opened the dialog', () => {
    const { pressed } = tree();
    expect(resolve(pressed)).toBe(pressed);
  });

  it('when that answer gave way to the answered state, to the group\'s first control', () => {
    const { pressed, answered } = tree();
    pressed.isConnected = false;
    expect(resolve(pressed)).toBe(answered);
  });

  it('when the topic left the list, to the heading of its section', () => {
    const { pressed, group, heading } = tree();
    pressed.isConnected = false;
    group.isConnected = false;
    expect(resolve(pressed)).toBe(heading);
  });

  it('resolves at close, not at the press', () => {
    const { pressed, answered } = tree();
    const at = focusAfter(pressed as unknown as HTMLElement);
    expect(at()).toBe(pressed);
    pressed.isConnected = false;
    expect(at()).toBe(answered);
  });

  it('nothing left on the page, or nothing pressed', () => {
    const { pressed, group, heading } = tree();
    pressed.isConnected = false;
    group.isConnected = false;
    heading.isConnected = false;
    expect(resolve(pressed)).toBeNull();
    expect(resolve(null)).toBeNull();
  });
});
