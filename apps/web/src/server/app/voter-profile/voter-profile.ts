/**
 * Use-cases: a resident's breakdown questions (docs/LIVE_TALLY.md §4.2), the
 * page's read, a save and a withdrawal.
 *
 * A save is a consent: it is taken only under the notice consent is given
 * under (the newest approved), its choices are what `answersOf` lets through
 * for that notice, and it is dated when it lands. It names the revision its
 * page read, which every save and every withdrawal moves on (20261023000003),
 * so a stale page, or a save sent before a withdrawal that lands after it,
 * changes nothing and is told to read again. A withdrawal erases the row
 * whatever the revision, and is open whatever any notice's status.
 */

import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import {
  answersOf,
  storedAnswersOf,
  type DimensionId,
  type StoredAnswers,
} from '@sync/civic/living-consensus/breakdown';
import {
  BREAKDOWN_NOTICES,
  consentNotice,
  countedUnder,
  printedNotice,
  type BreakdownNotice,
  type NoticeStatus,
} from '@sync/civic/living-consensus/consent';
import { conflict, forbidden, validation, type AppError } from '@/server/http/errors';
import { hasVerifiedDateOfBirth } from '@/server/infra/supabase/identity.repo';
import {
  eraseVoterProfile,
  findRevision,
  findVoterProfile,
  readBreakdownFloor,
  saveVoterProfileAt,
  type ProfileSaved,
} from '@/server/infra/supabase/voter-profile.repo';

/** What the questions' page prints from. */
export interface VoterProfileView {
  /** The notice the page prints: the one consent is given under, else the newest draft. */
  readonly notice: {
    readonly version: string;
    readonly status: NoticeStatus;
    readonly covers: readonly DimensionId[];
  } | null;
  /** The release floor, for the notice's words. */
  readonly floor: number;
  /** The revision a save names: read before the row, so a write between the two refuses the save. */
  readonly revision: number;
  /** The resident's consent, if they gave one. */
  readonly profile: {
    /**
     * Every answer the row keeps, a retired one among them, for the resident
     * to see what is held. The page asks only what the table still takes
     * (`heldAnswersOf`), and a save replaces them all.
     */
    readonly answers: StoredAnswers;
    readonly consentVersion: string;
    readonly consentAt: string;
    /** The dimensions it counts now: none under a notice that is not approved. */
    readonly counted: readonly DimensionId[];
  } | null;
  /** Whether a verified document dates the resident: never the date, never the band. */
  readonly document: boolean;
}

/** One save, as the page sends it. */
export interface SaveCommand {
  readonly consentVersion: string;
  /** Checked by `answersOf`; a body without them is refused. */
  readonly answers?: unknown;
  /** The revision the page read. */
  readonly revision: number;
}

/** What a save answers: the new revision and the consent's date, never the answers. */
export type Saved = ProfileSaved;

/** What a withdrawal answers: the new revision, for the page's next save. */
export interface Withdrawn {
  readonly withdrawn: true;
  readonly revision: number;
}

const READ_AGAIN = 'the questions changed since this page read them; read them again';

/** The page's read: the notice, the floor, the resident's consent and their document's word. */
export function voterProfileView(
  userId: string,
  notices: readonly BreakdownNotice[] = BREAKDOWN_NOTICES
): ResultAsync<VoterProfileView, AppError> {
  const notice = printedNotice(notices);
  // The revision before the row: a write that lands between them leaves the
  // page an older revision, so its save is refused rather than undoing it.
  const held = findRevision(userId).andThen((revision) =>
    findVoterProfile(userId).map((row) => ({ revision, row }))
  );
  return ResultAsync.combine([
    held,
    readBreakdownFloor(),
    hasVerifiedDateOfBirth(userId),
  ] as const).map(([{ revision, row }, floor, document]) => ({
    notice: notice && { version: notice.version, status: notice.status, covers: notice.covers },
    floor,
    revision,
    profile: row && {
      answers: storedAnswersOf(row.answers),
      consentVersion: row.consent_version,
      consentAt: row.consent_at,
      counted: countedUnder(row.consent_version, notices),
    },
    document,
  }));
}

/** A save: the resident's choices under the notice consent is given under. */
export function saveVoterProfile(
  userId: string,
  command: SaveCommand,
  notices: readonly BreakdownNotice[] = BREAKDOWN_NOTICES
): ResultAsync<Saved, AppError> {
  const notice = consentNotice(notices);
  if (notice === null) return errAsync(forbidden('no notice is open for consent'));
  if (command.consentVersion !== notice.version) {
    return errAsync(conflict('the notice changed since this page read it; read it again'));
  }
  const answers = answersOf(command.answers, notice.covers);
  if (answers === null) return errAsync(validation(['answers: not choices this notice takes']));

  return saveVoterProfileAt(userId, command.revision, {
    answers,
    consent_version: notice.version,
  }).andThen((saved) =>
    saved === null
      ? errAsync<Saved, AppError>(conflict(READ_AGAIN))
      : okAsync<Saved, AppError>(saved)
  );
}

/** A withdrawal: the row is erased, open whatever any notice's status. */
export function withdrawVoterProfile(userId: string): ResultAsync<Withdrawn, AppError> {
  return eraseVoterProfile(userId).map((revision) => ({ withdrawn: true as const, revision }));
}
