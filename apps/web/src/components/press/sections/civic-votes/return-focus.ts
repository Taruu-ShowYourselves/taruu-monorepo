/**
 * Where focus goes when the topic dialog closes (docs/CIVIC_VOTES_SECTION.md
 * §3, one participation path), resolved at close from what the press left:
 *
 * 1. the answer that opened the dialog;
 * 2. when that answer gave way to the answered state, the first control of
 *    its answer group - the group itself stays, its answers are replaced;
 * 3. when the topic left the list (its deadline passed), the heading that
 *    labels the section it was in.
 *
 * Null when none is on the page any more; the dialog then keeps its default.
 */

const GROUP = '[role="group"]';
const CONTROL = 'button, a[href]';
const REGION = 'section[aria-labelledby]';

export function focusAfter(from: HTMLElement | null): () => HTMLElement | null {
  if (!from) return () => null;
  const group = from.closest<HTMLElement>(GROUP);
  const headingId = from.closest(REGION)?.getAttribute('aria-labelledby') ?? null;
  const document = from.ownerDocument;
  return () =>
    [
      from,
      group?.isConnected ? group.querySelector<HTMLElement>(CONTROL) : null,
      headingId ? document.getElementById(headingId) : null,
    ].find((candidate): candidate is HTMLElement => candidate?.isConnected === true) ?? null;
}
