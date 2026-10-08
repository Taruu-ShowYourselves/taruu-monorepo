/**
 * The plenum day order's words (/knesset, docs/SITE_BENTO_LIVE.md §2): the
 * sittings, their items, and each item in its state. An open item prints
 * its ballot; a closed one prints what the public answered beside what the
 * plenum decided in its roll call. The Knesset page's sitting card reads
 * the same labels.
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';

/** The plenum's roll-call verdict on an item. */
export type PlenumVerdict = 'accepted' | 'rejected';

export interface KnessetAgendaCopy {
  readonly noBallots: string;
  readonly participants: string;
  readonly endsToday: string;
  readonly daysLeft: (days: number) => string;
  readonly sessionStamp: string;
  readonly plenumSession: string;
  readonly sessionNo: (n: number) => string;
  readonly knessetNum: (n: number) => string;
  readonly voteCta: string;
  /** A closed item's way to its vote's record. */
  readonly recordCta: string;
  readonly extrasHeader: string;
  /** Beside a closed item's state on the public record. */
  readonly publicSide: string;
  /** Beside the plenum's roll call on the item. */
  readonly plenumSide: string;
  readonly verdicts: Readonly<Record<PlenumVerdict, string>>;
  /** The roll call's count: for, against, abstaining. */
  readonly tally: (forCount: Count, againstCount: Count, abstainCount: Count) => string;
}

export const KNESSET_AGENDA_COPY: Record<Locale, KnessetAgendaCopy> = {
  he: {
    noBallots: 'טרם נרשמו קולות',
    participants: 'משתתפים',
    endsToday: 'מסתיים היום',
    daysLeft: (days) => `נותרו ${days} ימים`,
    sessionStamp: 'סדר יום · DAY ORDER',
    plenumSession: 'ישיבת מליאה',
    sessionNo: (n) => ` מס׳ ${n}`,
    knessetNum: (n) => `הכנסת ה-${n}`,
    voteCta: 'להצבעה ←',
    recordCta: 'לרשומת ההצבעה ←',
    extrasHeader: '■ עוד על הדסק הארצי',
    publicSide: 'הציבור',
    plenumSide: 'המליאה',
    verdicts: { accepted: 'התקבל', rejected: 'נדחה' },
    tally: (forCount, againstCount, abstainCount) =>
      `${forCount.text} בעד · ${againstCount.text} נגד · ` +
      agree('he', abstainCount, { one: 'נמנע אחד', other: `${abstainCount.text} נמנעו` }),
  },
  en: {
    noBallots: 'No ballots recorded yet',
    participants: 'participants',
    endsToday: 'Ends today',
    daysLeft: (days) => `${days} days remaining`,
    sessionStamp: 'ORDER OF THE DAY',
    plenumSession: 'Plenum sitting',
    sessionNo: (n) => ` No. ${n}`,
    knessetNum: (n) => `Knesset ${n}`,
    voteCta: 'To the vote →',
    recordCta: "To the vote's record →",
    extrasHeader: '■ More from the national desk',
    publicSide: 'The public',
    plenumSide: 'The plenum',
    verdicts: { accepted: 'Passed', rejected: 'Rejected' },
    tally: (forCount, againstCount, abstainCount) =>
      `${forCount.text} for · ${againstCount.text} against · ` +
      agree('en', abstainCount, { one: 'one abstention', other: `${abstainCount.text} abstentions` }),
  },
};
