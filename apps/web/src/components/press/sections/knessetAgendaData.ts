import type { MatchedVote } from '@sync/shared/contracts';
import type { Locale } from '@/lib/i18n';
import { recordStateOf, type RecordState } from '@/lib/living-consensus/closed';
import type { KnessetItem } from '@/lib/supabase/types';
import { recordFactsOf } from '@/server/domain/votes/vote';
import type { DeskTopic } from './DeskTopicRow';
import { toDeskTopic, type VoteWithRelations } from './deskData';

/** The plenum's latest roll call on an item: its verdict and its count. */
export type PlenumOutcome = Pick<
  MatchedVote,
  'houseAccepted' | 'houseFor' | 'houseAgainst' | 'houseAbstain'
>;

/** One day-order entry: the ballot, its place in the sitting, and where it stands. */
export interface AgendaRow {
  topic: DeskTopic;
  ordinal: number | null;
  itemType: string | null;
  isDiscussion: boolean;
  /** The public ballot's state on the record. */
  state: RecordState;
  /** The plenum's roll call on the item, when the house voted on it. */
  plenum: PlenumOutcome | null;
}

/** One plenum sitting with its ordered day-order entries. */
export interface AgendaSession {
  plenumSessionId: number;
  /** Local Jerusalem ISO datetime as reported by the Knesset API. */
  sessionDate: string | null;
  sessionNumber: number | null;
  knessetNum: number | null;
  rows: AgendaRow[];
}

export interface KnessetAgenda {
  /** Sittings, newest first; rows ordered by their day-order ordinal. */
  sessions: AgendaSession[];
  /** National topics without agenda metadata (e.g. discovery-found), by heat. */
  extras: DeskTopic[];
}

/**
 * "2026-07-13T12:00:00" (local Jerusalem time, no offset) → "13.07.2026".
 * String-sliced on purpose: parsing through Date would shift across UTC.
 */
export function formatAgendaDate(sessionDate: string | null): string | null {
  const match = sessionDate?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

/** Localized weekday for a session date ("יום שני" / "Monday"), or null. */
export function weekdayOf(
  sessionDate: string | null,
  locale: Locale = 'he'
): string | null {
  const match = sessionDate?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  // Anchor at UTC noon so the calendar day never shifts with the runtime TZ.
  const day = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
  );
  return new Intl.DateTimeFormat(locale === 'he' ? 'he-IL' : 'en-GB', {
    weekday: 'long',
  }).format(day);
}

/** What the agenda reads beside the votes and their items. */
export interface AgendaContext {
  /** The plenum's roll call on each item, by vote id. */
  readonly plenum?: ReadonlyMap<string, PlenumOutcome>;
  /** The time the states are read at (epoch ms). */
  readonly now?: number;
}

/**
 * Group national votes into sittings by their day-order metadata, each row
 * in its state on the record beside the plenum's roll call. A vote off the
 * public record is left out; one with no sitting trails as an extra while
 * it is open, and has no place in the day order once it has closed.
 */
export function buildKnessetAgenda(
  votes: VoteWithRelations[],
  items: KnessetItem[],
  { plenum = new Map(), now = Date.now() }: AgendaContext = {}
): KnessetAgenda {
  const itemByVote = new Map(items.map((item) => [item.vote_id, item]));
  const sessionById = new Map<number, AgendaSession>();
  const extras: DeskTopic[] = [];

  for (const vote of votes) {
    const state = recordStateOf(recordFactsOf(vote), now);
    if (state === null) continue;
    const topic = toDeskTopic(vote);
    const item = itemByVote.get(vote.id);

    if (!item) {
      if (state === 'open') extras.push(topic);
      continue;
    }

    let session = sessionById.get(item.plenum_session_id);
    if (!session) {
      session = {
        plenumSessionId: item.plenum_session_id,
        sessionDate: item.session_date,
        sessionNumber: item.session_number,
        knessetNum: item.knesset_num,
        rows: [],
      };
      sessionById.set(item.plenum_session_id, session);
    }

    session.rows.push({
      topic,
      ordinal: item.ordinal,
      itemType: item.item_type,
      isDiscussion: item.is_discussion,
      state,
      plenum: plenum.get(vote.id) ?? null,
    });
  }

  const sessions = [...sessionById.values()].sort((a, b) =>
    (b.sessionDate ?? '').localeCompare(a.sessionDate ?? '')
  );
  for (const session of sessions) {
    session.rows.sort(
      (a, b) =>
        (a.ordinal ?? Number.MAX_SAFE_INTEGER) -
        (b.ordinal ?? Number.MAX_SAFE_INTEGER)
    );
  }
  extras.sort((a, b) => (b.source?.hotness ?? 0) - (a.source?.hotness ?? 0));

  return { sessions, extras };
}

/** A sitting with an item still open to the public. */
export const isOpenSitting = (session: AgendaSession): boolean =>
  session.rows.some((row) => row.state === 'open');

/**
 * The day order a page prints: every sitting with an open item, and the
 * newest `closedSittings` of the rest. When the read was cut at its limit,
 * its oldest sitting may hold only part of its items, so it is left out.
 */
export function newestSittings(
  agenda: KnessetAgenda,
  closedSittings: number,
  cut: boolean
): KnessetAgenda {
  const whole = cut ? agenda.sessions.slice(0, -1) : agenda.sessions;
  const closed = new Set(whole.filter((session) => !isOpenSitting(session)).slice(0, closedSittings));
  return {
    ...agenda,
    sessions: whole.filter((session) => isOpenSitting(session) || closed.has(session)),
  };
}
