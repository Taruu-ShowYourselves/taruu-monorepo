/**
 * The about page's words (docs/SITE_BENTO.md §5, Explain): the manifesto,
 * the mission and its four values, the three layers of the technology, and
 * the founders' ask.
 */

import type { Locale } from '../i18n/config';
import type { LaunchWords } from '../launch';

export interface AboutHeroCopy {
  ariaLabel: string;
  kicker: string;
  meta: string;
  headlineTop: string;
  headlineAccent: string;
  lead: string;
}

export const ABOUT_HERO_COPY: Record<Locale, AboutHeroCopy> = {
  he: {
    ariaLabel: 'אודות תַּרְאוּ',
    kicker: 'אודות · המניפסט',
    meta: 'גיליון המערכת · כל הארץ',
    headlineTop: 'מקולה של עיר,',
    headlineAccent: 'לקולה של מדינה.',
    lead: 'התחלנו מהבנה אחת: לדמוקרטיה המקומית אין כלי מדידה אמין. אנחנו בונים את התשתית שהופכת את הקול של הרוב למדיד, מאומת ושקוף, עיר אחר עיר.',
  },
  en: {
    ariaLabel: 'About Taruu',
    kicker: 'About · The Manifesto',
    meta: 'Editorial Edition · Nationwide',
    headlineTop: 'From the voice of a city,',
    headlineAccent: 'to the voice of a nation.',
    lead: 'We started from a single understanding: local democracy has no reliable instrument of measurement. We are building the infrastructure that makes the voice of the majority measurable, verified, and transparent, city by city.',
  },
};

export interface AboutValue {
  key: string;
  title: string;
  description: string;
}

export interface AboutMissionCopy {
  ariaLabel: string;
  kicker: string;
  headlineStart: string;
  headlineAccent: string;
  body1: string;
  body2: string;
  pullText: string;
  pullMeta: string;
  values: AboutValue[];
}

export const ABOUT_MISSION_COPY: Record<Locale, AboutMissionCopy> = {
  he: {
    ariaLabel: 'המשימה שלנו',
    kicker: 'המשימה שלנו',
    headlineStart: 'למדוד, לאמת ולהנגיש את',
    headlineAccent: 'עמדת הרוב.',
    body1:
      'תַּרְאוּ היא מנגנון קונצנזוס ציבורי. המטרה פשוטה: למדוד היכן עומד רוב הציבור, לאמת שכל קול הוא תושב אמיתי אחד, ולהנגיש את התמונה לכולם בשקיפות מלאה.',
    body2:
      'לא דרך נציגים, אלא ישירות. לא באופן אנונימי, אלא כתושבים מאומתים שקולם נשמע ונספר.',
    pullText:
      'לא צעקות בקבוצת הפייסבוק. מספר אחד, מאומת, שהמועצה לא יכולה להתעלם ממנו.',
    pullMeta: 'עיקרון המערכת',
    values: [
      {
        key: 'transparency',
        title: 'שקיפות מלאה',
        description:
          'כל קול נספר ברשות שלו, והתוצאה פתוחה לכולם בזמן אמת. אין חדרים סגורים.',
      },
      {
        key: 'security',
        title: 'אבטחה ואימות',
        description:
          'אימות רב-שכבתי מבטיח שכל קול הוא תושב אמיתי אחד: מאומת, ייחודי ובלתי ניתן לערעור.',
      },
      {
        key: 'access',
        title: 'נגישות לכולם',
        description:
          'ממשק פשוט ובהיר שמאפשר לכל תושב להשתתף מהטלפון, בכמה דקות, בלי קשר לרקע טכנולוגי.',
      },
      {
        key: 'continuous',
        title: 'מדידה מתמשכת',
        description:
          'לא פעם בארבע שנים, אלא בכל יום שיש בו החלטה. תמונת מצב חיה שהמועצה לא יכולה להתעלם ממנה.',
      },
    ],
  },
  en: {
    ariaLabel: 'Our mission',
    kicker: 'Our Mission',
    headlineStart: 'To measure, verify, and open up',
    headlineAccent: 'the position of the majority.',
    body1:
      'Taruu is a public consensus mechanism. The goal is simple: to measure where the majority of the public stands, to verify that every vote is one real resident, and to make the full picture available to everyone in complete transparency.',
    body2:
      'Not through representatives, but directly. Not anonymously, but as verified residents whose voice is heard and counted.',
    pullText:
      'Not shouting in the Facebook group. One number, verified, that the council cannot ignore.',
    pullMeta: 'System principle',
    values: [
      {
        key: 'transparency',
        title: 'Full transparency',
        description:
          'Every ballot is counted in its own authority, and the result is open to everyone in real time. No closed rooms.',
      },
      {
        key: 'security',
        title: 'Security and verification',
        description:
          'Multi-layer verification ensures that every vote is one real resident: verified, unique, and beyond challenge.',
      },
      {
        key: 'access',
        title: 'Accessible to everyone',
        description:
          'A simple, clear interface that lets any resident take part from their phone, in a few minutes, regardless of technical background.',
      },
      {
        key: 'continuous',
        title: 'Continuous measurement',
        description:
          'Not once every four years, but on every day that carries a decision. A live picture the council cannot ignore.',
      },
    ],
  },
};

export interface TechItem {
  spec: string;
  title: string;
  description: string;
}

export interface AboutTechnologyCopy {
  ariaLabel: string;
  kicker: string;
  headlineStart: string;
  headlineAccent: string;
  sub: string;
  items: TechItem[];
}

export const ABOUT_TECHNOLOGY_COPY: Record<Locale, AboutTechnologyCopy> = {
  he: {
    ariaLabel: 'הטכנולוגיה',
    kicker: 'הטכנולוגיה',
    headlineStart: 'שלוש שכבות שהופכות קול',
    headlineAccent: 'לאמין.',
    sub: 'שלושה מנגנונים פשוטים שעובדים יחד כדי שכל מספר שתַּרְאוּ מפרסמת יהיה מדויק, הוגן וניתן לבדיקה.',
    items: [
      {
        spec: 'שכבה 01',
        title: 'אימות מיקום',
        description:
          'פעם אחת, בצ׳ק-אין, המכשיר מאשר שאתם נמצאים בתחום הרשות. כך כל קול שנספר שייך לתושב שמקומו אומת, לא למישהו מבחוץ.',
      },
      {
        spec: 'שכבה 02',
        title: 'זהות מאומתת',
        description:
          'כל משתתף מאומת כתושב אמיתי אחד, פעם אחת בלבד. בלי בוטים, בלי כפילויות ובלי חשבונות מזויפים. קול אחד לכל אדם.',
      },
      {
        spec: 'שכבה 03',
        title: 'קול אחד, נשמר',
        description:
          'כל תושב מצביע פעם אחת בכל הצבעה, ואת הקול אי אפשר להגיש שוב או לשנות. כשההצבעה נסגרת, התוצאה נשארת בארכיון, פתוחה לכולם.',
      },
    ],
  },
  en: {
    ariaLabel: 'The technology',
    kicker: 'The Technology',
    headlineStart: 'Three layers that make a vote',
    headlineAccent: 'credible.',
    sub: 'Three simple mechanisms working together so that every number Taruu publishes is accurate, fair, and open to inspection.',
    items: [
      {
        spec: 'Layer 01',
        title: 'Location verification',
        description:
          'Once, at check-in, your device confirms you are within the municipality’s boundaries. Every vote that is counted belongs to a resident whose place was verified, not to someone from outside.',
      },
      {
        spec: 'Layer 02',
        title: 'Verified identity',
        description:
          'Every participant is verified as one real resident, exactly once. No bots, no duplicates, and no fake accounts. One vote per person.',
      },
      {
        spec: 'Layer 03',
        title: 'One ballot, kept',
        description:
          'Each resident casts one ballot per vote, and it cannot be cast again or changed. When the vote closes, its result stays in the archive, open to everyone.',
      },
    ],
  },
};

export interface AboutJoinCopy {
  ariaLabel: string;
  kicker: string;
  meta: string;
  headlineStart: string;
  headlineAccent: string;
  sub: string;
  ctaLabel: string;
  ctaGlyph: string;
  microcopy: string;
}

export const ABOUT_JOIN_COPY: Record<Locale, LaunchWords<AboutJoinCopy>> = {
  he: {
    ariaLabel: 'קבוצת המייסדים',
    kicker: 'הצטרפו עכשיו',
    meta: 'גיליון ההשקה · כל הארץ',
    headlineStart: 'הקול שלכם',
    headlineAccent: 'ייספר.',
    sub: 'ההצבעה הראשונה נפתחת 04.08.26, בכל הארץ בבת אחת. הצטרפו לקבוצת המייסדים לפני הפתיחה.',
    ctaLabel: 'להצטרפות לקבוצת המייסדים',
    ctaGlyph: '←',
    microcopy: 'האפליקציה תהיה זמינה ב-App Store ו-Google Play לקראת ההצבעה הראשונה.',
    live: {
      sub: 'ההצבעה נפתחה ב-04.08.26, בכל הארץ בבת אחת. הצטרפו לקבוצת המייסדים.',
      microcopy: 'האפליקציה בדרך ל-App Store ול-Google Play. עד אז מצביעים באתר.',
    },
  },
  en: {
    ariaLabel: 'The founders group',
    kicker: 'Join Now',
    meta: 'Launch Edition · Nationwide',
    headlineStart: 'Your voice',
    headlineAccent: 'will be counted.',
    sub: 'The first vote opens on 04.08.26, nationwide at once. Join the founders group before it opens.',
    ctaLabel: 'Join the founders group',
    ctaGlyph: '→',
    microcopy: 'The app will be available on the App Store and Google Play ahead of the first vote.',
    live: {
      sub: 'Voting opened on 04.08.26, nationwide at once. Join the founders group.',
      microcopy: 'The app is on its way to the App Store and Google Play. Until then, you vote on the site.',
    },
  },
};
