/**
 * The thesis stages' words - the score cards, the authorities, the mandate
 * sheet - shared by the backdrops and the diffusion canvas.
 */

import type { Locale } from '../i18n/config';

export interface StageCopy {
  ballotsUnit: string;
  scoresKicker: string;
  scoreGovernment: string;
  scoreRepresentation: string;
  scoreEngagement: string;
  scoreTrust: string;
  scoreUnmeasured: string;
  /** The term's name before its number: "כנסת 25". */
  knessetTerm: string;
  /** The national reading's name where no term number is known. */
  knessetScope: string;
  authoritiesKicker: string;
  mandateKicker: string;
  mandateLead: string;
  mandateEmpty: string;
  mandateEmptyNote: string;
  mandateShareUnit: string;
  demoStamp: string;
}

export const STAGE_COPY: Record<Locale, StageCopy> = {
  he: {
    ballotsUnit: 'קולות',
    scoresKicker: 'הדירוג · THE SCORE',
    scoreGovernment: 'ציון הממשלה',
    scoreRepresentation: 'ייצוגיות',
    scoreEngagement: 'מעורבות',
    scoreTrust: 'אמון',
    scoreUnmeasured: 'טרם נמדד',
    knessetTerm: 'כנסת',
    knessetScope: 'כנסת ישראל',
    authoritiesKicker: 'רשויות · AUTHORITIES',
    mandateKicker: 'המנדט האזרחי · THE MANDATE',
    mandateLead: 'הוכרע על ידי האזרחים ש-',
    mandateEmpty: 'המנדט עוד ריק.',
    mandateEmptyNote: 'ההחלטה הראשונה תיכתב כאן ברגע שהצבעה תיסגר ברוב ברור.',
    mandateShareUnit: 'רוב',
    demoStamp: 'הדגמה',
  },
  en: {
    ballotsUnit: 'votes',
    scoresKicker: 'THE SCORE',
    scoreGovernment: 'Government score',
    scoreRepresentation: 'Representation',
    scoreEngagement: 'Engagement',
    scoreTrust: 'Trust',
    scoreUnmeasured: 'Not measured yet',
    knessetTerm: 'Knesset',
    knessetScope: 'The Knesset of Israel',
    authoritiesKicker: 'AUTHORITIES',
    mandateKicker: 'THE CIVIC MANDATE',
    mandateLead: 'The residents decided that',
    mandateEmpty: 'The mandate is still empty.',
    mandateEmptyNote:
      'The first decision is written here the moment a ballot closes with a clear majority.',
    mandateShareUnit: 'majority',
    demoStamp: 'demo',
  },
};

