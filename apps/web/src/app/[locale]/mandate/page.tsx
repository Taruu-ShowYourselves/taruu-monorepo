import type { Metadata } from 'next';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Figure, Mark } from '@/components/press/bento/parts';
import { Cta, Display, Kicker, Lede, Tag } from '@/components/press/bento/type';
import { FigureTile } from '@/components/press/government/GovTiles';
import { plateOf } from '@/components/press/government/plates';
import {
  MandateBoard,
  type MandateBoardCopy,
} from '@/components/press/mandate/MandateBoard';
import board from '@/components/press/mandate/Mandate.module.css';
import { civicMandate } from '@/server/read/mandate';
import { MANDATE_MIN_BALLOTS } from '@/server/domain/mandate/mandate';
import {
  DEMO_MUNICIPAL,
  DEMO_NATIONAL,
  DEMO_QUERY_FLAG,
  DEMO_TOTALS,
  isDemoRequested,
} from '@/server/domain/mandate/demoMandate';
import { localePath, navHref, type Locale } from '@/lib/i18n';
import styles from './page.module.css';

// The register moves when a ballot closes, not between one reader and the
// next; five minutes matches the desks and the municipal profiles.
export const revalidate = 300;

interface PageProps {
  params: Promise<{ locale: Locale }>;
  /** `?demo=1` presents an invented register instead of the counted one. */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

interface MandateCopy extends MandateBoardCopy {
  metaTitle: string;
  metaDescription: string;
  crumbHome: string;
  crumbMandate: string;
  kicker: string;
  titleLead: string;
  titleAccent: string;
  standfirst: string;
  totalDecided: string;
  totalStanding: string;
  totalBallots: string;
  totalAuthorities: string;
  method: string;
  demoStamp: string;
  demoNote: string;
  /** The board's sheet: the register itself. */
  boardLabel: string;
  /** Where every decision on the register came from, and the way to one. */
  nextLead: string;
  openCta: string;
}

const COPY: Record<Locale, MandateCopy> = {
  he: {
    metaTitle: 'המנדט האזרחי',
    metaDescription:
      'מה שהאזרחים כבר החליטו: כל ההכרעות שנספרו בהצבעות האזרחיות, מול הממשלה והכנסת ומול כל רשות מקומית.',
    crumbHome: 'ראשי',
    crumbMandate: 'המנדט האזרחי',
    kicker: 'המנדט האזרחי · THE CIVIC MANDATE',
    titleLead: 'הוכרע על ידי',
    titleAccent: 'האזרחים.',
    standfirst:
      'זה מה שנספר עד כה. כל שורה כאן היא הכרעה של תושבים מאומתים בנושא אחד - מול מי היא מופנית, כמה קולות עומדים מאחוריה, ובאיזה רוב. הכרעות שנסגרו מסומנות ככאלה; הצבעות שעוד פתוחות מוצגות כמצב נוכחי בלבד.',
    totalDecided: 'הכרעות שנסגרו',
    totalStanding: 'מצב בהצבעות פתוחות',
    totalBallots: 'קולות שנספרו',
    totalAuthorities: 'רשויות שנמענו',
    method: `הכרעה נספרת מ-${MANDATE_MIN_BALLOTS} קולות ומעלה, ורק כשיש עמדה מובילה אחת. תיקו אינו הכרעה.`,
    demoStamp: 'הדגמה · DEMO',
    demoNote:
      'המסך הזה מציג מנדט לדוגמה לצורכי הצגה בלבד. ההכרעות, הרוב ומספרי הקולות שבו הומצאו ואינם תוצאה של הצבעה. המנדט האמיתי נמצא בכתובת הזו ללא ?demo=1.',
    boardLabel: 'פנקס ההכרעות',
    nextLead: 'כל הכרעה בפנקס הזה התחילה כהצבעה פתוחה של תושבים מאומתים.',
    openCta: 'להצבעות הפתוחות',
    tabNational: 'ממשלה וכנסת',
    tabMunicipal: 'מדינה · רשויות',
    decided: 'הוכרע',
    standing: 'מצב נוכחי',
    decidedNote: 'ההצבעה נסגרה. זו עמדת התושבים בנושא.',
    standingNote: 'ההצבעה עדיין פתוחה - המספר יכול להשתנות עד לסגירה.',
    ballotsUnit: 'קולות',
    marginLabel: 'פער',
    marginUnit: 'נקודות',
    authorityFilterLabel: 'סינון לפי רשות',
    authorityAll: 'כל הרשויות',
    emptyNational: 'עוד לא הוכרע דבר ברמה הארצית.',
    emptyMunicipal: 'עוד לא הוכרע דבר ברשויות.',
    emptyNote:
      'הנושאים פתוחים והספירה רצה. ברגע שהצבעה תיסגר עם רוב ברור, ההחלטה תופיע כאן בשם התושבים שהצביעו בה.',
    emptyStamp: 'הספירה רצה · COUNTING',
    emptyCta: 'להצבעות הפתוחות ←',
    readVote: 'לרשומת ההצבעה ←',
    decidedThat: 'הוכרע על ידי האזרחים ש-',
  },
  en: {
    metaTitle: 'The civic mandate',
    metaDescription:
      'What the residents have already decided: every counted civic decision, addressed to the government and the Knesset or to a named local authority.',
    crumbHome: 'Home',
    crumbMandate: 'The civic mandate',
    kicker: 'THE CIVIC MANDATE',
    titleLead: 'Decided by',
    titleAccent: 'the residents.',
    standfirst:
      'This is what has been counted so far. Every line is a decision taken by verified residents on one topic - who it is addressed to, how many votes stand behind it, and at what majority. Closed decisions are stamped as such; open ballots are shown as a current standing only.',
    totalDecided: 'Closed decisions',
    totalStanding: 'Standings on open ballots',
    totalBallots: 'Votes counted',
    totalAuthorities: 'Authorities addressed',
    method: `A decision is counted from ${MANDATE_MIN_BALLOTS} votes up, and only where one position leads. A tie is not a decision.`,
    demoStamp: 'DEMO',
    demoNote:
      'This screen shows a sample mandate for presentation only. Its decisions, majorities and vote counts are invented and are not the result of any ballot. The real register is at this address without ?demo=1.',
    boardLabel: 'The register of decisions',
    nextLead: 'Every decision on this register began as an open ballot of verified residents.',
    openCta: 'To the open ballots',
    tabNational: 'Government & Knesset',
    tabMunicipal: 'The state · authorities',
    decided: 'Decided',
    standing: 'Standing',
    decidedNote: 'The ballot is closed. This is the residents’ position on it.',
    standingNote: 'The ballot is still open - this can change before it closes.',
    ballotsUnit: 'votes',
    marginLabel: 'margin',
    marginUnit: 'points',
    authorityFilterLabel: 'Filter by authority',
    authorityAll: 'All authorities',
    emptyNational: 'Nothing has been decided nationally yet.',
    emptyMunicipal: 'Nothing has been decided in the authorities yet.',
    emptyNote:
      'The topics are open and the count is running. The moment a ballot closes with a clear majority, the decision appears here in the name of the residents who cast it.',
    emptyStamp: 'COUNTING',
    emptyCta: 'To the open ballots →',
    readVote: 'Vote record →',
    decidedThat: 'The residents decided that',
  },
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = COPY[locale];
  return { title: t.metaTitle, description: t.metaDescription };
}

/**
 * The civic mandate - the register of what residents have decided.
 *
 * The desks are the present tense of this product and this page is its
 * perfect tense: a topic leaves the desk when it closes and arrives here as
 * an instruction with a number behind it. It is deliberately one page rather
 * than a per-authority tab buried in each profile, because the argument the
 * product makes is cumulative - a single authority ignoring one decision is a
 * dispute, and a register of decisions is a mandate.
 */
export default async function MandatePage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  const t = COPY[locale];
  const query = await searchParams;
  /* Presentation mode. The counted register is not consulted at all here, so
     a demo run can never be a partial mix of invented and real decisions. */
  const demo = isDemoRequested(query[DEMO_QUERY_FLAG]);
  const mandate = demo
    ? { national: [...DEMO_NATIONAL], municipal: [...DEMO_MUNICIPAL], totals: DEMO_TOTALS }
    : await civicMandate();
  /* Null when the counted register could not be read: every figure is then
     withheld and the board says so, never that nothing was decided. */
  const unreadable = mandate === null;
  const count = (value: number | null) => (
    <Figure value={value} locale={locale} withheld={BENTO_COPY[locale].withheld} />
  );
  /* Every figure on a demo run carries the stamp where it is read: a total
     screenshotted on its own must still say it was invented. */
  const demoTag = demo ? <Tag dot>{t.demoStamp}</Tag> : null;

  return (
    <BentoMain page="mandate">
      {/* ---- Opening: the register's title and its counted state ---------- */}
      <Sheet composition="mosaic" label={t.crumbMandate}>
        <Tile area="head" kind="bare" className={styles.head}>
          <nav className={styles.crumbs} aria-label={t.crumbMandate}>
            <Mark n={1} />
            <a href={localePath(locale)}>{t.crumbHome}</a>
            <span aria-hidden>/</span>
            <span aria-current="page">{t.crumbMandate}</span>
          </nav>
          {/* The stamp sits with the headline, not in a footnote: anything
              that can be screenshotted has to carry its own disclaimer. */}
          {demo && (
            <p className={board.demoBanner} role="status">
              <span className={board.demoStamp}>{t.demoStamp}</span>
              {t.demoNote}
            </p>
          )}
          <div className={styles.title}>
            <Mark n={2} />
            <Kicker>{t.kicker}</Kicker>
            <Display>
              {t.titleLead} <span className={styles.red}>{t.titleAccent}</span>
            </Display>
            <Lede>{t.standfirst}</Lede>
          </div>
        </Tile>
        <FigureTile area="a" mark={3} kind="spot" label={t.totalDecided} figure={count(mandate?.totals.decided ?? null)}>
          {demoTag}
        </FigureTile>
        <FigureTile area="b" mark={4} label={t.totalStanding} figure={count(mandate?.totals.standing ?? null)}>
          {demoTag}
        </FigureTile>
        <FigureTile area="c" mark={5} label={t.totalBallots} figure={count(mandate?.totals.ballotsCounted ?? null)}>
          {demoTag}
        </FigureTile>
        <FigureTile area="d" mark={6} label={t.totalAuthorities} figure={count(mandate?.totals.authorities ?? null)}>
          {demoTag}
        </FigureTile>
        <Tile area="e" mark={7} className={styles.legend}>
          <span className={styles.stamp} data-standing="decided">
            {t.decided}
          </span>
          <Lede>{t.decidedNote}</Lede>
        </Tile>
        <Tile area="f" mark={8} className={styles.legend}>
          <span className={styles.stamp} data-standing="standing">
            {t.standing}
          </span>
          <Lede>{t.standingNote}</Lede>
        </Tile>
        <PlateTile area="tall" plate={plateOf(locale, 'square')} mark={9}>
          <Notch corner="top-start" mark={10}>
            <Tag dot>{t.crumbMandate}</Tag>
          </Notch>
        </PlateTile>
      </Sheet>

      {/* ---- The register ------------------------------------------------- */}
      <Sheet composition="notch" label={t.boardLabel}>
        <Tile area="slab" mark={1} className={styles.board}>
          <MandateBoard
            national={mandate?.national ?? []}
            municipal={mandate?.municipal ?? []}
            copy={
              unreadable
                ? {
                    ...t,
                    emptyNational: BENTO_COPY[locale].unreadable,
                    emptyMunicipal: BENTO_COPY[locale].unreadable,
                  }
                : t
            }
            locale={locale}
          />
        </Tile>
        <Tile area="a" mark={2} className={styles.method}>
          {demoTag}
          <Kicker>{t.boardLabel}</Kicker>
          <Lede>{t.method}</Lede>
        </Tile>
        <PlateTile area="b" plate={plateOf(locale, 'decision')} mark={3} />
        <Tile area="c" kind="ink" mark={4} className={styles.next}>
          <Lede>{t.nextLead}</Lede>
          <Cta href={navHref(locale, 'votes')} tone="secondary" onward>
            {t.openCta}
          </Cta>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
