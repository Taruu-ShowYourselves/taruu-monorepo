/**
 * The live style control's words ("עיצוב חי"), shared by the site's control
 * and the diffusion canvas's looks (docs/REAL_TIME_DIFFUSION_UI.md §13.2).
 */

import type { Locale } from '../i18n/config';

/** Where a restyle stands, as the control reports it. */
export type RestyleStatus =
  | 'off'
  | 'requesting'
  | 'connecting'
  | 'streaming'
  | 'reconnecting'
  | 'unsupported'
  | 'denied';

export interface LiveStyleCopy {
  toggle: string;
  off: string;
  label: string;
  /*
   * The disclosure (R9), said before capture and composed from what the
   * catalogue says of each style: printed on this device (with or without a
   * reduced picture going out for the model's texture), or sent whole to
   * the style service - as every style is on a device that cannot print it.
   */
  printedHere: string;
  printedHereTextured: string;
  servedWhereUnprinted: string;
  servedAll: string;
  neverCaptured: string;
  requestingLocal: string;
  requestingTextured: string;
  status: Record<RestyleStatus, string>;
}

export const LIVE_STYLE_COPY: Record<Locale, LiveStyleCopy> = {
  he: {
  toggle: 'עיצוב חי',
  off: 'כבוי',
  label: 'עיצוב חי של האתר',
  printedHere: 'הסגנונות מודפסים במכשיר הזה, ותמונת הדף נשארת בו.',
    printedHereTextured:
      'הסגנונות מודפסים במכשיר הזה, ותמונה מוקטנת של הדף נשלחת לשירות העיצוב בשביל המרקם.',
    servedWhereUnprinted:
      'סגנון שהמכשיר הזה אינו יכול להדפיס שולח את תמונת הדף לשירות העיצוב בכל רגע.',
  servedAll: 'הסגנונות שולחים את תמונת הדף לשירות העיצוב בכל רגע.',
  neverCaptured: 'דפי חשבון, תשלום וזיהוי לעולם אינם נלכדים.',
  requestingLocal: 'ממתין לאישור שיתוף הלשונית… ההדפסה נשארת במכשיר הזה.',
    requestingTextured:
      'ממתין לאישור שיתוף הלשונית… ההדפסה במכשיר הזה, ותמונה מוקטנת של הדף תישלח לשירות העיצוב.',
  status: {
      off: '',
      requesting: 'ממתין לאישור שיתוף הלשונית… תמונת הדף תישלח לשירות העיצוב.',
      connecting: 'מתחבר…',
      streaming: 'חי',
      reconnecting: 'מתחבר מחדש…',
      unsupported: 'לא נתמך בדפדפן הזה',
      denied: 'השיתוף לא אושר',
    },
  },
  en: {
  toggle: 'Live style',
  off: 'Off',
  label: 'Live site style',
  printedHere: 'Styles print on this device, and the page picture stays on it.',
    printedHereTextured:
      'Styles print on this device, and a reduced picture of the page goes to the style service for their texture.',
    servedWhereUnprinted:
      'A style this device cannot print sends a picture of the page to the style service continuously.',
  servedAll: 'Styles send a picture of the page to the style service continuously.',
  neverCaptured: 'Account, payment and identity pages are never captured.',
  requestingLocal: 'Waiting for tab-share permission… printing stays on this device.',
    requestingTextured:
      'Waiting for tab-share permission… printing stays on this device; a reduced picture of the page goes to the style service.',
  status: {
      off: '',
      requesting:
        'Waiting for tab-share permission… the page picture will go to the style service.',
      connecting: 'Connecting…',
      streaming: 'Live',
      reconnecting: 'Reconnecting…',
      unsupported: 'Not supported in this browser',
      denied: 'Sharing was not allowed',
    },
  },
};
