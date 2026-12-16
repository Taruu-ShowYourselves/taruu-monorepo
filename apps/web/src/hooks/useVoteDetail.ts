'use client';

/**
 * The parts of a vote's record a desk row does not carry, read from
 * `GET /api/votes/[id]`: its description, status and dates, the signed-in
 * reader's answer, and a Knesset item's plenum background. One read for every
 * surface that prints them (the topic dialog, the desk's focus stage -
 * docs/HOME_VOTE_DESK.md "The focus stage").
 *
 * A failed or malformed read is not an error state: every reader already
 * stands without it, so it simply leaves the record's blocks unprinted.
 */
import { useEffect, useRef, useState } from 'react';

/** Plenum background for a Knesset-agenda vote. */
export interface KnessetContext {
  readonly knessetNum: number | null;
  readonly sessionNumber: number | null;
  readonly sessionDate: string | null;
  readonly ordinal: number | null;
  readonly itemType: string | null;
  readonly isDiscussion: boolean;
  /** The official document's automated summary, filled in by the docs cron. */
  readonly summary: string | null;
  readonly docUrl: string | null;
  readonly docGroup: string | null;
}

export type VoteStatus = 'active' | 'ended' | 'pending';

export interface VoteDetail {
  readonly id: string;
  readonly description: string | null;
  readonly status: VoteStatus;
  readonly startDate: string | null;
  /** The last reopening after a close (docs/LIVE_TALLY.md §7). */
  readonly reopenedAt: string | null;
  /** The signed-in reader's existing answer (an option id), if any. */
  readonly userVote: string | null;
  readonly knesset: KnessetContext | null;
}

type Fields = Readonly<Record<string, unknown>>;

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;

const whole = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const STATUSES: readonly VoteStatus[] = ['active', 'ended', 'pending'];
const statusOf = (value: unknown): VoteStatus =>
  STATUSES.find((status) => status === value) ?? 'active';

/** The contract carries the reader's answer as an option id or as `{ optionId }`. */
const answerOf = (value: unknown): string | null =>
  text(value) ?? (isFields(value) ? text(value.optionId) : null);

const knessetOf = (value: unknown): KnessetContext | null =>
  isFields(value)
    ? {
        knessetNum: whole(value.knessetNum),
        sessionNumber: whole(value.sessionNumber),
        sessionDate: text(value.sessionDate),
        ordinal: whole(value.ordinal),
        itemType: text(value.itemType),
        isDiscussion: value.isDiscussion === true,
        summary: text(value.summary),
        docUrl: text(value.docUrl),
        docGroup: text(value.docGroup),
      }
    : null;

/**
 * A `GET /api/votes/[id]` body as the detail it carries, or null when it
 * carries none - a body for another vote included, so a late answer can
 * never print one vote's record under another's title.
 */
export function voteDetailOf(body: unknown, voteId: string): VoteDetail | null {
  const vote = isFields(body) && isFields(body.vote) ? body.vote : body;
  if (!isFields(vote) || vote.id !== voteId) return null;
  return {
    id: voteId,
    description: text(vote.description),
    status: statusOf(vote.status),
    startDate: text(vote.startDate),
    reopenedAt: text(vote.reopenedAt),
    userVote: answerOf(vote.userVote),
    knesset: knessetOf(vote.knesset),
  };
}

export interface VoteDetailReading {
  /**
   * Read again each time the vote becomes current, for a reader that prints
   * the reader's own answer, which can change while it lives (the topic
   * dialog). Otherwise each vote is read once in the reader's life (the
   * focus stage, which prints nothing of the reader's own).
   */
  readonly fresh?: boolean;
}

/**
 * The record of `voteId`, null until it is first read, when the read fails,
 * and for a null id (a reader that does not want it yet). A reader that moves
 * between votes and back prints the one it already holds, and an answer that
 * arrives after the reader moved on is kept for its own vote, never printed
 * under the current one.
 */
export function useVoteDetail(
  voteId: string | null,
  { fresh = false }: VoteDetailReading = {}
): VoteDetail | null {
  const held = useRef(new Map<string, VoteDetail | null>());
  const asked = useRef(new Set<string>());
  const [, settle] = useState(0);

  useEffect(() => {
    if (voteId === null || (!fresh && asked.current.has(voteId))) return;
    asked.current.add(voteId);
    // Every landing re-renders, whichever vote is current: one that lands
    // after the reader moved away and back is printed as soon as it arrives.
    const keep = (detail: VoteDetail | null) => {
      held.current.set(voteId, detail);
      settle((count) => count + 1);
    };
    fetch(`/api/votes/${encodeURIComponent(voteId)}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: unknown) => keep(voteDetailOf(body, voteId)))
      .catch(() => keep(null));
  }, [voteId, fresh]);

  return voteId === null ? null : (held.current.get(voteId) ?? null);
}
