/**
 * The pricing page's words: the rate card's two rates, the no-fine-print
 * line and the founders' ask. The create-vote price is CREATE_VOTE_COST.
 */

import type { Locale } from '../i18n/config';

export interface PricingCopy {
  kicker: string;
  title: string;
  titleRed: string;
  /** Standfirst text before the ₪ price figure (ends with the ₪ glyph). */
  standfirstBefore: string;
  /** Standfirst text after the price figure. */
  standfirstAfter: string;
  participationTag: string;
  participationPrice: string;
  priceUnit: string;
  /** Spec-sheet line items under each rate block. ✓ = included. */
  participationSpec: readonly string[];
  participationNote: string;
  createTag: string;
  createSpec: readonly string[];
  createNote: string;
  trustHead: string;
  /** Mono trust line items - the "no fine print" rate-card footer. */
  trustItems: readonly string[];
  ctaTitle: string;
  ctaBody: string;
  ctaButton: string;
  arrow: string;
}

export const PRICING_COPY: Record<Locale, PricingCopy> = {
  he: {
    kicker: 'תמחור · RATE CARD',
    title: 'פשוט, שקוף,',
    titleRed: 'בלי הפתעות.',
    standfirstBefore: 'ההצבעה חינם. ₪',
    standfirstAfter: ' ליצירת הצבעה חדשה. אין מנוי, אין דמי חבר, אין אותיות קטנות.',
    participationTag: 'השתתפות בהצבעה',
    participationPrice: 'חינם',
    priceUnit: '/ הצבעה',
    participationSpec: [
      'הצבעה מאומתת בנושא מקומי, בלי תשלום',
      'זהות ומקום, מאומתים פעם אחת · קול אחד לתושב',
      'התמונה המלאה פתוחה לכולם',
    ],
    participationNote:
      'בלי תשלום ובלי חסמים. נדרש רק אימות זהות ומיקום, כדי שכל קול ישויך לתושב אמיתי אחד.',
    createTag: 'יצירת הצבעה חדשה',
    createSpec: [
      'פרסום הצבעה חדשה ברשות שלכם',
      'כולל אפשרויות בחירה ולוח זמנים לסיום',
      'מונע ספאם · שומר על איכות הנושאים',
    ],
    createNote:
      'עמלה חד-פעמית. כל הצבעה היא נושא אמיתי שמישהו עומד מאחוריו. בלי ספאם, בלי רעש.',
    trustHead: 'אין אותיות קטנות',
    trustItems: ['אין מנוי', 'אין דמי חבר', 'אין אותיות קטנות'],
    ctaTitle: 'רוצים לשמוע עוד?',
    ctaBody: 'הצטרפו לקבוצת המייסדים. בלי התחייבות ובלי תשלום מראש.',
    ctaButton: 'להצטרפות לקבוצת המייסדים',
    arrow: '←',
  },
  en: {
    kicker: 'PRICING · RATE CARD',
    title: 'Simple, transparent,',
    titleRed: 'no surprises.',
    standfirstBefore: 'Voting is free. ₪',
    standfirstAfter:
      ' (ILS) to create a new vote. No subscription, no membership fees, no fine print.',
    participationTag: 'Participating in a vote',
    participationPrice: 'Free',
    priceUnit: '/ vote',
    participationSpec: [
      'A verified vote on a local issue, at no charge',
      'Identity and place, verified once · one ballot per resident',
      'The full picture is open to everyone',
    ],
    participationNote:
      'No charge and no barriers. Only identity and location verification are required, so that every vote is tied to one real resident.',
    createTag: 'Creating a new vote',
    createSpec: [
      'Publish a new vote in your municipality',
      'Includes ballot options and a closing schedule',
      'Prevents spam · protects the quality of topics',
    ],
    createNote:
      'A one-time fee. Every vote is a real topic that someone stands behind. No spam, no noise.',
    trustHead: 'No fine print',
    trustItems: ['No subscription', 'No membership fees', 'No fine print'],
    ctaTitle: 'Want to hear more?',
    ctaBody: 'Join the founders group. No commitment and no payment up front.',
    ctaButton: 'Join the founders group',
    arrow: '→',
  },
};
