/**
 * The bento study's words (docs/HOME_BENTO_STUDY.md §4.5). The headline and
 * standfirst are the opening's own (`OPENING_COPY`); this module carries only
 * what the bento's regions add around them.
 */

import type { Locale } from '../i18n/config';

export interface BentoHotspot {
  readonly label: string;
  /** Route segment the hotspot opens, relative to the locale root. */
  readonly href: string;
}

export interface BentoLink {
  readonly label: string;
  readonly href: string;
}

export interface BentoPlate {
  /** Public path of the plate. */
  readonly src: string;
  readonly alt: string;
  /** Short name on the gallery thumbnail. */
  readonly name: string;
}

export interface BentoCopy {
  readonly wordmark: string;
  readonly menu: string;
  readonly kicker: string;
  readonly primaryCta: BentoLink;
  readonly secondaryCta: BentoLink;
  readonly promoLead: string;
  readonly promoAria: string;
  readonly nextAria: string;
  readonly plates: readonly BentoPlate[];
  readonly galleryAria: string;
  /** The notch composition's slab and rail plates. */
  readonly slab: BentoPlate;
  readonly rail: BentoPlate;
  readonly hotspots: readonly BentoHotspot[];
  readonly proofUnit: string;
  readonly proofLead: string;
  readonly proofCta: BentoLink;
  readonly valuesLead: string;
  readonly values: readonly BentoLink[];
  readonly search: string;
  readonly searchHref: string;
  readonly signIn: BentoLink;
  readonly locale: BentoLink;
  readonly latestKicker: string;
  readonly latestEmpty: string;
  readonly ballotsUnit: string;
  readonly openVote: string;
  readonly leadersTitle: string;
  readonly leadersUnit: string;
  readonly orbitOpenVotes: string;
  readonly orbitAuthorities: string;
  readonly orbitRegistered: string;
  readonly titleChip: string;
  readonly hotspotPin: string;
  readonly withheld: string;
  readonly ledgerLine: string;
  readonly wireToggle: string;
  readonly designToggle: string;
}

export const BENTO_COPY: Record<Locale, BentoCopy> = {
  he: {
    wordmark: 'תַּרְאוּ.',
    menu: 'תפריט',
    kicker: 'הפנקס הציבורי',
    primaryCta: { label: 'להצבעות הפתוחות', href: 'votes' },
    secondaryCta: { label: 'איך זה עובד', href: 'how-it-works' },
    promoLead: 'כל קול נספר בפומבי, ברשות שלו.',
    promoAria: 'עמודות ההשתתפות ברשויות המובילות',
    nextAria: 'לסדר היום הציבורי',
    plates: [
      {
        src: '/press/routes/route-knesset.webp',
        alt: 'צועדים במעלה פתק ההצבעה אל משכן הכנסת',
        name: 'הכנסת',
      },
      {
        src: '/images/civic-engraving.png',
        alt: 'המון מניף פתקי הצבעה מול עמוד ההכרעה',
        name: 'ההכרעה',
      },
      {
        src: '/press/routes/route-local.webp',
        alt: 'תושבים מרימים יחד את מפת השכונה מול דלפק הרשות',
        name: 'הרשות',
      },
    ],
    galleryAria: 'בחירת תחריט',
    slab: {
      src: '/press/routes/route-vote.webp',
      alt: 'תושבים בתור ללוח ההצבעה בכיכר, שמש אדומה מעליהם',
      name: 'הכיכר',
    },
    rail: {
      src: '/images/civic-engraving.png',
      alt: 'המון מניף פתקי הצבעה מול עמוד ההכרעה',
      name: 'ההכרעה',
    },
    hotspots: [
      { label: 'מאומת במיקום', href: 'how-it-works' },
      { label: '₪1 לקול', href: 'pricing' },
      { label: 'רשום בפנקס הציבורי', href: 'treasury' },
    ],
    proofUnit: 'תושבים רשומים',
    proofLead: 'נרשמו כדי להצביע על מה שעל הפרק ברשות שלהם.',
    proofCta: { label: 'הצטרפו', href: 'sign-up' },
    valuesLead: 'רוב אזרחי, מנדט מדיד.',
    values: [
      { label: 'שקיפות', href: 'treasury' },
      { label: 'המנדט', href: 'mandate' },
      { label: 'הכנסת', href: 'knesset' },
    ],
    search: 'חפשו רשות או נושא',
    searchHref: 'explore',
    signIn: { label: 'כניסה', href: 'sign-in' },
    locale: { label: 'EN', href: '/en' },
    latestKicker: 'פתוח עכשיו',
    latestEmpty: 'אין כרגע הצבעות פתוחות.',
    ballotsUnit: 'קולות',
    openVote: 'להצבעה',
    leadersTitle: 'השתתפות לפי רשות',
    leadersUnit: 'משתתפים',
    orbitOpenVotes: 'הצבעות פתוחות',
    orbitAuthorities: 'רשויות עם נושא פתוח',
    orbitRegistered: 'תושבים רשומים',
    titleChip: 'תַּרְאוּ · מנגנון הקונצנזוס הציבורי',
    hotspotPin: 'נחתם בפנקס',
    withheld: 'טרם נמדד',
    ledgerLine: 'כל קול נחתם בפנקס הציבורי.',
    wireToggle: 'שלד',
    designToggle: 'עיצוב',
  },
  en: {
    wordmark: 'Taruu.',
    menu: 'Menu',
    kicker: 'The public ledger',
    primaryCta: { label: 'Open votes', href: 'votes' },
    secondaryCta: { label: 'How it works', href: 'how-it-works' },
    promoLead: 'Every vote is counted in public, in its own authority.',
    promoAria: 'Participation columns in the leading authorities',
    nextAria: 'To the public agenda',
    plates: [
      {
        src: '/press/routes/route-knesset.webp',
        alt: 'Marchers climbing a ballot toward the Knesset',
        name: 'The Knesset',
      },
      {
        src: '/images/civic-engraving.png',
        alt: 'A crowd raising ballots before the column of decision',
        name: 'The decision',
      },
      {
        src: '/press/routes/route-local.webp',
        alt: 'Residents raising the neighbourhood map at the council counter',
        name: 'The council',
      },
    ],
    galleryAria: 'Choose an engraving',
    slab: {
      src: '/press/routes/route-vote.webp',
      alt: 'Residents queueing at the square’s ballot board under a red sun',
      name: 'The square',
    },
    rail: {
      src: '/images/civic-engraving.png',
      alt: 'A crowd raising ballots before the column of decision',
      name: 'The decision',
    },
    hotspots: [
      { label: 'Verified by place', href: 'how-it-works' },
      { label: '₪1 a vote', href: 'pricing' },
      { label: 'On the public ledger', href: 'treasury' },
    ],
    proofUnit: 'registered residents',
    proofLead: 'Signed up to vote on what is on the table in their own authority.',
    proofCta: { label: 'Join', href: 'sign-up' },
    valuesLead: 'A civic majority, a measurable mandate.',
    values: [
      { label: 'Transparency', href: 'treasury' },
      { label: 'The mandate', href: 'mandate' },
      { label: 'The Knesset', href: 'knesset' },
    ],
    search: 'Search an authority or topic',
    searchHref: 'explore',
    signIn: { label: 'Sign in', href: 'sign-in' },
    locale: { label: 'עב', href: '/' },
    latestKicker: 'Open now',
    latestEmpty: 'No votes are open right now.',
    ballotsUnit: 'votes',
    openVote: 'Vote',
    leadersTitle: 'Participation by authority',
    leadersUnit: 'participants',
    orbitOpenVotes: 'open votes',
    orbitAuthorities: 'authorities with an open topic',
    orbitRegistered: 'registered residents',
    titleChip: 'Taruu · the public consensus engine',
    hotspotPin: 'Signed on the ledger',
    withheld: 'Not yet measured',
    ledgerLine: 'Every vote is signed onto the public ledger.',
    wireToggle: 'Wireframe',
    designToggle: 'Design',
  },
};
