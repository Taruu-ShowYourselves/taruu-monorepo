/**
 * The desk demo's briefings (docs/HOME_CANVAS_BUILD.md §4.2): the editorial
 * chapters of the invented ballots (`DEMO_DESK`), written with the canvas
 * board's briefing (Desk-A) for the same ballots. Demo content: the desk
 * stamps every chapter built from it as the demo's, and no ballot on the
 * record ever reads it.
 *
 * Every ballot carries its two sides and the groups it touches. One ballot,
 * the teachers' starting pay, carries a researched story: its figures, who
 * tried before, and its sources. No ballot carries proposers, so no demo
 * ballot prints that chapter.
 */
import {
  parseBallotBriefing,
  type BallotBriefing,
  type BallotBriefingRecord,
  type BriefingSource,
  type BriefRecord,
  type ImpactRecord,
} from './ballot-briefing';

/** A ballot with no researched story: its brief is its two sides, its impact the groups it names. */
const drafted = (
  sides: readonly [string, string],
  groups: readonly string[]
): BallotBriefingRecord => {
  const brief: BriefRecord<BriefingSource> = {
    opening: null,
    compare: null,
    changes: null,
    why: null,
    sides: { for: sides[0], against: sides[1] },
    unknown: null,
    sources: [],
  };
  const impact: ImpactRecord = {
    lead: null,
    groups: groups.map((who) => ({ who, figure: null, note: null })),
  };
  return { brief, history: null, impact, proposers: [] };
};

const CBS_TEACHERS: BriefingSource = {
  label: 'הלמ״ס, עובדי הוראה תשפ״ה',
  href: 'https://www.cbs.gov.il/he/mediarelease/DocLib/2025/098/06_25_098b.pdf',
};

/** The teachers' starting pay: the one ballot with a researched story. */
const TEACHERS: BallotBriefingRecord = {
  brief: {
    opening:
      'היום מורה מתחיל מקבל 9,000 ₪ ביסודי ו־10,000 ₪ בתיכון. ההצעה: לפחות 12,000 ₪ לכל מורה מתחיל.',
    compare: {
      title: 'השכר ההתחלתי היום ובהצעה',
      unit: 'nis',
      bars: [
        { label: 'ביסודי, לפי הסכם 2022', value: 9000 },
        { label: 'בתיכון, לפי הסכם 2024', value: 10000 },
        { label: 'בהצעה הזו', value: 12000, proposed: true },
      ],
    },
    changes: {
      say: 'זה 3,000 ₪ יותר בחודש למורה מתחיל ביסודי, ו־2,000 ₪ יותר בתיכון.',
      rows: [
        { figure: '3,000 ₪ יותר בחודש', note: 'ביסודי: מ־9,000 ל־12,000 ₪' },
        { figure: '2,000 ₪ יותר בחודש', note: 'בתיכון: מ־10,000 ל־12,000 ₪' },
      ],
    },
    why: {
      title: 'למה זה עולה עכשיו',
      text: 'ב־2024/25 נכנסו למערכת 11,624 עובדי הוראה חדשים, לעומת 14,888 בשנה שלפניה.',
      from: { label: '2023/24', value: 14888 },
      to: { label: '2024/25', value: 11624 },
      note: 'עובדי הוראה חדשים שנכנסו למערכת. מקור: הלמ״ס.',
    },
    sides: {
      for: 'שכר התחלתי גבוה יותר ימשוך מורים חדשים, ויקל על בתי ספר שמתקשים לגייס.',
      against: 'הכסף יבוא מתקציב החינוך על חשבון דברים אחרים, והפער בין מורה ותיק למתחיל יצטמצם.',
    },
    unknown: 'כמה תעלה ההצעה, ומה יקבלו מורים ותיקים שמרוויחים היום קרוב לסכום הזה.',
    sources: [CBS_TEACHERS],
  },
  history: {
    lead: 'השכר ההתחלתי ביסודי עלה מ־3,500 ₪ ל־9,000 ₪ מאז 2008.',
    sub: '4 ממשלות, מ־2008 עד 2024. כך זה קרה.',
    say: 'זה לא הסיבוב הראשון. ארבע ממשלות כבר שינו את שכר המורים מאז 2008.',
    steps: [
      {
        year: '2008',
        government: 'ממשלת אולמרט',
        who: 'שרת החינוך יולי תמיר (העבודה)',
        change:
          '"אופק חדש" ביסודי ובחטיבות: שכר מורה מתחיל עלה מ־3,500 ל־5,300 ₪, תמורת יותר שעות.',
      },
      {
        year: '2011',
        government: 'ממשלת נתניהו',
        who: 'שר החינוך גדעון סער (הליכוד)',
        change: '"עוז לתמורה" בתיכונים: עד כ־50% יותר שכר, ושבוע עבודה של 40 שעות במקום 24.',
      },
      {
        year: '2022',
        government: 'ממשלת לפיד',
        who: 'שרת החינוך יפעת שאשא־ביטון, שר האוצר אביגדור ליברמן',
        change: 'הסכם עם הסתדרות המורים: 9,000 ₪ למורה מתחיל, בשתי פעימות.',
      },
      {
        year: '2024',
        government: 'ממשלת נתניהו',
        who: 'שר החינוך יואב קיש, שר האוצר בצלאל סמוטריץ׳',
        change: 'הסכם עם ארגון המורים: 10,000 ₪ למורה מתחיל בתיכון, ושקט תעשייתי עד 2029.',
      },
    ],
    charts: [
      {
        title: 'שכר התחלתי למורה ביסודי (₪)',
        unit: 'nis',
        bars: [
          { label: 'לפני 2008', value: 3500 },
          { label: '2008', value: 5300 },
          { label: '2022', value: 8207 },
          { label: '2023', value: 9000 },
          { label: 'בהצעה', value: 12000, proposed: true },
        ],
      },
      {
        title: 'מורים חדשים שנכנסו למערכת',
        unit: 'count',
        bars: [
          { label: '2000/01', value: 9581 },
          { label: '2010/11', value: 10225 },
          { label: '2020/21', value: 12573 },
          { label: '2022/23', value: 15826 },
          { label: '2023/24', value: 14888 },
          { label: '2024/25', value: 11624 },
        ],
      },
    ],
    sources: [
      CBS_TEACHERS,
      { label: 'משרד החינוך, הסכם 2022', href: 'https://www.gov.il/he/pages/teachers-agreement' },
      {
        label: 'mako, הסכם 2022',
        href: 'https://www.mako.co.il/news-education/2022_q4/Article-7e15bac4bb2f381027.htm',
      },
      {
        label: 'ויקיפדיה, אופק חדש',
        href: 'https://he.wikipedia.org/wiki/%D7%90%D7%95%D7%A4%D7%A7_%D7%97%D7%93%D7%A9',
      },
      { label: 'וואלה, עוז לתמורה', href: 'https://news.walla.co.il/item/1850330' },
      {
        label: 'ביזפורטל, הסכם 2024',
        href: 'https://www.bizportal.co.il/general/news/article/834271',
      },
      {
        label: 'מקור ראשון, הסכם 2024',
        href: 'https://www.makorrishon.co.il/news/article/300007',
      },
    ],
  },
  impact: {
    lead: 'ההצעה נוגעת קודם כול למורים החדשים: 11,624 בשנה אחת.',
    groups: [
      { who: 'מורים חדשים', figure: '11,624', note: 'עובדי הוראה חדשים נכנסו למערכת ב־2024/25.' },
      {
        who: 'מורים ותיקים',
        figure: '214 אלף',
        note: 'עובדי הוראה יש במערכת, בערך. הפער בין ותיק למתחיל עלול להצטמצם.',
      },
      { who: 'תלמידים והורים', figure: '22%', note: 'פחות מורים חדשים נכנסו למערכת בתוך שנה אחת.' },
      {
        who: 'תקציב החינוך',
        figure: 'אין אומדן',
        note: 'ההעלאה ממומנת ממנו, ועלות ההצעה עוד לא הוזנה כאן.',
      },
    ],
  },
  proposers: [],
};

/** The briefings as the demo writes them, by the demo ballot they belong to. */
export const DEMO_DESK_BRIEFING_RECORDS: Readonly<Record<string, BallotBriefingRecord>> = {
  'demo-desk-teachers': TEACHERS,
  'demo-desk-transit': drafted(
    [
      'מי שאין לו רכב יוכל לנסוע גם בסוף השבוע, וכל רשות תחליט בעצמה.',
      'ההצעה משנה את אופי השבת במרחב הציבורי, ומחייבת עובדים לעבוד ביום המנוחה.',
    ],
    ['נוסעים בלי רכב פרטי', 'עובדים בסופי שבוע', 'תושבים ששומרים שבת', 'הרשויות המקומיות']
  ),
  'demo-desk-workweek': drafted(
    [
      'יום חופשי נוסף ישפר את האיזון בין עבודה לבית, והפיילוט יראה אם התפוקה נשמרת.',
      'הציבור עלול לקבל פחות ימי שירות, וימי עבודה ארוכים קשים להורים.',
    ],
    ['עובדי המדינה', 'אזרחים שמקבלים שירות במשרדי הממשלה', 'משרדי הממשלה']
  ),
  'demo-desk-rentals': drafted(
    [
      'שכירות ארוכת טווח נותנת יציבות למשפחות שלא יכולות לקנות דירה.',
      'ההקצאה תקטין את הרווח של היזמים, ופרויקטים גבוליים עלולים שלא לצאת לדרך.',
    ],
    ['שוכרי דירות', 'בעלי דירות בפרויקטים של פינוי־בינוי', 'יזמים וקבלנים']
  ),
  'demo-desk-primaries': drafted(
    [
      'המצביעים יבחרו מי ייצג אותם, ולא רק ראשי המפלגות.',
      'בחירות מקדימות יקרות, ומעניקות יתרון למועמדים מוכרים או בעלי ממון.',
    ],
    ['חברי מפלגות ומצביעים', 'המפלגות', 'מועמדים חדשים']
  ),
  'demo-desk-daycare': drafted(
    [
      'הורים יוכלו לחזור לעבודה בלי שרוב השכר ילך על המעון.',
      'העלות למדינה גבוהה, והביקוש עלול לגדול מהר יותר ממספר המקומות והצוותים.',
    ],
    ['הורים לילדים עד גיל שלוש', 'מעונות היום', 'צוותי החינוך לגיל הרך', 'תקציב משרד העבודה']
  ),
  'demo-desk-pensions': drafted(
    [
      'הקצבה תשמור על רמת החיים של הקשישים גם כשהשכר במשק עולה.',
      'ההוצאה תגדל מדי שנה, ומי שיממן אותה הם העובדים הצעירים.',
    ],
    ['מקבלי קצבת זקנה', 'בני משפחה שתומכים בהם', 'הביטוח הלאומי']
  ),
  'demo-desk-reservists': drafted(
    [
      'מי שנעדר מהעבודה ומהבית לתקופות ארוכות ראוי להכרה כלכלית.',
      'נקודת זיכוי עוזרת רק למי שמרוויח מספיק כדי לשלם מס. מענק היה מגיע לכולם.',
    ],
    ['משרתי מילואים פעילים', 'בני הזוג והמשפחות', 'רשות המסים']
  ),
  'demo-desk-transparency': drafted(
    [
      'הציבור יידע עם מי השרים נפגשים לפני שמתקבלות החלטות.',
      'פרסום מהיר עלול לחשוף פגישות רגישות, ולהרתיע אנשים מלדבר עם שרים.',
    ],
    ['השרים ולשכותיהם', 'עיתונאים וארגוני שקיפות', 'הציבור']
  ),
  'demo-desk-renewables': drafted(
    [
      'גגות ציבוריים ריקים יכולים לייצר חשמל נקי ולחסוך כסף לאורך שנים.',
      'ההתקנה מייקרת כל בנייה ושיפוץ, ולא כל גג מתאים לכיסוי כזה.',
    ],
    ['הרשויות המקומיות ומשרדי הממשלה', 'תושבים ליד מבני ציבור', 'חברות סולאריות']
  ),
  'demo-desk-housing-tax': drafted(
    [
      'דירות שעומדות ריקות יחזרו לשוק, וההכנסות יעזרו לדיור הציבורי.',
      'קשה להוכיח שדירה ריקה, והמס פוגע גם במי שיש לו סיבה טובה להשאיר אותה כך.',
    ],
    ['בעלי דירות ריקות', 'מחפשי דירה', 'הרשויות המקומיות']
  ),
  'demo-desk-civics': drafted(
    [
      'תלמידים ילמדו איך מתקבלות החלטות כשהם משתתפים בהן.',
      'זה עומס נוסף על המורים ועל מערכת השעות, ולא כל רשות ערוכה לקלוט תלמידים.',
    ],
    ['תלמידי כיתות ט׳ עד י״ב', 'מורים לאזרחות', 'חברי מועצות וועדות']
  ),
  'demo-desk-allenby': drafted(
    [
      'הרחוב יהיה בטוח, שקט ונקי יותר להולכי רגל.',
      'התנועה תעבור לרחובות הסמוכים, והגישה לעסקים ולתושבים תהיה קשה יותר.',
    ],
    ['הולכי רגל ורוכבי אופניים', 'נהגים', 'עסקים ברחוב', 'תושבי הסביבה']
  ),
  'demo-desk-cablecar': drafted(
    [
      'מחיר של אוטובוס יהפוך את הרכבל לדרך יומיומית לעבודה וללימודים.',
      'הסבסוד יבוא מתקציב העירייה, גם על חשבון תושבים שלא ישתמשו ברכבל.',
    ],
    ['תושבי העיר התחתית והכרמל', 'סטודנטים ועובדים', 'העירייה']
  ),
  'demo-desk-kindergartens': drafted(
    [
      'הורים יוכלו לעבוד יום מלא, והתעריף מתחשב בהכנסה.',
      'נדרשים צוותים נוספים, ויום ארוך לא מתאים לכל ילד.',
    ],
    ['הורים עובדים', 'ילדי הגנים', 'צוותי הגנים', 'העירייה']
  ),
  'demo-desk-bikeway': drafted(
    [
      'נתיב מופרד יהיה בטוח יותר, ויחבר את האוניברסיטה לרכבת.',
      'ביטול נתיב חניה יקשה על תושבים ועל עסקים לאורך השדרה.',
    ],
    ['סטודנטים ועובדי האוניברסיטה', 'רוכבי אופניים', 'נהגים שמחנים בשדרה']
  ),
  'demo-desk-seafront': drafted(
    [
      'החוף שייך לכולם, ומעבר רציף ישמור עליו פתוח.',
      'הדרישה מצמצמת את שטח הבנייה, ועלולה לעכב פרויקטים שכבר תוכננו.',
    ],
    ['מבקרי החוף', 'יזמי בנייה', 'תושבי שכונות החוף']
  ),
  'demo-desk-netanya-cliff': drafted(
    [
      'חיזוק המצוק יגן על המטיילים ועל הבתים הסמוכים.',
      'הפרויקט יקר, וסגירת החניון תקשה על ההגעה לחוף בזמן העבודות.',
    ],
    ['תושבים ליד המצוק', 'מטיילים בטיילת', 'נהגים שמחנים בחניון']
  ),
  'demo-desk-petah-tikva-night-bus': drafted(
    [
      'עובדי משמרות וצעירים יוכלו לחזור הביתה בבטחה ובזול.',
      'קו שפועל כל לילה עולה כסף גם כשהוא כמעט ריק, ועלול להרעיש ברחובות שקטים.',
    ],
    ['עובדי לילה', 'צעירים', 'תושבים לאורך הקו']
  ),
  'demo-desk-ashdod-port-park': drafted(
    [
      'שטח נטוש יהפוך למקום ציבורי ירוק עם גישה לים.',
      'אפשר היה לנצל את השטח לדיור או לתעסוקה, והתחזוקה תעלה כסף בכל שנה.',
    ],
    ['תושבי השכונות הסמוכות', 'ילדים ומשפחות', 'הנמל']
  ),
  'demo-desk-holon-libraries': drafted(
    [
      'סטודנטים יקבלו מקום שקט ללמוד בו בשעות שבהן הם לומדים בפועל.',
      'אבטחה, הסעות וכוח אדם בלילה עולים הרבה ביחס למספר המשתמשים.',
    ],
    ['סטודנטים ותלמידי תיכון', 'עובדי הספריות', 'העירייה']
  ),
  'demo-desk-ramat-gan-trees': drafted(
    [
      'צל מוריד את החום ברחוב ועושה את ההליכה נעימה יותר.',
      'עצים צריכים השקיה ותחזוקה, והשורשים עלולים לפגוע במדרכות ובתשתיות.',
    ],
    ['הולכי רגל', 'יזמי בנייה', 'העירייה']
  ),
  'demo-desk-kfar-saba-schoolstreets': drafted(
    [
      'פחות מכוניות ליד השער פירושן דרך בטוחה יותר לילדים.',
      'הורים שחייבים להגיע ברכב יחנו ברחובות הסמוכים, והעומס יעבור לשם.',
    ],
    ['תלמידים', 'הורים שמסיעים ברכב', 'תושבי הרחובות הסמוכים']
  ),
  'demo-desk-herzliya-marina': drafted(
    [
      'ההכנסות יממנו ניקיון ותחזוקה, והעומס בסופי השבוע יקטן.',
      'הים צריך להיות פתוח לכולם, גם למי שלא גר בעיר.',
    ],
    ['מבקרים מחוץ לעיר', 'תושבי הרצליה', 'עסקים במרינה']
  ),
};

/** The briefings as the desk prints them, each read through the briefing's boundary (`parseBallotBriefing`). */
export const DEMO_DESK_BRIEFINGS: Readonly<Record<string, BallotBriefing>> = Object.fromEntries(
  Object.entries(DEMO_DESK_BRIEFING_RECORDS).map(([id, record]) => [
    id,
    parseBallotBriefing(record),
  ])
);
