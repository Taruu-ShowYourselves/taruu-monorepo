/**
 * The breakdown's consent notices (docs/LIVE_TALLY.md §4.2): every version a
 * resident may consent under, its status, and the dimensions a consent under
 * it counts. The text of each lives by version in its copy module
 * (press/BreakdownNotice.copy.ts).
 *
 * New consent is given under the latest approved notice. A ballot counts a
 * consent only under an approved notice, and only in the dimensions that
 * notice covers; a draft, withdrawn or unknown version counts nothing.
 * Approving a version records the day and the SHA-256 of its text, and a
 * unit test holds the text to that hash, so an approved text never changes
 * under its version: a changed text is a new version, approved again.
 */

import type { DimensionId } from './breakdown';

export type NoticeStatus = 'draft' | 'approved' | 'withdrawn';

export interface BreakdownNotice {
  readonly version: string;
  /** Draft until the owner approves it; withdrawn stops every consent under it. */
  readonly status: NoticeStatus;
  /** The dimensions a consent under this notice may count. */
  readonly covers: readonly DimensionId[];
  /** The owner's approval: the day, and the SHA-256 of the text approved. */
  readonly approval?: { readonly on: string; readonly textSha256: string };
}

/** Every notice, oldest first. */
export const BREAKDOWN_NOTICES: readonly BreakdownNotice[] = [
  {
    version: 'breakdown-notice-v1',
    status: 'draft',
    covers: ['gender', 'community', 'camp', 'religiosity', 'age'],
  },
];

/** The newest notice that meets `test`, or null. */
const newest = (
  notices: readonly BreakdownNotice[],
  test: (notice: BreakdownNotice) => boolean
): BreakdownNotice | null => [...notices].reverse().find(test) ?? null;

/** The notice a version names, or null if the registry holds none. */
export const noticeOf = (
  version: string | null,
  notices: readonly BreakdownNotice[] = BREAKDOWN_NOTICES
): BreakdownNotice | null => notices.find((notice) => notice.version === version) ?? null;

/** What a consent under `version` counts: its notice's dimensions when approved, else none. */
export const countedUnder = (
  version: string | null,
  notices: readonly BreakdownNotice[] = BREAKDOWN_NOTICES
): readonly DimensionId[] => {
  const notice = noticeOf(version, notices);
  return notice?.status === 'approved' ? notice.covers : [];
};

/** The notice new consent is given under: the newest approved, or null while none is. */
export const consentNotice = (
  notices: readonly BreakdownNotice[] = BREAKDOWN_NOTICES
): BreakdownNotice | null => newest(notices, (notice) => notice.status === 'approved');

/**
 * The notice the questions' page prints: the one consent is given under,
 * else the newest draft, so it can be read before it is approved.
 */
export const printedNotice = (
  notices: readonly BreakdownNotice[] = BREAKDOWN_NOTICES
): BreakdownNotice | null =>
  consentNotice(notices) ?? newest(notices, (notice) => notice.status === 'draft');

/**
 * Whether anything links to the questions: once a notice has been approved,
 * withdrawn since or not, so a resident can always find the way to withdraw.
 */
export const questionsOpened = (notices: readonly BreakdownNotice[] = BREAKDOWN_NOTICES): boolean =>
  notices.some((notice) => notice.status !== 'draft');
