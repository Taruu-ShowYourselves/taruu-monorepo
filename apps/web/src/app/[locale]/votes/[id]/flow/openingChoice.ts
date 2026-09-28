/**
 * The option a ballot opens on (docs/CIVIC_VOTES_SECTION.md §3, one
 * participation path).
 *
 * The press that opened the flow is the reader's choice now, so it outranks
 * a choice kept from before a sign-in or verification round-trip, which in
 * turn outranks a deep link's `?option=`. Only an option of this ballot
 * counts; a kept choice for another ballot is ignored.
 */

/** A choice kept across a sign-in or verification redirect. */
export interface PendingChoice {
  readonly voteId?: string;
  readonly optionId?: string;
}

export interface ChoiceSources {
  readonly voteId: string;
  readonly optionIds: readonly string[];
  /** The option the reader pressed to open this flow. */
  readonly explicit: string | null;
  readonly pending: PendingChoice | null;
  /** `?option=` on the page's URL. */
  readonly query: string | null;
}

export function openingChoice({
  voteId,
  optionIds,
  explicit,
  pending,
  query,
}: ChoiceSources): string | null {
  const kept = pending?.voteId === voteId ? (pending.optionId ?? null) : null;
  return [explicit, kept, query].find((id) => id !== null && optionIds.includes(id)) ?? null;
}

/** A kept choice from its stored form; null when absent or malformed. */
export function parsePendingChoice(raw: string | null): PendingChoice | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { voteId, optionId } = value as Record<string, unknown>;
    return {
      voteId: typeof voteId === 'string' ? voteId : undefined,
      optionId: typeof optionId === 'string' ? optionId : undefined,
    };
  } catch {
    return null;
  }
}
