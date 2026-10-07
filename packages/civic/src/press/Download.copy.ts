/**
 * The download page's words: the app's coming-soon notice, the two stores,
 * and the four things the app will hold.
 */

import type { Locale } from '../i18n/config';
import type { LaunchWords } from '../launch';

export interface DownloadHeroCopy {
  kicker: string;
  datelinePlace: string;
  headline: string;
  headlineRed: string;
  body: string;
  foundersCta: string;
  featuresLink: string;
  furnitureLabel: string;
  storesAria: string;
  storePre: string;
  storeStamp: string;
  furnitureNote: string;
  arrow: string;
}

export const DOWNLOAD_HERO_COPY: Record<Locale, LaunchWords<DownloadHeroCopy>> = {
  he: {
    kicker: 'מברק מהמערכת · COMING SOON',
    datelinePlace: 'תַּרְאוּ · MOBILE',
    headline: 'תַּרְאוּ בכיס שלכם',
    headlineRed: '- בקרוב.',
    body: 'האפליקציה תהיה זמינה ב-App Store וב-Google Play לקראת ההצבעה הראשונה. בינתיים - הצטרפו לקבוצת המייסדים ותהיו הראשונים לדעת כשהיא יוצאת.',
    foundersCta: 'להצטרפות לקבוצת המייסדים',
    featuresLink: 'מה יהיה באפליקציה ↓',
    furnitureLabel: 'חנויות · STORES',
    storesAria: 'חנויות אפליקציות - בקרוב',
    storePre: 'הורידו מ-',
    storeStamp: 'בקרוב',
    furnitureNote: 'הקישורים ייפתחו עם השקת הגרסה הראשונה.',
    arrow: '←',
    live: {
      body: 'האפליקציה בדרך ל-App Store ול-Google Play. עד שהיא יוצאת מצביעים באתר - ובקבוצת המייסדים תהיו הראשונים לדעת כשהיא יוצאת.',
    },
  },
  en: {
    kicker: 'A wire from the desk · COMING SOON',
    datelinePlace: 'Taruu · MOBILE',
    headline: 'Taruu in your pocket',
    headlineRed: '- coming soon.',
    body: 'The app will be available on the App Store and Google Play ahead of the first vote. Until then - join the founders’ group and be the first to know when it ships.',
    foundersCta: 'Join the founders group',
    featuresLink: 'What the app will hold ↓',
    furnitureLabel: 'App stores · STORES',
    storesAria: 'App stores - coming soon',
    storePre: 'Download on',
    storeStamp: 'Coming soon',
    furnitureNote: 'The links will open when the first release ships.',
    arrow: '→',
    live: {
      body: 'The app is on its way to the App Store and Google Play. Until it ships, you vote on the site - and in the founders’ group you are the first to know when it does.',
    },
  },
};

export interface AppFeatureCopy {
  title: string;
  description: string;
}

export interface AppFeaturesCopy {
  kicker: string;
  heading: string;
  headingRed: string;
  standfirst: string;
  features: AppFeatureCopy[];
}

export const DOWNLOAD_FEATURES_COPY: Record<Locale, AppFeaturesCopy> = {
  he: {
    kicker: 'מפרט · SPEC SHEET',
    heading: 'כל מה שצריך כדי שהקול שלכם',
    headingRed: 'ייספר.',
    standfirst: 'השתתפות בקבלת החלטות מקומיות - מאומתת, שקופה ובקצות האצבעות.',
    features: [
      {
        title: 'הצבעות בזמן אמת',
        description:
          'עקבו אחרי תמונת המצב המתעדכנת וקבלו התראה על כל הצבעה חדשה ברשות שלכם.',
      },
      {
        title: 'אימות מיקום',
        description:
          'צ׳ק-אין GPS חד-פעמי מאשר שאתם בתחום הרשות לפני שאתם מצביעים - בלי כפילויות.',
      },
      {
        title: 'מאומת ונספר',
        description:
          'כל קול נשמר בשרת, משויך לתושב מאומת אחד ונספר ברשות שלו - התוצאות פתוחות לכולם.',
      },
      {
        title: 'בעברית, על המובייל',
        description:
          'ממשק נקי ומלא בעברית, מותאם RTL ולכף היד - להשפיע על הקהילה בכמה הקשות.',
      },
    ],
  },
  en: {
    kicker: 'The specification · SPEC SHEET',
    heading: 'Everything it takes for your voice to',
    headingRed: 'count.',
    standfirst: 'Taking part in local decisions - verified, transparent and at your fingertips.',
    features: [
      {
        title: 'Votes in real time',
        description:
          'Follow the picture as it updates and get an alert for every new vote in your municipality.',
      },
      {
        title: 'Location verification',
        description:
          'A one-time GPS check-in confirms you are in the municipality before you vote - no duplicates.',
      },
      {
        title: 'Verified and counted',
        description:
          'Every ballot is stored on the server, tied to one verified resident and counted in its authority - the results are open to everyone.',
      },
      {
        title: 'In Hebrew, on mobile',
        description:
          'A clean, fully Hebrew interface, built for RTL and for the palm of your hand - shape your community in a few taps.',
      },
    ],
  },
};
