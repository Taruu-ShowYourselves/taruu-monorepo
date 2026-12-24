/**
 * The words of the home's closing section (docs/HOME_CANVAS_BUILD.md §4.6):
 * the bookend to the hero - its headline, its line and the app's one call,
 * or a signed-in reader's greeting and their two ways on - and the app's
 * lock screen beside it, with the notifications the app sends. Each
 * notification is a sentence a read figure sits in; where the figure is not
 * read, the notification has its own words without it. Counts agree with
 * their nouns (`agree`). The brand's name is the masthead's. Pure: no React.
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';
import type { BentoLink } from './Bento.copy';
import { MASTHEAD_COPY } from './Masthead.copy';

/**
 * Where a notification is about: the Knesset, an authority by its name (the
 * municipality's code, which is its Hebrew name), or no place read.
 */
export type JoinVenue =
  | { readonly kind: 'knesset' }
  | { readonly kind: 'town'; readonly name: string }
  | { readonly kind: 'none' };

/** The words around a signed score, which prints on its own (`ScoreText`). */
export interface AroundFigure {
  readonly lead: string;
  readonly tail: string;
}

export interface AppJoinCopy {
  /** The section's headline (an h2 set as display) and its accessible name. */
  readonly title: string;
  readonly lede: string;
  /** The section's one call: the site's page about the app (no store link until launch). */
  readonly app: BentoLink;
  /** The note under the call, before the way back in. */
  readonly free: string;
  /** The sign-in is Google's round trip, its link the chrome's own (useSignInHere). */
  readonly signIn: { readonly label: string };
  readonly member: {
    readonly greeting: (firstName: string) => string;
    /** The member's call: their own votes, on their board. */
    readonly votes: BentoLink;
    readonly settings: BentoLink;
  };
  readonly phone: {
    /** The lock screen's accessible name. */
    readonly label: string;
    /** The notifications' list, by whose they are. */
    readonly notes: string;
  };
  readonly notes: {
    /** A ballot opening: the place, then the ballot and when it closes. */
    readonly opening: {
      readonly title: (venue: JoinVenue) => string;
      readonly body: (ballot: string, closes: string) => string;
      readonly unread: string;
    };
    /** A counted vote: how many voted beside the reader. */
    readonly counted: {
      readonly title: string;
      readonly when: string;
      readonly body: (voters: Count, venue: JoinVenue) => string;
      readonly unread: string;
    };
    /** A request to rate how the reader was represented. */
    readonly rate: {
      readonly title: (venue: JoinVenue) => string;
      readonly when: string;
      readonly body: (venue: JoinVenue) => string;
    };
    /** The authority's score: measured, not measured yet, or not read. */
    readonly score: {
      readonly title: (venue: JoinVenue) => string;
      readonly when: string;
      readonly measured: AroundFigure;
      readonly unmeasured: string;
      readonly unread: (venue: JoinVenue) => string;
    };
  };
}

const byVenue = <T>(venue: JoinVenue, of: Readonly<Record<JoinVenue['kind'], T>>): T =>
  of[venue.kind];

const nameOf = (venue: JoinVenue): string => (venue.kind === 'town' ? venue.name : '');

export const APP_JOIN_COPY: Record<Locale, AppJoinCopy> = {
  he: {
    title: 'יחד, נראה לעולם איך עושים דמוקרטיה באמת. תראו.',
    lede: 'כל קול באפליקציה נספר, נשמר ונכנס לציון של מי שמייצג אתכם. ככה יוצרים יחד תקדים משפטי ראשון בסוגו בעולם לדמוקרטיה מונחית אזרח.',
    app: { label: 'להורדת האפליקציה', href: 'download' },
    free: 'חינם ובלי התחייבות. כבר רשומים?',
    signIn: { label: 'התחברות עם Google' },
    member: {
      greeting: (firstName) => (firstName ? `שלום, ${firstName}.` : 'שלום.'),
      votes: { label: 'לכל ההצבעות שלכם', href: 'dashboard' },
      settings: { label: 'התראות והגדרות', href: 'settings/notifications' },
    },
    phone: {
      label: `מסך הנעילה של הטלפון, עם התראות מאפליקציית ${MASTHEAD_COPY.he.wordmark}`,
      notes: `התראות מ${MASTHEAD_COPY.he.wordmark}`,
    },
    notes: {
      opening: {
        title: (venue) =>
          byVenue(venue, {
            knesset: 'עולה להצבעה בכנסת',
            town: `עולה להצבעה ב${nameOf(venue)}`,
            none: 'עולה להצבעה ברשות שלכם',
          }),
        body: (ballot, closes) => `${ballot} ההצבעה פתוחה עד ${closes}.`,
        unread: 'כשנושא חדש עולה להצבעה, ההתראה מגיעה אליכם ראשונים.',
      },
      counted: {
        title: 'הקול שלכם נספר',
        when: 'עכשיו',
        body: (voters, venue) =>
          `הצבעתם, יחד עם ${
            venue.kind === 'knesset'
              ? agree('he', voters, { one: 'אזרח אחד', other: `${voters.text} אזרחים` })
              : agree('he', voters, { one: 'תושב אחד', other: `${voters.text} תושבים` })
          }.`,
        unread: 'הצבעתם, והספירה מתעדכנת בזמן אמת.',
      },
      rate: {
        title: (venue) =>
          byVenue(venue, {
            knesset: 'איך ייצגה אתכם הכנסת?',
            town: 'איך ייצגה אתכם המועצה?',
            none: 'איך ייצגו אתכם נבחרי הציבור?',
          }),
        when: 'לפני שעה',
        body: (venue) =>
          venue.kind === 'none'
            ? 'דרגו את ההחלטות האחרונות שלהם. הדירוג נכנס לציון שלהם.'
            : 'דרגו את ההחלטה האחרונה שלה. הדירוג נכנס לציון שלה.',
      },
      score: {
        title: (venue) =>
          byVenue(venue, {
            knesset: 'הציון של הכנסת',
            town: `הציון של ${nameOf(venue)}`,
            none: 'הציון של הרשות שלכם',
          }),
        when: 'היום',
        measured: { lead: 'עומד עכשיו על ', tail: '. כל קול ודירוג מזיזים אותו.' },
        unmeasured: 'טרם נמדד. הקולות והדירוגים הראשונים יקבעו אותו.',
        unread: (venue) =>
          venue.kind === 'knesset'
            ? 'נבנה מכל קול ודירוג של האזרחים.'
            : 'נבנה מכל קול ודירוג של התושבים.',
      },
    },
  },
  en: {
    title: 'Together, we’ll show the world how democracy is really done. See for yourself.',
    lede: 'Every vote in the app is counted, kept and added to the score of whoever represents you. Together we are setting a world-first legal precedent for citizen-led democracy.',
    app: { label: 'Get the app', href: 'download' },
    free: 'Free, no commitment. Already signed up?',
    signIn: { label: 'Sign in with Google' },
    member: {
      greeting: (firstName) => (firstName ? `Hello, ${firstName}.` : 'Hello.'),
      votes: { label: 'All your votes', href: 'dashboard' },
      settings: { label: 'Notifications and settings', href: 'settings/notifications' },
    },
    phone: {
      label: `A phone’s lock screen, with notifications from the ${MASTHEAD_COPY.en.wordmark} app`,
      notes: `Notifications from ${MASTHEAD_COPY.en.wordmark}`,
    },
    notes: {
      opening: {
        title: (venue) =>
          byVenue(venue, {
            knesset: 'Up for a vote in the Knesset',
            town: `Up for a vote in ${nameOf(venue)}`,
            none: 'Up for a vote where you live',
          }),
        body: (ballot, closes) => `${ballot} Voting is open until ${closes}.`,
        unread: 'When a new topic comes up for a vote, you hear about it first.',
      },
      counted: {
        title: 'Your vote was counted',
        when: 'now',
        body: (voters, venue) =>
          `You voted, along with ${
            venue.kind === 'knesset'
              ? agree('en', voters, { one: 'one citizen', other: `${voters.text} citizens` })
              : agree('en', voters, { one: 'one resident', other: `${voters.text} residents` })
          }.`,
        unread: 'You voted, and the count updates live.',
      },
      rate: {
        title: (venue) =>
          byVenue(venue, {
            knesset: 'How did the Knesset represent you?',
            town: 'How did the council represent you?',
            none: 'How did your representatives do?',
          }),
        when: 'an hour ago',
        body: (venue) =>
          venue.kind === 'none'
            ? 'Rate their latest decisions. Your rating goes into their score.'
            : 'Rate its latest decision. Your rating goes into its score.',
      },
      score: {
        title: (venue) =>
          byVenue(venue, {
            knesset: 'The Knesset’s score',
            town: `${nameOf(venue)}’s score`,
            none: 'Your authority’s score',
          }),
        when: 'today',
        measured: { lead: 'Now at ', tail: '. Every vote and rating moves it.' },
        unmeasured: 'Not measured yet. The first votes and ratings will set it.',
        unread: (venue) =>
          venue.kind === 'knesset'
            ? 'Built from every vote and rating its citizens give.'
            : 'Built from every vote and rating its residents give.',
      },
    },
  },
};
