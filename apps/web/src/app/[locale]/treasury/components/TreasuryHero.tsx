import type { ReactNode } from 'react';
import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Cta, Display, Kicker, Lede, TitleSm } from '@/components/press/bento/type';
import type { Locale } from '@/lib/i18n';
import kit from '@/components/press/bento/Bento.module.css';
import money from '@/components/press/money/Money.module.css';
import styles from './TreasuryHero.module.css';

interface RuleMeta {
  no: string;
  icon: ReactNode;
}

const RULES: RuleMeta[] = [
  {
    no: '01',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" />
      </svg>
    ),
  },
  {
    no: '02',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M9 12.5l2.2 2.2L15.5 10"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 3l7 3v5c0 4.4-2.9 7.9-7 9-4.1-1.1-7-4.6-7-9V6l7-3Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    no: '03',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M7 4h7l4 4v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path d="M13 4v4h4" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
        <path
          d="M9 13l1.8 1.8L14.5 11"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
];

interface TreasuryHeroProps {
  locale?: Locale;
}

interface TreasuryHeroCopy {
  kicker: string;
  headline: string;
  headlineRed: string;
  standfirst: string;
  foundersCta: string;
  dateline: string;
  rulesHead: string;
  rules: { title: string; text: string }[];
  trust: string;
}

const COPY: Record<Locale, TreasuryHeroCopy> = {
  he: {
    kicker: 'שקיפות הקרן · עמוד כלכלה',
    headline: 'כל שקל בקרן',
    headlineRed: 'גלוי לעין.',
    standfirst:
      'הקרן הקהילתית פתוחה לבדיקה: כל הכנסה וכל הוצאה מתועדות בזמן אמת. הוצאות מעל סף מסוים דורשות אישור הקהילה, והקרן עוברת ביקורת חשבונאית עצמאית.',
    foundersCta: 'קבוצת המייסדים',
    dateline: 'כל הארץ · גיליון כלכלה',
    rulesHead: 'הקרן עומדת על שלושה עקרונות',
    rules: [
      {
        title: 'שקיפות מלאה',
        text: 'כל הכנסה וכל הוצאה מתועדות בזמן אמת ופתוחות לבדיקה של כל תושב, בלי חדרים סגורים.',
      },
      {
        title: 'אישור הקהילה',
        text: 'הוצאות מעל סף מסוים אינן יוצאות לדרך ללא הצבעת אישור של הקהילה. הרוב מחליט גם על ההוצאה.',
      },
      {
        title: 'ביקורת עצמאית',
        text: 'הקרן עוברת ביקורת חשבונאית עצמאית מדי שנה: גורם חיצוני מאמת שכל שקל במקומו.',
      },
    ],
    trust: 'הכסף נשאר בקהילה, ואתם רואים בדיוק לאן הוא הולך.',
  },
  en: {
    kicker: 'Treasury transparency · Economics page',
    headline: 'Every shekel in the fund,',
    headlineRed: 'in plain sight.',
    standfirst:
      'The community fund is open for inspection: every deposit and every expense is recorded in real time. Expenses above a set threshold require community approval, and the fund undergoes an independent accounting audit.',
    foundersCta: 'The founders’ group',
    dateline: 'Nationwide · Economics edition',
    rulesHead: 'The fund stands on three principles',
    rules: [
      {
        title: 'Full transparency',
        text: 'Every deposit and every expense is recorded in real time and open to inspection by any resident, with no closed rooms.',
      },
      {
        title: 'Community approval',
        text: 'Expenses above a set threshold do not go ahead without an approval vote by the community. The majority decides the spending, too.',
      },
      {
        title: 'Independent audit',
        text: 'The fund undergoes an independent accounting audit every year: an outside party verifies that every shekel is where it should be.',
      },
    ],
    trust: 'The money stays in the community, and you see exactly where it goes.',
  },
};

/** The ribbon's three lower areas, one rule each, in reading order. */
const RULE_AREAS = ['ctrl', 'note', 'wide'] as const;
const DECISION_PLATE = '/images/civic-engraving.png';

/**
 * /treasury's opening (docs/SITE_BENTO.md §5): a `ribbon`. The head carries
 * the headline, the standfirst and the way to the founders; the decision's
 * plate beside it; the fund's three rules underneath, the last on ink with
 * the promise the rules keep.
 */
export function TreasuryHero({ locale = 'he' }: TreasuryHeroProps) {
  const t = COPY[locale];
  const plate =
    BENTO_COPY[locale].plates.find((p) => p.src === DECISION_PLATE) ?? BENTO_COPY[locale].rail;

  return (
    <Sheet composition="ribbon" label={t.kicker}>
      <Tile area="head" kind="paper" mark={1} className={styles.head}>
        <Kicker>{t.kicker}</Kicker>
        <Display className={money.display}>
          {t.headline} <span className={money.red}>{t.headlineRed}</span>
        </Display>
        <Lede className={styles.standfirst}>{t.standfirst}</Lede>
        <div className={`${money.actions} ${styles.actions}`}>
          <Cta href={WHATSAPP_FOUNDERS_LINK} external onward>
            {t.foundersCta}
          </Cta>
          <span className={styles.dateline}>{t.dateline}</span>
        </div>
        <Kicker as="h2" className={styles.rulesHead}>
          {t.rulesHead}
        </Kicker>
      </Tile>

      <Tile area="media" kind="media" mark={2}>
        <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} className={kit.field} />
      </Tile>

      {RULES.map((rule, i) => {
        const area = RULE_AREAS[i];
        const last = area === 'wide';
        return (
          <Tile
            key={rule.no}
            area={area}
            kind={last ? 'ink' : 'paper'}
            mark={i + 3}
            className={`${styles.rule} ${last ? styles.inkRule : ''}`}
          >
            <span className={styles.ruleHead}>
              <span className={styles.ruleNo}>{rule.no}</span>
              <span className={styles.ruleIcon}>{rule.icon}</span>
            </span>
            <TitleSm>{t.rules[i].title}</TitleSm>
            <Lede>{t.rules[i].text}</Lede>
            {last ? (
              <p className={styles.trust}>
                <span className={styles.trustMark} aria-hidden>
                  ₪
                </span>
                {t.trust}
              </p>
            ) : null}
          </Tile>
        );
      })}
    </Sheet>
  );
}
