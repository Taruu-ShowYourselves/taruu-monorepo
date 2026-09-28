/**
 * Latest wins: the requests behind an in-place topic. Each read takes a
 * ticket; a newer read, or a close, overtakes every older one.
 *
 * An overtaken read is `superseded`, never `failed` - the reader has moved on,
 * so nothing may act on it, and above all nothing may follow its link. Only a
 * read that failed while still the latest is `failed`.
 */
export type OpenOutcome = 'opened' | 'failed' | 'superseded';

export interface LatestRequest {
  /** Take a ticket, overtaking every earlier one. */
  readonly issue: () => number;
  readonly isCurrent: (ticket: number) => boolean;
  /** Overtake every ticket issued so far - a close. */
  readonly cancel: () => void;
}

export function latestRequest(): LatestRequest {
  let current = 0;
  return {
    issue: () => ++current,
    isCurrent: (ticket) => ticket === current,
    cancel: () => {
      current += 1;
    },
  };
}

/**
 * Run one read under a fresh ticket: `commit` its value only while it is still
 * the latest, and say how it ended. `settle` runs once the read is over, with
 * whether it was still the latest - the place to clear a pending state that
 * belongs to it.
 */
export async function readLatest<T>(
  requests: LatestRequest,
  read: () => Promise<T>,
  commit: (value: T) => void,
  settle: (latest: boolean) => void = () => {}
): Promise<OpenOutcome> {
  const ticket = requests.issue();
  try {
    const value = await read();
    if (!requests.isCurrent(ticket)) return 'superseded';
    commit(value);
    return 'opened';
  } catch {
    return requests.isCurrent(ticket) ? 'failed' : 'superseded';
  } finally {
    settle(requests.isCurrent(ticket));
  }
}
