/**
 * The breakdown's consent notice, by version (docs/LIVE_TALLY.md §4.2;
 * living-consensus/consent.ts). What section 11 of the Privacy Protection
 * Law asks a notice to say: the one purpose, that answering is voluntary and
 * declining changes nothing, what is kept and what is published, who keeps
 * it, what withdrawing does, and the rights to inspect and correct. The
 * boxes' words are part of the notice, so they are approved with it.
 *
 * Plain strings, never functions: an approved version is frozen by the hash
 * of this text. `{floor}` stands for the release floor, read from the
 * database when the notice prints (`noticeText`), never written here.
 */

import type { Locale } from '../i18n/config';
import type { Count } from '../living-consensus/civic-format';

export interface NoticeSection {
  readonly heading: string;
  readonly body: string;
}

export interface NoticeText {
  readonly title: string;
  readonly sections: readonly NoticeSection[];
  /** The consent box: unticked until the resident ticks it. */
  readonly consent: string;
  /** The age box, its own consent under this one: unticked until ticked. */
  readonly ageConsent: string;
}

export const BREAKDOWN_NOTICE_TEXT: Readonly<
  Partial<Record<string, Readonly<Record<Locale, NoticeText>>>>
> = {
  'breakdown-notice-v1': {
    he: {
      title: 'הודעה על התשובות לפילוח',
      sections: [
        {
          heading: 'למה זה משמש',
          body: 'לצד התוצאה של כל הצבעה, תַּרְאוּ מדפיסה איך ענו קבוצות של תושבים: לפי מגדר, לאום, מחנה פוליטי, דתיות וקבוצת גיל. התשובות נשמרות למטרה הזו בלבד.',
        },
        {
          heading: 'זה תלוי בכם',
          body: 'המענה הוא מרצון. כל שאלה יכולה להישאר על "מעדיפים לא לומר", וסירוב אינו משנה דבר: אפשר להצביע, לראות כל תוצאה ולהשתמש בכל תַּרְאוּ בדיוק כמו קודם.',
        },
        {
          heading: 'מה נשמר',
          body: 'התשובות שבחרתם לתת, האם לספור את קבוצת הגיל שלכם, גרסת ההודעה הזו ומתי הסכמתם. הגיל אינו נשאל: אם תסמנו את התיבה שלו, קבוצת הגיל נקראת בכל הצבעה מתאריך הלידה שבתעודה המזהה המאומתת שלכם, ותאריך הלידה עצמו לעולם אינו מודפס ואינו מועבר. דעה פוליטית, השתייכות לאום ואמונה דתית הם מידע בעל רגישות מיוחדת לפי חוק הגנת הפרטיות.',
        },
        {
          heading: 'מה מתפרסם',
          body: 'רק ספירות של קבוצות בנות {floor} תשובות לפחות, שמשתחררות במנות של {floor} הצבעות לפחות, והחלוקה של קבוצה רק כששתיים מהאפשרויות שלה קיבלו תשובות. הפילוח שומר ספירות לפי קבוצה, לא אנשים. התשובות שלכם וההצבעות שלכם הן רשומות נפרדות בחשבון שלכם, והספירות שמתפרסמות אינן נושאות אף אחת מהן.',
        },
        {
          heading: 'מי שומר',
          body: 'תַּרְאוּ שומרת את התשובות אצל ספקי מסד הנתונים והאחסון שמדיניות הפרטיות מפרטת, והם מעבדים אותן עבור תַּרְאוּ בלבד. איש אחר אינו מקבל אותן. הן נשמרות עד שתבטלו את ההסכמה או עד שהחשבון יימחק; עותקים בגיבויים של הספקים פגים לפי לוח הגיבויים שלהם.',
        },
        {
          heading: 'שינוי דעה',
          body: 'אפשר לשנות את התשובות או לבטל את ההסכמה בכל עת בעמוד הזה. ביטול מוחק את התשובות ואת ההסכמה מיד, והצבעות שתצביעו מאז לא ייכנסו לשום פילוח. הצבעה שהצבעתם קודם כבר נוספה לספירה של הקבוצה שלה. ספירה אינה נושאת שמות ואי אפשר לפרק אותה, ולכן היא נשארת, וספירה שעדיין ממתינה למנה שלה עשויה להתפרסם כחלק מקבוצה של {floor} תשובות לפחות.',
        },
        {
          heading: 'הזכויות שלכם',
          body: 'לפי חוק הגנת הפרטיות אתם רשאים לעיין במידע השמור עליכם ולבקש לתקן אותו. בעמוד הזה אפשר גם לראות, לשנות ולמחוק את התשובות בעצמכם. כתבו אל support@taruu.co.il; הפרטים במדיניות הפרטיות.',
        },
      ],
      consent:
        'הסכמה: תַּרְאוּ תשמור את התשובות שאתן למטה כדי להדפיס פילוח מצטבר של הצבעות, כמתואר בהודעה הזו.',
      ageConsent: 'לספור אותי בקבוצת הגיל שנקראת מהתעודה המזהה המאומתת שלי.',
    },
    en: {
      title: 'Notice: the answers for the breakdown',
      sections: [
        {
          heading: 'What it is for',
          body: "Beside each vote's result, Taruu prints how groups of residents answered: by gender, community, political camp, religiosity and age band. The answers are kept for that purpose alone.",
        },
        {
          heading: 'It is up to you',
          body: 'Answering is voluntary. Every question can stay at "prefer not to say", and declining changes nothing: you vote, read every result and use all of Taruu just as before.',
        },
        {
          heading: 'What is kept',
          body: "The answers you choose to give, whether to count your age band, this notice's version and when you agreed. Your age is not asked: if you tick its box, the band is read at each ballot from the date of birth on your verified identity document, and the date itself is never printed or passed on. Political opinion, community and religious belief are information of special sensitivity under the Privacy Protection Law.",
        },
        {
          heading: 'What is published',
          body: "Only counts of groups of at least {floor} answers, released in batches of at least {floor} ballots, and a group's split only once two of its options have answers. The breakdown keeps counts per group, not people. Your answers and your ballots are separate records of your account, and the published counts carry neither.",
        },
        {
          heading: 'Who keeps it',
          body: "Taruu keeps your answers with the database and hosting providers its privacy policy lists, which process them for Taruu only. No one else receives them. They are kept until you withdraw or your account is deleted; copies in the providers' backups expire on their backup schedule.",
        },
        {
          heading: 'Changing your mind',
          body: "You can change your answers or withdraw at any time on this page. Withdrawing deletes your answers and this consent at once, and ballots you cast from then on join no breakdown. A ballot cast before has already been added to its group's count. A count holds no names and cannot be taken apart, so it stays, and a count still waiting for its batch may yet be published as part of a group of at least {floor}.",
        },
        {
          heading: 'Your rights',
          body: 'Under the Privacy Protection Law you may inspect the information kept about you and ask to correct it. On this page you can also see, change and delete your answers yourself. Write to support@taruu.co.il; the privacy policy has the details.',
        },
      ],
      consent:
        'I agree that Taruu keeps the answers I give below to print aggregate breakdowns of votes, as this notice says.',
      ageConsent: 'Count me in the age band read off my verified identity document.',
    },
  },
};

/** A notice's words with the floor in place of `{floor}`. */
export const withFloor = (text: string, floor: Count): string =>
  text.replaceAll('{floor}', floor.text);

/** A version's text in a locale, or null when the registry's version has none. */
export const noticeText = (version: string, locale: Locale): NoticeText | null =>
  BREAKDOWN_NOTICE_TEXT[version]?.[locale] ?? null;
