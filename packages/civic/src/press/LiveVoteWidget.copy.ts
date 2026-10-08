/**
 * The live ballot's words (/what-is-taruu's booth, docs/SITE_BENTO_LIVE.md
 * §2): the open ballots it rotates, and with none open, the dispatch that
 * says so over the newest vote to close. The dispatch's words turn at
 * launch (`wordsAt`): before it, the first vote's date; after it, the box
 * as it stands.
 */

import type { Locale } from '../i18n/config';
import type { LaunchWords } from '../launch';

export interface LiveVoteWidgetCopy {
  readonly verifiedCountOf: (count: number) => string;
  readonly noVotesYet: string;
  readonly skeletonAria: string;
  readonly skeletonKicker: string;
  readonly dispatchAria: string;
  readonly dispatchKicker: string;
  readonly dispatchPlace: string;
  readonly issueSuffixOf: (issueNo: string) => string;
  readonly dispatchQuestion: string;
  readonly dispatchText: string;
  readonly dispatchCta: string;
  /** Over the newest vote to close, printed while none is open. */
  readonly closureKicker: string;
  readonly arrow: string;
  readonly metaVerified: string;
  readonly metaOneBallot: string;
  readonly metaCounted: string;
}

export const LIVE_VOTE_WIDGET_COPY: Record<Locale, LaunchWords<LiveVoteWidgetCopy>> = {
  he: {
    verifiedCountOf: (count) => `${count.toLocaleString('he-IL')} קולות מאומתים`,
    noVotesYet: 'עדיין אין קולות - היו ראשונים',
    skeletonAria: 'טוען הצבעה',
    skeletonKicker: 'הצבעה חיה',
    dispatchAria: 'ההצבעות נפתחות בקרוב',
    dispatchKicker: 'נפתחים בקרוב',
    dispatchPlace: 'ישראל',
    issueSuffixOf: (issueNo) => ` · גיליון ${issueNo}`,
    dispatchQuestion: 'ההצבעה הראשונה נפתחת ב-04.08.26.',
    dispatchText:
      'בכל הארץ בבת אחת. הצטרפו לקבוצת המייסדים כדי לקבל עדכון ברגע שהקלפי נפתחת.',
    dispatchCta: 'להצטרפות לקבוצת המייסדים',
    closureKicker: 'ההצבעה האחרונה שנסגרה',
    live: {
      dispatchAria: 'אין כרגע הצבעה פתוחה',
      dispatchKicker: 'הקלפי עכשיו',
      dispatchQuestion: 'אין כרגע הצבעה פתוחה.',
      dispatchText: 'הצטרפו לקבוצת המייסדים כדי לקבל עדכון כשהקלפי הבאה נפתחת.',
    },
    arrow: '←',
    metaVerified: 'מאומת · זהות + GPS',
    metaOneBallot: 'קול אחד לתושב',
    metaCounted: 'נספר ברשות',
  },
  en: {
    verifiedCountOf: (count) => `${count.toLocaleString('en-US')} verified votes`,
    noVotesYet: 'No votes yet - be the first',
    skeletonAria: 'Loading vote',
    skeletonKicker: 'Live vote',
    dispatchAria: 'Voting opens soon',
    dispatchKicker: 'Opening soon',
    dispatchPlace: 'Israel',
    issueSuffixOf: (issueNo) => ` · Issue ${issueNo}`,
    dispatchQuestion: 'The first vote opens on 04.08.26.',
    dispatchText:
      'Across the country, all at once. Join the founders group to be notified the moment the ballot box opens.',
    dispatchCta: 'Join the founders group',
    closureKicker: 'The latest vote to close',
    live: {
      dispatchAria: 'No vote is open right now',
      dispatchKicker: 'The ballot box now',
      dispatchQuestion: 'No vote is open right now.',
      dispatchText: 'Join the founders group to be notified when the next ballot box opens.',
    },
    arrow: '→',
    metaVerified: 'Verified · identity + GPS',
    metaOneBallot: 'One ballot per resident',
    metaCounted: 'Counted in its authority',
  },
};
