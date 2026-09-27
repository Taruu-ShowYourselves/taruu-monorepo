/**
 * Shareable field state (spec §38): a copied link reopens the same scope,
 * topic group and open proposal. The URL is the only carrier - no visual frame is encoded, and
 * every value read back is validated, so a stale or hand-edited link degrades
 * to the default view instead of an impossible one.
 */

import { isCivicCategory } from '@sync/shared';
import type { RegionKey } from './layout';

export const URL_PARAMS = {
  scope: 'scope',
  topic: 'topic',
  vote: 'vote',
} as const;

/** Vote ids are UUIDs; anything else in the parameter is not a vote. */
const VOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FieldUrlState {
  readonly scope: string | null;
  readonly topic: RegionKey | null;
  /** The proposal open in the topic dialog. */
  readonly vote: string | null;
}

export const EMPTY_FIELD_STATE: FieldUrlState = {
  scope: null,
  topic: null,
  vote: null,
};

export function isRegionKey(value: unknown): value is RegionKey {
  return value === 'overflow' || value === 'uncategorised' || isCivicCategory(value);
}

/** Read the state from a query string; a topic or vote only counts under a known scope. */
export function readFieldState(search: string, knownScopes: readonly string[]): FieldUrlState {
  const params = new URLSearchParams(search);
  const scope = params.get(URL_PARAMS.scope);
  if (!scope || !knownScopes.includes(scope)) return EMPTY_FIELD_STATE;
  const topic = params.get(URL_PARAMS.topic);
  const vote = params.get(URL_PARAMS.vote);
  return {
    scope,
    topic: isRegionKey(topic) ? topic : null,
    vote: vote && VOTE_ID.test(vote) ? vote : null,
  };
}

/** Write the state into a query string, leaving every unrelated parameter as it was. */
export function writeFieldState(search: string, state: FieldUrlState): string {
  const params = new URLSearchParams(search);
  const set = (name: string, value: string | null) =>
    value ? params.set(name, value) : params.delete(name);
  set(URL_PARAMS.scope, state.scope);
  set(URL_PARAMS.topic, state.scope ? state.topic : null);
  set(URL_PARAMS.vote, state.scope ? state.vote : null);
  const query = params.toString();
  return query ? `?${query}` : '';
}

export type HistoryMode = 'push' | 'replace' | 'back';

/** What a pushed history entry opened: the innermost thing Back should close. */
export type OpenedLayer = 'topic' | 'vote';

/**
 * How the address follows a change of view.
 *
 * Opening something - a group, a proposal - is a place the reader can go back
 * from, so it pushes an entry; switching scope and moving between groups or
 * proposals refine the current entry. Closing the very thing the last push
 * opened steps back rather than rewriting, so a closed dialog leaves no
 * duplicate entry behind and Back never looks like it did nothing.
 */
export function historyModeFor(
  previous: FieldUrlState,
  next: FieldUrlState,
  lastPushed: OpenedLayer | null = null
): HistoryMode {
  const opened = (key: OpenedLayer) => previous[key] === null && next[key] !== null;
  const closed = (key: OpenedLayer) => previous[key] !== null && next[key] === null;
  if (opened('topic') || opened('vote')) return 'push';
  const onlyClosed = (key: OpenedLayer) =>
    closed(key) &&
    (Object.keys(next) as (keyof FieldUrlState)[]).every(
      (k) => k === key || next[k] === previous[k]
    );
  if (lastPushed && onlyClosed(lastPushed)) return 'back';
  return 'replace';
}

/** The layer a push opened, for the next `historyModeFor` call. */
export function openedLayer(previous: FieldUrlState, next: FieldUrlState): OpenedLayer {
  return previous.vote === null && next.vote !== null ? 'vote' : 'topic';
}
