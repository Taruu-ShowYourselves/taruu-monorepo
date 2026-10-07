/**
 * The money, legal and not-found pages' words in the bento print
 * (docs/SITE_BENTO.md §5, §6). Each page keeps the copy it already carries;
 * this module holds only what the bento adds around it, and the strings that
 * two of these pages share so neither restates the other.
 */

import type { Locale } from '../i18n/config';

export type MerchOrderStatusKey = 'pending' | 'paid' | 'fulfilling' | 'shipped' | 'cancelled' | 'failed';

export interface MoneyCopy {
  readonly coin: {
    /** Read under the live count of BAGS on the market. */
    readonly countLabel: string;
    readonly economicsCta: string;
  };
  readonly treasury: {
    readonly loadingLabel: string;
    readonly errorText: string;
  };
  readonly store: {
    readonly cartLabel: string;
    readonly cartUnit: string;
    readonly cartCta: string;
    readonly catalogueTitle: string;
    readonly shippingKicker: string;
    readonly shippingLead: string;
    readonly printTag: string;
    readonly trustFulfilment: string;
    readonly trustPayment: string;
  };
  readonly cart: {
    readonly loadingLabel: string;
  };
  readonly thankYou: {
    readonly kicker: string;
    readonly headline: string;
    readonly headlineRed: string;
    readonly standfirst: string;
    readonly standfirstMock: string;
    readonly receiptKicker: string;
    readonly orderNo: string;
    readonly status: string;
    readonly items: string;
    readonly shipping: string;
    readonly free: string;
    readonly total: string;
    readonly statuses: Record<MerchOrderStatusKey, string>;
    readonly mockStatus: string;
    readonly loading: string;
    readonly footer: string;
    readonly backCta: string;
  };
  readonly legal: {
    readonly kicker: string;
    readonly tocLabel: string;
    readonly tocAria: string;
  };
  readonly notFound: {
    readonly kicker: string;
    readonly headline: string;
    readonly lede: string;
    readonly homeCta: string;
  };
}

export const MONEY_COPY: Record<Locale, MoneyCopy> = {
  he: {
    coin: {
      countLabel: 'BAGS פתוחים בשוק',
      economicsCta: 'לקרוא איך הכלכלה עובדת',
    },
    treasury: {
      loadingLabel: 'טוען את הקרן',
      errorText: 'לא הצלחנו לקרוא את הקרן כרגע. המספרים יחזרו כשהקריאה תצליח.',
    },
    store: {
      cartLabel: 'העגלה',
      cartUnit: 'פריטים בעגלה',
      cartCta: 'פתחו את העגלה',
      catalogueTitle: 'הקטלוג',
      shippingKicker: 'משלוח',
      shippingLead: 'משלוח חינם להזמנה מעל הסכום הזה.',
      printTag: 'הדפס מערכת',
      trustFulfilment: 'הדפסה לפי הזמנה. נשלח תוך 7–14 ימי עסקים.',
      trustPayment: 'תשלום מאובטח בשקלים · חשבונית מס נשלחת במייל.',
    },
    cart: {
      loadingLabel: 'טוען את העגלה',
    },
    thankYou: {
      kicker: 'אישור הזמנה · CONFIRMED',
      headline: 'ההזמנה',
      headlineRed: 'התקבלה.',
      standfirst:
        'תודה. ההזמנה נקלטה והתשלום אושר. שותף ההדפסה-לפי-הזמנה מתחיל בהכנה, וחשבונית מס כבר בדרך למייל שלכם.',
      standfirstMock:
        'זוהי הדגמה, לא בוצע חיוב. בסביבת הייצור ההזמנה נשמרת, התשלום מאומת מול הספק, וחשבונית מס נשלחת למייל.',
      receiptKicker: 'פרטי הזמנה · ORDER',
      orderNo: 'מספר הזמנה',
      status: 'סטטוס',
      items: 'פריטים',
      shipping: 'משלוח',
      free: 'חינם',
      total: 'סך הכול',
      statuses: {
        pending: 'ממתין לתשלום',
        paid: 'שולם · בהכנה',
        fulfilling: 'בהכנה אצל שותף ההדפסה',
        shipped: 'נשלח',
        cancelled: 'בוטל',
        failed: 'התשלום נכשל',
      },
      mockStatus: 'הדגמה · לא חויב',
      loading: 'טוען פרטי הזמנה…',
      footer: 'שילוח תוך 7–14 ימי עסקים · חשבונית מס נשלחה במייל.',
      backCta: 'חזרה לחנות',
    },
    legal: {
      kicker: 'מסמך משפטי · IMPRINT',
      tocLabel: 'בעמוד זה · INDEX',
      tocAria: 'ניווט בסעיפים',
    },
    notFound: {
      kicker: '404 · תיקון מערכת',
      headline: 'העמוד הזה לא ירד לדפוס.',
      lede: 'הכתובת שהגעתם אליה לא קיימת במהדורה. ייתכן שהקישור ישן, או שהעמוד עבר.',
      homeCta: 'לעמוד הראשי',
    },
  },
  en: {
    coin: {
      countLabel: 'BAGS open on the market',
      economicsCta: 'Read how the economics work',
    },
    treasury: {
      loadingLabel: 'Loading the fund',
      errorText: 'We could not read the fund right now. The figures return once the read succeeds.',
    },
    store: {
      cartLabel: 'Cart',
      cartUnit: 'items in the cart',
      cartCta: 'Open the cart',
      catalogueTitle: 'The catalogue',
      shippingKicker: 'Shipping',
      shippingLead: 'Free shipping on an order over this amount.',
      printTag: 'Editorial print',
      trustFulfilment: 'Printed to order. Ships within 7–14 business days.',
      trustPayment: 'Secure payment in shekels · A tax invoice is sent by email.',
    },
    cart: {
      loadingLabel: 'Loading the cart',
    },
    thankYou: {
      kicker: 'Order confirmation · CONFIRMED',
      headline: 'The order',
      headlineRed: 'is in.',
      standfirst:
        'Thank you. The order was received and the payment approved. The print-to-order partner starts preparing it, and a tax invoice is on its way to your email.',
      standfirstMock:
        'This is a demonstration; no charge was made. In production the order is saved, the payment is verified with the provider, and a tax invoice is sent by email.',
      receiptKicker: 'Order details · ORDER',
      orderNo: 'Order number',
      status: 'Status',
      items: 'Items',
      shipping: 'Shipping',
      free: 'Free',
      total: 'Total',
      statuses: {
        pending: 'Awaiting payment',
        paid: 'Paid · in preparation',
        fulfilling: 'In preparation with the print partner',
        shipped: 'Shipped',
        cancelled: 'Cancelled',
        failed: 'Payment failed',
      },
      mockStatus: 'Demonstration · not charged',
      loading: 'Loading the order details…',
      footer: 'Ships within 7–14 business days · A tax invoice was sent by email.',
      backCta: 'Back to the store',
    },
    legal: {
      kicker: 'Legal document · IMPRINT',
      tocLabel: 'On this page · INDEX',
      tocAria: 'Section navigation',
    },
    notFound: {
      kicker: '404 · Correction',
      headline: 'This page did not make the edition.',
      lede: 'The address may be old, or the page has moved.',
      homeCta: 'To the front page',
    },
  },
};
