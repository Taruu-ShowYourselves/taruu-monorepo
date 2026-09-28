/**
 * How to join's words, shared by the section and the zero-DOM canvas (which
 * cannot take a React module into its bundle).
 */

import type { Locale } from '../i18n/config';

export interface JoinRoute {
  index: string;
  label: string;
  body: string;
  /** Where this route actually starts, as a locale-relative path segment. */
  href: string;
  cta: string;
  /** The route's plate under /press/routes/ - decorative, same scene in both locales. */
  art: string;
}

export interface HowToJoinCopy {
  kicker: string;
  headline: string;
  standfirst: string;
  primaryCta: string;
  secondaryCta: string;
  routes: readonly JoinRoute[];
}

/**
 * The ask, and only the ask. The intro states what Taruu is and what it can
 * compel; the two desks show what is actually open in the reader's town and in
 * the Knesset. This is the beat after both - by the time a resident reaches it
 * they have seen the thing they would be joining, which is the only point at
 * which "how do I take part" is a real question rather than a pitch.
 */
export const HOW_TO_JOIN_COPY: Record<Locale, HowToJoinCopy> = {
  he: {
    // Not the headline again: the kicker names the desk, the headline asks
    // the question.
    kicker: 'להשתתף · JOIN',
    headline: 'כיצד משתתפים?',
    standfirst:
      'תַּרְאוּ מקשיבה למה שכבר נאמר בקבוצות התושבים, ומנגישה אותו כהצבעה. שלוש דרכים להיכנס:',
    primaryCta: 'להתחבר ולהצביע',
    secondaryCta: 'מהי תַּרְאוּ?',
    routes: [
      {
        index: '01',
        label: 'להצביע בהצבעות הפתוחות',
        body: 'הצבעות מאומתות ביישוב שלכם: קול אחד לכל תושב, ותוצאה שנשארת מתועדת גם אחרי הבחירות.',
        href: 'feed',
        cta: 'לראות מה פתוח עכשיו',
        art: 'route-vote.webp',
      },
      {
        index: '02',
        label: 'להעלות הצבעה לכנסת',
        body: 'כל סעיף שעולה במליאה נפתח כאן להצבעה אזרחית - וגם אתם יכולים להעלות הצעה משלכם לשולחן הכנסת, שכל הארץ תתמוך בה או תתנגד לה.',
        href: 'knesset',
        cta: 'לסדר היום של הכנסת',
        art: 'route-knesset.webp',
      },
      {
        index: '03',
        label: 'לפתוח הצבעה משלכם',
        body: 'בתשלום סמלי אפשר להעלות נושא לכלל התושבים - או לדרוש שהכנסת תעסוק בו. הנושא עולה מכם, לא מחבר כנסת.',
        href: 'votes/create',
        cta: 'להעלות הצבעה',
        art: 'route-local.webp',
      },
    ],
  },
  en: {
    kicker: 'JOIN',
    headline: 'How do you take part?',
    standfirst:
      'Taruu listens to what residents already say to each other, and opens it as a ballot. Three ways in:',
    primaryCta: 'Sign in and vote',
    secondaryCta: 'What is Taruu?',
    routes: [
      {
        index: '01',
        label: 'Vote on what is open',
        body: 'Verified ballots in your own town: one voice per resident, and a result that stays on the record after the election.',
        href: 'feed',
        cta: 'See what is open now',
        art: 'route-vote.webp',
      },
      {
        index: '02',
        label: 'Raise a Knesset vote',
        body: 'Any item on the plenum floor opens here as a civic ballot - and you can raise a proposal of your own to the Knesset, for the whole country to support or oppose.',
        href: 'knesset',
        cta: 'To the Knesset agenda',
        art: 'route-knesset.webp',
      },
      {
        index: '03',
        label: 'Open a ballot of your own',
        body: 'For a symbolic fee you can put an issue to every resident - or demand the Knesset take it up. The subject comes from you, not from a member.',
        href: 'votes/create',
        cta: 'Raise a ballot',
        art: 'route-local.webp',
      },
    ],
  },
};
