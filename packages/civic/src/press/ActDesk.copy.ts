/**
 * The personal desk's words (docs/SITE_BENTO.md §5, §6): what the bento
 * print of /dashboard, /onboarding and /verification adds around each page's
 * own copy. Each page keeps its existing lines; this module holds only the
 * rail and the states the print introduced. Every sentence is checked
 * against the code it describes:
 *   - onboarding saves `municipality` and, when given, `municipalityRating`
 *     (PATCH /api/user/profile), then follows the saved post-auth redirect or
 *     goes to /dashboard;
 *   - the phone code marks the number verified only when it reached the
 *     handset (docs: /api/user/phone/verify);
 *   - the document step posts the confirmed fields and the face-match result,
 *     never the photo or the selfie (DocumentScanStep);
 *   - the presence step reads the location once and posts it to
 *     /api/verification/check-in, which checks it against the authority.
 */

import type { Locale } from '../i18n/config';

/** One step's rail: what the step does and why it is asked. */
export interface DeskStepRail {
  readonly title: string;
  readonly does: string;
  readonly why: string;
}

export interface DashboardDeskCopy {
  /** The rail tile that carries the next step. */
  readonly nextKicker: string;
  /** The rail tile with the two standing actions. */
  readonly actionsKicker: string;
  /** Above the three personal figures in the slab. */
  readonly figuresKicker: string;
  /** A personal figure the stats read could not vouch for. */
  readonly figureWithheld: string;
  /** The city foot when the city read printed no open vote. */
  readonly cityEmpty: (city: string) => string;
  /** The city foot when no municipality is set yet. */
  readonly cityUnset: string;
}

export const DASHBOARD_DESK_COPY: Record<Locale, DashboardDeskCopy> = {
  he: {
    nextKicker: 'הצעד הבא',
    actionsKicker: 'להצביע או להציע',
    figuresKicker: 'ההצבעות שלכם במספרים',
    figureWithheld: 'לא נטען',
    cityEmpty: (city) => `אין כרגע הצבעות פתוחות להצגה ב${city}.`,
    cityUnset: 'בחרו רשות מקומית, וההצבעות הפתוחות בה יופיעו כאן.',
  },
  en: {
    nextKicker: 'Your next step',
    actionsKicker: 'Vote or propose',
    figuresKicker: 'Your votes in figures',
    figureWithheld: 'Not loaded',
    cityEmpty: (city) => `No open votes to show in ${city} right now.`,
    cityUnset: 'Choose your municipality and its open votes will appear here.',
  },
};

export interface StepFrameCopy {
  /** Over the rail's ink tile. */
  readonly doesKicker: string;
  /** Over the rail's reason tile. */
  readonly whyKicker: string;
  /** "Step n of total", set into the plate. */
  readonly stepOf: (n: number, total: number) => string;
}

export interface OnboardingDeskCopy extends StepFrameCopy {
  /** One rail per step, in the stepper's order. */
  readonly steps: readonly [DeskStepRail, DeskStepRail, DeskStepRail];
}

export const ONBOARDING_DESK_COPY: Record<Locale, OnboardingDeskCopy> = {
  he: {
    doesKicker: 'בשלב הזה',
    whyKicker: 'למה שואלים',
    stepOf: (n, total) => `שלב ${n} מתוך ${total}`,
    steps: [
      {
        title: 'פתיחה',
        does: 'בוחרים רשות מקומית, ואם רוצים מדרגים אותה. משם ממשיכים ללוח האישי, או לעמוד שאליו הייתם בדרך.',
        why: 'הרשות שתבחרו קובעת אילו הצבעות מקומיות יופיעו אצלכם.',
      },
      {
        title: 'הרשות שלכם',
        does: 'בוחרים את העיר או המועצה מתוך הרשימה. אפשר לחפש לפי שם.',
        why: 'הרשות נשמרת בפרופיל וקובעת אילו הצבעות מקומיות תראו. אפשר לשנות אותה אחר כך בהגדרות.',
      },
      {
        title: 'שביעות רצון',
        does: 'דירוג אחד של הרשות, מ-1 עד 5. אפשר גם לדלג.',
        why: 'הדירוג נשמר בפרופיל כנקודת פתיחה. בלי דירוג נשמרת רק הרשות.',
      },
    ],
  },
  en: {
    doesKicker: 'In this step',
    whyKicker: 'Why we ask',
    stepOf: (n, total) => `Step ${n} of ${total}`,
    steps: [
      {
        title: 'Welcome',
        does: 'You choose your local authority and, if you like, rate it. Then you go on to your dashboard, or to the page you were heading to.',
        why: 'The authority you choose decides which local votes you see.',
      },
      {
        title: 'Your authority',
        does: 'Pick your city or council from the list. You can search by name.',
        why: 'The authority is saved to your profile and decides which local votes you see. You can change it later in settings.',
      },
      {
        title: 'Satisfaction',
        does: 'One rating of your authority, from 1 to 5. You can also skip it.',
        why: 'The rating is saved to your profile as a starting point. Skip it and only the authority is saved.',
      },
    ],
  },
};

/** The verification page's local flow, as the page names it. */
export type VerificationFlow = 'phone' | 'otp' | 'document' | 'gps' | 'done';

export interface VerificationDeskCopy extends StepFrameCopy {
  readonly steps: Record<VerificationFlow, DeskStepRail>;
  /** Over the list of what the check does look at. */
  readonly checksKicker: string;
}

export const VERIFICATION_DESK_COPY: Record<Locale, VerificationDeskCopy> = {
  he: {
    doesKicker: 'בשלב הזה',
    whyKicker: 'למה שואלים',
    stepOf: (n, total) => `שלב ${n} מתוך ${total}`,
    checksKicker: 'מה כן בודקים',
    steps: {
      phone: {
        title: 'קוד לטלפון',
        does: 'מזינים מספר טלפון, ושולחים אליו קוד חד-פעמי.',
        why: 'המספר נשמר בחשבון כשהקוד מתקבל. הוא נחשב מאומת רק כשהקוד הגיע לטלפון עצמו.',
      },
      otp: {
        title: 'הקלדת הקוד',
        does: 'מקלידים את הקוד שקיבלתם. אם המספר שגוי, אפשר לחזור ולשנות אותו.',
        why: 'רק קוד שנשלח והוקלד בחזרה פותח את השלב הבא.',
      },
      document: {
        title: 'סריקת תעודה',
        does: 'הסריקה וההשוואה לסלפי רצות על המכשיר. נשלחים רק הפרטים שאישרתם ותוצאת ההשוואה, לא הצילום ולא הסלפי.',
        why: 'מספר זהות אחד יכול להיות מאומת בחשבון אחד בלבד.',
      },
      gps: {
        title: 'בדיקת נוכחות',
        does: 'הדפדפן קורא את המיקום פעם אחת ושולח אותו לבדיקה מול תחום הרשות.',
        why: 'הצבעה מקומית שייכת לתושבי הרשות, והבדיקה הזאת היא ההוכחה לתושבוּת.',
      },
      done: {
        title: 'מה הלאה',
        does: 'הכפתור מוביל להצבעות הפעילות, או חזרה להצבעה שממנה הגעתם.',
        why: 'בלוח האישי מופיעים ציון הזהות והשלבים שנותרו.',
      },
    },
  },
  en: {
    doesKicker: 'In this step',
    whyKicker: 'Why we ask',
    stepOf: (n, total) => `Step ${n} of ${total}`,
    checksKicker: 'What we do check',
    steps: {
      phone: {
        title: 'A code to your phone',
        does: 'You enter a phone number and we send a one-time code to it.',
        why: 'The number is saved to the account once the code is accepted. It counts as verified only when the code reached the phone itself.',
      },
      otp: {
        title: 'Typing the code',
        does: 'Type the code you received. If the number was wrong, you can go back and change it.',
        why: 'Only a code that was sent and typed back opens the next step.',
      },
      document: {
        title: 'Document scan',
        does: 'The scan and the selfie match run on your device. Only the details you confirm and the match result are sent, never the photo or the selfie.',
        why: 'One ID number can be verified on one account only.',
      },
      gps: {
        title: 'Presence check',
        does: 'Your browser reads your location once and sends it to be checked against the authority’s area.',
        why: 'A local vote belongs to the authority’s residents, and this check is the proof of residency.',
      },
      done: {
        title: 'What next',
        does: 'The button takes you to the active votes, or back to the vote you came from.',
        why: 'Your dashboard shows your identity score and any steps left.',
      },
    },
  },
};
