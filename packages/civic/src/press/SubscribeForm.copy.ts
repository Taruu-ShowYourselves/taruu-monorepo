/**
 * The subscribe form's words, shared by the form and the zero-DOM canvas
 * (which prints the field's label and its door, and leaves the form itself
 * to the site).
 */

import type { Locale } from '../i18n/config';

export interface SubscribeFormCopy {
  invalidEmail: string;
  successFallback: string;
  failFallback: string;
  networkFail: string;
  fieldKicker: string;
  emailLabel: string;
  sending: string;
  submit: string;
}

export const SUBSCRIBE_FORM_COPY: Record<Locale, SubscribeFormCopy> = {
  he: {
    invalidEmail: 'כתובת האימייל לא נראית תקינה. בדקו ונסו שוב.',
    successFallback: 'אתם בפנים. נעדכן אתכם ברגע שההצבעה תיפתח.',
    failFallback: 'משהו השתבש. נסו שוב.',
    networkFail: 'משהו השתבש אצלנו, לא אצלכם. נסו שוב בעוד רגע.',
    fieldKicker: 'האימייל שלכם · FIELD 01',
    emailLabel: 'כתובת אימייל',
    sending: 'שולח',
    submit: 'הירשמו',
  },
  en: {
    invalidEmail: 'That email address does not look right. Check it and try again.',
    successFallback: 'You’re in. We’ll let you know the moment the vote opens.',
    failFallback: 'Something went wrong. Try again.',
    networkFail: 'Something went wrong on our end, not yours. Try again in a moment.',
    fieldKicker: 'Your email · FIELD 01',
    emailLabel: 'Email address',
    sending: 'Sending',
    submit: 'Subscribe',
  },
};
