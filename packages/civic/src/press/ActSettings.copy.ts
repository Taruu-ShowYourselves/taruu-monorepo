/**
 * The settings desks' words (docs/SITE_BENTO.md §5, §6): profile,
 * municipality and notifications in both locales, and the words the bento
 * print adds to every settings page (the shelf of sibling pages, the plate's
 * notch, the rail's notes). Security and social connections stay Hebrew-only
 * in their own pages; only what the print adds to them lives here.
 */

import type { NotificationSettings } from '@sync/shared';
import type { Locale } from '../i18n/config';
import { questionsOpened } from '../living-consensus/consent';
import type { BentoPlate } from './Bento.copy';

/** The settings pages, in the shelf's reading order. */
export const SETTINGS_PAGES = [
  'profile',
  'municipality',
  'notifications',
  'breakdown',
  'security',
  'social-connections',
] as const;

export type SettingsPage = (typeof SETTINGS_PAGES)[number];

/**
 * The pages the shelf lists: every one, but the breakdown's questions only
 * once a notice has been approved (docs/LIVE_TALLY.md §4.2), and from then
 * on for good, so the way to withdraw stays listed.
 */
export const shelfPages = (opened: boolean = questionsOpened()): readonly SettingsPage[] =>
  SETTINGS_PAGES.filter((page) => page !== 'breakdown' || opened);

/** The rail's shelf: the sibling settings pages, one link each. */
export interface SettingsShelfCopy {
  readonly kicker: string;
  /** The shelf's accessible name. */
  readonly label: string;
  readonly pages: Readonly<Record<SettingsPage, string>>;
}

export const SETTINGS_SHELF_COPY: Record<Locale, SettingsShelfCopy> = {
  he: {
    kicker: 'ההגדרות שלכם',
    label: 'דפי ההגדרות',
    pages: {
      profile: 'פרופיל אישי',
      municipality: 'רשות מקומית',
      notifications: 'התראות',
      breakdown: 'השאלות לפילוח',
      security: 'אבטחת החשבון',
      'social-connections': 'רשתות חברתיות',
    },
  },
  en: {
    kicker: 'Your settings',
    label: 'Settings pages',
    pages: {
      profile: 'Personal profile',
      municipality: 'Municipality',
      notifications: 'Notifications',
      breakdown: 'Breakdown questions',
      security: 'Account security',
      'social-connections': 'Social networks',
    },
  },
};

export interface ProfileCopy {
  readonly loading: string;
  readonly kicker: string;
  readonly titleLead: string;
  readonly titleRed: string;
  readonly standfirst: string;
  readonly dismissLabel: string;
  readonly loadError: string;
  readonly saveSuccess: string;
  readonly saveError: string;
  readonly avatarTitle: string;
  readonly avatarNote: string;
  readonly firstNameLabel: string;
  readonly lastNameLabel: string;
  readonly phoneLabel: string;
  readonly cityLabel: string;
  readonly cityPlaceholder: string;
  readonly cityHint: string;
  readonly saving: string;
  readonly save: string;
  readonly backToDashboard: string;
  /** Direction-semantic back glyph: mirrored between RTL and LTR. */
  readonly backArrow: string;
}

export const PROFILE_COPY: Record<Locale, ProfileCopy> = {
  he: {
    loading: 'טוען…',
    kicker: 'פרופיל אישי · PROFILE',
    titleLead: 'הפרטים',
    titleRed: 'שלכם.',
    standfirst:
      'עדכנו את שמכם ופרטי הקשר. המדינה קבועה על ישראל (פיילוט במדינה אחת). העיר ניתנת לעריכה.',
    dismissLabel: 'סגור',
    loadError: 'שגיאה בטעינת הפרופיל',
    saveSuccess: 'הפרופיל עודכן בהצלחה.',
    saveError: 'שגיאה בשמירת הפרופיל',
    avatarTitle: 'תמונת הפרופיל',
    avatarNote: 'התמונה מסונכרנת מחשבון Google שלכם ואינה ניתנת לעריכה כאן.',
    firstNameLabel: 'שם פרטי',
    lastNameLabel: 'שם משפחה',
    phoneLabel: 'טלפון',
    cityLabel: 'עיר',
    cityPlaceholder: 'עיר מגורים',
    cityHint: 'ישראל · פיילוט במדינה אחת',
    saving: 'שומר…',
    save: 'שמירת שינויים',
    backToDashboard: 'חזרה ללוח הבקרה',
    backArrow: '←',
  },
  en: {
    loading: 'Loading…',
    kicker: 'Personal profile · PROFILE',
    titleLead: 'Your',
    titleRed: 'details.',
    standfirst:
      'Update your name and contact details. The country is fixed to Israel (a one-country pilot). The city can be edited.',
    dismissLabel: 'Close',
    loadError: 'Error loading the profile',
    saveSuccess: 'Profile updated successfully.',
    saveError: 'Error saving the profile',
    avatarTitle: 'Profile photo',
    avatarNote: 'The photo is synced from your Google account and cannot be edited here.',
    firstNameLabel: 'First name',
    lastNameLabel: 'Last name',
    phoneLabel: 'Phone',
    cityLabel: 'City',
    cityPlaceholder: 'City of residence',
    cityHint: 'Israel · one-country pilot',
    saving: 'Saving…',
    save: 'Save changes',
    backToDashboard: 'Back to the dashboard',
    backArrow: '→',
  },
};

/**
 * The breakdown questions' page (docs/LIVE_TALLY.md §4.2). The notice and its
 * boxes are the notice's own words (BreakdownNotice.copy.ts), approved with
 * it; the questions' and the choices' names are the breakdown's
 * (Breakdown.copy.ts). These are the page's: its head, its buttons, its
 * states and its rail.
 */
export interface BreakdownSettingsCopy {
  readonly loading: string;
  readonly kicker: string;
  readonly title: string;
  readonly standfirst: string;
  readonly dismissLabel: string;
  readonly loadError: string;
  /** While no notice is approved: the notice prints, the questions stay closed. */
  readonly draft: string;
  /** No notice to print: the questions stay closed, a kept row can still be withdrawn. */
  readonly noNotice: string;
  /** The questions' group, for a screen reader. */
  readonly questionsLabel: string;
  readonly preferNot: string;
  /** The age box without a verified document: closed, and why. */
  readonly noDocument: string;
  readonly verifyDocument: string;
  readonly save: string;
  readonly saving: string;
  readonly saved: string;
  readonly saveError: string;
  /** A save another page or a withdrawal overtook. */
  readonly stale: string;
  readonly withdraw: string;
  readonly withdrawQuestion: string;
  readonly withdrawConfirm: string;
  readonly withdrawKeep: string;
  readonly withdrawn: string;
  readonly withdrawError: string;
  readonly statusKicker: string;
  /** The answers the row keeps, listed for the resident to inspect. */
  readonly keptLabel: string;
  /** How a kept age choice reads: counted from the verified document. */
  readonly fromDocument: string;
  /** A kept answer the table no longer takes, in its stored words. */
  readonly retired: (dimension: string, value: string) => string;
  readonly counted: (since: string) => string;
  readonly notCounted: string;
  /** A consent under a notice that no longer counts. */
  readonly lapsed: string;
  /** Beside a lapsed consent, while the questions are open. */
  readonly consentAgain: string;
  readonly withdrawNote: string;
}

export const BREAKDOWN_SETTINGS_COPY: Record<Locale, BreakdownSettingsCopy> = {
  he: {
    loading: 'טוענים את השאלות לפילוח',
    kicker: 'הפילוח שלכם',
    title: 'השאלות לפילוח',
    standfirst: 'לצד כל תוצאה מודפס איך ענו קבוצות של תושבים. כאן בוחרים אם להיספר, ובאילו קבוצות.',
    dismissLabel: 'סגירת ההודעה',
    loadError: 'לא הצלחנו לקרוא את השאלות כרגע.',
    draft: 'ההודעה ממתינה לאישור. השאלות ייפתחו כשהיא תאושר.',
    noNotice: 'אין כרגע הודעה פתוחה, ולכן השאלות סגורות.',
    questionsLabel: 'השאלות',
    preferNot: 'מעדיפים לא לומר',
    noDocument: 'אין בחשבון תעודה מזהה מאומתת, ולכן הגיל אינו נספר.',
    verifyDocument: 'לאמת תעודה מזהה',
    save: 'לשמור את התשובות',
    saving: 'שומרים',
    saved: 'התשובות נשמרו.',
    saveError: 'השמירה לא הצליחה. נסו שוב.',
    stale: 'התשובות השתנו מאז שהעמוד נטען. טענו אותו מחדש ונסו שוב.',
    withdraw: 'לבטל את ההסכמה ולמחוק את התשובות',
    withdrawQuestion: 'למחוק את התשובות ואת ההסכמה? הצבעות מעכשיו לא ייכנסו לשום פילוח.',
    withdrawConfirm: 'למחוק עכשיו',
    withdrawKeep: 'לא, להשאיר',
    withdrawn: 'התשובות וההסכמה נמחקו.',
    withdrawError: 'המחיקה לא הצליחה. נסו שוב.',
    statusKicker: 'מה נשמר עכשיו',
    keptLabel: 'התשובות השמורות',
    fromDocument: 'מתוך התעודה המזהה',
    retired: (dimension, value) =>
      `${dimension}: ${value}. התשובה הזו כבר אינה נשאלת, והשמירה הבאה תמחק אותה.`,
    counted: (since) => `נספרים בפילוח מאז ${since}.`,
    notCounted: 'לא נספרים בשום פילוח.',
    lapsed: 'ההסכמה ניתנה להודעה שאינה בתוקף, ולכן אינה נספרת.',
    consentAgain: 'אפשר להסכים מחדש.',
    withdrawNote: 'ביטול מוחק את התשובות מיד. ספירות שכבר נצברו נשארות, בלי שמות.',
  },
  en: {
    loading: 'Loading the breakdown questions',
    kicker: 'Your breakdown',
    title: 'The breakdown questions',
    standfirst:
      'Beside each result prints how groups of residents answered. Here you choose whether to be counted, and in which groups.',
    dismissLabel: 'Dismiss the message',
    loadError: 'The questions could not be read right now.',
    draft: 'The notice awaits approval. The questions open once it is approved.',
    noNotice: 'No notice is open right now, so the questions are closed.',
    questionsLabel: 'The questions',
    preferNot: 'Prefer not to say',
    noDocument: 'Your account holds no verified identity document, so your age is not counted.',
    verifyDocument: 'Verify an identity document',
    save: 'Save the answers',
    saving: 'Saving',
    saved: 'The answers were saved.',
    saveError: 'The answers could not be saved. Try again.',
    stale: 'The answers changed since this page loaded. Reload it and try again.',
    withdraw: 'Withdraw consent and delete the answers',
    withdrawQuestion: 'Delete the answers and the consent? Ballots from now on join no breakdown.',
    withdrawConfirm: 'Delete now',
    withdrawKeep: 'No, keep them',
    withdrawn: 'The answers and the consent were deleted.',
    withdrawError: 'The answers could not be deleted. Try again.',
    statusKicker: 'What is kept now',
    keptLabel: 'The answers kept',
    fromDocument: 'From the identity document',
    retired: (dimension, value) =>
      `${dimension}: ${value}. This answer is no longer asked, and the next save deletes it.`,
    counted: (since) => `Counted in breakdowns since ${since}.`,
    notCounted: 'Counted in no breakdown.',
    lapsed: 'Your consent was given under a notice no longer in force, so it counts nothing.',
    consentAgain: 'You can consent again.',
    withdrawNote:
      'Withdrawing deletes the answers at once. Counts already made stay, with no names.',
  },
};

export interface MunicipalityCopy {
  readonly loading: string;
  readonly kicker: string;
  readonly titleLead: string;
  readonly titleRed: string;
  readonly standfirst: string;
  readonly dismissLabel: string;
  readonly loadError: string;
  readonly saveSuccess: string;
  readonly saveError: string;
  readonly fieldLabel: string;
  readonly fieldPlaceholder: string;
  readonly noOptions: string;
  readonly saving: string;
  readonly save: string;
  readonly backToDashboard: string;
  /** Direction-semantic back glyph: mirrored between RTL and LTR. */
  readonly backArrow: string;
  /** The rail: the municipality the profile holds now, read from the last load or save. */
  readonly savedKicker: string;
  readonly savedEmpty: string;
  /** Shown while the field differs from the saved municipality. */
  readonly unsavedNote: string;
}

export const MUNICIPALITY_COPY: Record<Locale, MunicipalityCopy> = {
  he: {
    loading: 'טוען…',
    kicker: 'רשות מקומית · MUNICIPALITY',
    titleLead: 'הרשות',
    titleRed: 'שלכם.',
    standfirst: 'הרשות המקומית קובעת אילו הצבעות רלוונטיות עבורכם ואיפה קולכם נספר.',
    dismissLabel: 'סגור',
    loadError: 'שגיאה בטעינת הפרופיל',
    saveSuccess: 'הרשות המקומית עודכנה בהצלחה.',
    saveError: 'שגיאה בשמירה',
    fieldLabel: 'רשות מקומית',
    fieldPlaceholder: 'חפשו רשות…',
    noOptions: 'לא נמצאה רשות',
    saving: 'שומר…',
    save: 'שמירת שינויים',
    backToDashboard: 'חזרה ללוח הבקרה',
    backArrow: '←',
    savedKicker: 'שמורה בפרופיל',
    savedEmpty: 'עוד לא נבחרה רשות.',
    unsavedNote: 'הבחירה החדשה תישמר כשתלחצו על שמירת שינויים.',
  },
  en: {
    loading: 'Loading…',
    kicker: 'MUNICIPALITY',
    titleLead: 'Your',
    titleRed: 'municipality.',
    standfirst:
      'Your municipality determines which votes are relevant to you and where your voice is counted.',
    dismissLabel: 'Close',
    loadError: 'Error loading the profile',
    saveSuccess: 'Municipality updated successfully.',
    saveError: 'Error saving',
    fieldLabel: 'Municipality',
    fieldPlaceholder: 'Search for a municipality…',
    noOptions: 'No municipality found',
    saving: 'Saving…',
    save: 'Save changes',
    backToDashboard: 'Back to the dashboard',
    backArrow: '→',
    savedKicker: 'Saved in your profile',
    savedEmpty: 'No municipality chosen yet.',
    unsavedNote: 'Your new choice is saved when you press Save changes.',
  },
};

export interface NotificationRow {
  readonly key: keyof NotificationSettings;
  readonly label: string;
  readonly description: string;
}

export interface NotificationsCopy {
  readonly loading: string;
  readonly kicker: string;
  readonly titleLead: string;
  readonly titleRed: string;
  readonly standfirst: string;
  readonly dismissLabel: string;
  readonly toggleSegments: { value: 'on' | 'off'; label: string }[];
  readonly rows: readonly NotificationRow[];
  readonly loadError: string;
  readonly saveSuccess: string;
  readonly saveError: string;
  readonly saving: string;
  readonly save: string;
  readonly backToDashboard: string;
  /** Direction-semantic back glyph: mirrored between RTL and LTR. */
  readonly backArrow: string;
  /** The rail: how many of the switches are on, as the page holds them now. */
  readonly onKicker: string;
  readonly onOf: string;
  readonly saveNote: string;
}

export const NOTIFICATIONS_COPY: Record<Locale, NotificationsCopy> = {
  he: {
    loading: 'טוען…',
    kicker: 'התראות · NOTIFICATIONS',
    titleLead: 'מה ש',
    titleRed: 'חשוב לכם.',
    standfirst: 'בחרו אילו עדכונים תרצו לקבל. תוכלו לשנות זאת בכל עת.',
    dismissLabel: 'סגור',
    toggleSegments: [
      { value: 'on', label: 'פעיל' },
      { value: 'off', label: 'כבוי' },
    ],
    rows: [
      {
        key: 'newVotes',
        label: 'הצבעות חדשות',
        description: 'התראה כשנפתחת הצבעה חדשה ברשות שלכם.',
      },
      {
        key: 'voteEnding',
        label: 'הצבעות שמסתיימות',
        description: 'תזכורת לפני שהצבעה שאתם עוקבים אחריה נסגרת.',
      },
      {
        key: 'voteResults',
        label: 'תוצאות הצבעה',
        description: 'עדכון כשמתפרסמות תוצאות של הצבעה שהשתתפתם בה.',
      },
      {
        key: 'marketing',
        label: 'עדכוני מוצר',
        description: 'הודעות על שינויים ותכונות חדשות בתַּרְאוּ.',
      },
    ],
    loadError: 'שגיאה בטעינת ההגדרות',
    saveSuccess: 'העדפות ההתראות נשמרו.',
    saveError: 'שגיאה בשמירה',
    saving: 'שומר…',
    save: 'שמירת העדפות',
    backToDashboard: 'חזרה ללוח הבקרה',
    backArrow: '←',
    onKicker: 'עדכונים פעילים',
    onOf: 'מתוך',
    saveNote: 'השינויים נשמרים בלחיצה על שמירת העדפות.',
  },
  en: {
    loading: 'Loading…',
    kicker: 'NOTIFICATIONS',
    titleLead: 'What ',
    titleRed: 'matters to you.',
    standfirst: 'Choose which updates you would like to receive. You can change this at any time.',
    dismissLabel: 'Close',
    toggleSegments: [
      { value: 'on', label: 'On' },
      { value: 'off', label: 'Off' },
    ],
    rows: [
      {
        key: 'newVotes',
        label: 'New votes',
        description: 'An alert when a new vote opens in your municipality.',
      },
      {
        key: 'voteEnding',
        label: 'Votes closing soon',
        description: 'A reminder before a vote you follow closes.',
      },
      {
        key: 'voteResults',
        label: 'Vote results',
        description: 'An update when the results of a vote you took part in are published.',
      },
      {
        key: 'marketing',
        label: 'Product updates',
        description: 'News about changes and new features in Taruu.',
      },
    ],
    loadError: 'Error loading the settings',
    saveSuccess: 'Notification preferences saved.',
    saveError: 'Error saving',
    saving: 'Saving…',
    save: 'Save preferences',
    backToDashboard: 'Back to the dashboard',
    backArrow: '→',
    onKicker: 'Updates switched on',
    onOf: 'of',
    saveNote: 'Changes are kept when you press Save preferences.',
  },
};

/** What the print adds to the Hebrew-only security page. */
export interface SecurityPrintCopy {
  /** The signed-out state: what the page holds, and the way in. */
  readonly gatedNote: string;
  readonly signIn: string;
  /** Under the events list: what it covers (`listOwnSecurityEvents(userId, 20)`). */
  readonly eventsNote: string;
}

export const SECURITY_PRINT_COPY: Record<Locale, SecurityPrintCopy> = {
  he: {
    gatedNote: 'בדף הזה: אימות דו-שלבי, קודי שחזור ופעילות האבטחה האחרונה בחשבון.',
    signIn: 'כניסה לחשבון',
    eventsNote: 'עד עשרים האירועים האחרונים, של החשבון שלכם בלבד.',
  },
  en: {
    gatedNote: 'On this page: two-step verification, recovery codes and the account’s recent security events.',
    signIn: 'Sign in',
    eventsNote: 'Up to the twenty most recent events, on your account only.',
  },
};

/**
 * The verified-voter certificate as a plate (public/images/certificates),
 * for the social-connections desk, where the identity score is built.
 */
export const VOTER_SEAL_PLATE: Record<Locale, BentoPlate> = {
  he: {
    src: '/images/certificates/verified_voter.png',
    alt: 'חותם עגול: יד מטילה לקלפי פתק מסומן בוי, בתוך זר עלי דפנה',
    name: 'חותם המצביע',
  },
  en: {
    src: '/images/certificates/verified_voter.png',
    alt: 'A round seal: a hand drops a ticked ballot into the box, inside a laurel wreath',
    name: 'The voter’s seal',
  },
};
