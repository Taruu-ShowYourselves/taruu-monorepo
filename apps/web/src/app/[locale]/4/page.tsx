import type { Metadata } from 'next';
import { KNESSET_SCOPE } from '@sync/shared';
import { Masthead } from '@/components/press';
import { Colophon, HowToJoin } from '@/components/press/sections';
import { activeVotesWithOptions } from '@/server/read/active-votes';
import { civicMandate } from '@/server/read/mandate';
import { localePath, localePrefix, type Locale } from '@/lib/i18n';
import styles from './ledger.module.css';

/* Same window and same reasoning as the other arms: the figures re-poll
   nothing on this page, so only the pre-hydration shell can be stale and only
   for a minute. */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'תראו · פנקס ההחלטות',
    /* A/B variant. It must never compete with the canonical homepage in the
       index, and it must not accumulate inbound links mid-test. */
    robots: { index: false, follow: false },
    alternates: { canonical: '/' },
  };
}

interface HomeVariant4Props {
  params: Promise<{ locale: Locale }>;
}

/** Jerusalem, always - the dateline of a paper published in Israel. */
function issueDateOf(locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'he' ? 'he-IL' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date());
}

/**
 * One printed line of the ledger, derived from a live tally rather than the
 * mandate domain: the mandate refuses to print a standing until a count
 * clears its thresholds, which on a young ledger prints an empty receipt on
 * exactly the page whose argument is "look how much is written here". The
 * line says what leads and by how much, and never calls an open count a
 * decision.
 */
interface LedgerLineData {
  voteId: string;
  authority: string;
  title: string;
  /** The option currently ahead, in the ballot's own words. */
  leading: string | null;
  /** Share of ballots behind the leading option, 0-100 rounded. */
  share: number;
  ballots: number;
}

function toLedgerLine(vote: {
  id: string;
  title: string;
  municipality_id: string;
  options: { text: string; votes: number | null }[];
}): LedgerLineData {
  const counted = vote.options.map((o) => ({
    text: o.text,
    votes: o.votes ?? 0,
  }));
  const total = counted.reduce((sum, o) => sum + o.votes, 0);
  const leader = counted.reduce(
    (best, o) => (o.votes > best.votes ? o : best),
    { text: '', votes: -1 }
  );

  return {
    voteId: vote.id,
    authority: vote.municipality_id,
    title: vote.title,
    leading: total > 0 ? leader.text : null,
    share: total > 0 ? Math.round((leader.votes / total) * 100) : 0,
    ballots: total,
  };
}

function LedgerLine({
  line,
  index,
  locale,
}: {
  line: LedgerLineData;
  index: number;
  locale: Locale;
}) {
  return (
    <a
      className={styles.line}
      style={{ '--i': index } as React.CSSProperties}
      href={`${localePrefix(locale)}/votes/${line.voteId}`}
    >
      <span className={styles.lineMeta}>
        <span>{line.authority}</span>
        <span className={styles.leader} aria-hidden />
        <span>פתוח להצבעה</span>
      </span>
      <p className={styles.lineTitle}>{line.title}</p>
      {line.leading ? (
        <span className={styles.lineVerdict}>
          <span>מוביל: {line.leading}</span>
          <strong>
            {line.share}% · {line.ballots.toLocaleString('he-IL')} קולות
          </strong>
        </span>
      ) : (
        <span className={styles.lineVerdict}>
          <span>עדיין אין קולות — השורה מחכה לראשון</span>
        </span>
      )}
    </a>
  );
}

/** One book of the ledger: a labelled column of lines. */
function LedgerBook({
  kicker,
  title,
  lines,
  emptyText,
  locale,
}: {
  kicker: string;
  title: string;
  lines: LedgerLineData[];
  emptyText: string;
  locale: Locale;
}) {
  return (
    <section className={styles.ledger} aria-label={title}>
      <p className={styles.ledgerKicker}>{kicker}</p>
      <h2 className={styles.ledgerTitle}>{title}</h2>
      {lines.length > 0 ? (
        lines
          .slice(0, 5)
          .map((line, i) => (
            <LedgerLine
              key={line.voteId}
              line={line}
              index={i}
              locale={locale}
            />
          ))
      ) : (
        <p className={styles.empty}>{emptyText}</p>
      )}
    </section>
  );
}

/**
 * Homepage variant 4 of 4 - "the ledger".
 *
 * Variants 1-3 all vary how fast a resident reaches a ballot. This arm leads
 * with the consequence instead of the ask: the first screen is the public
 * record itself - the government book and the municipal book, each printing
 * what leads and by how many - and the call to action is adding a line to
 * that record, not casting a vote into a void.
 *
 * The lines are derived from the live tallies (the same read the desks use),
 * not from the mandate domain: the mandate's thresholds are right for a page
 * of decisions and wrong for this one, where they printed an empty receipt on
 * a young ledger. Decided totals still come from the mandate, because a
 * decision needs its thresholds.
 *
 * The hypothesis under test: proof of consequence converts better than speed
 * to a ballot. Same press furniture as the control - the variable is the
 * argument, not the design system.
 */
export default async function HomepageVariantFour({
  params,
}: HomeVariant4Props) {
  const { locale } = await params;

  /* Both reads degrade to empty rather than throwing (build-time prerender in
     CI has no service-role key - #39); a young ledger prints honest absences. */
  const [votes, mandate] = await Promise.all([
    activeVotesWithOptions(),
    civicMandate(),
  ]);

  const lines = votes
    .map(toLedgerLine)
    .sort((a, b) => b.ballots - a.ballots);

  const national = lines.filter((l) => l.authority === KNESSET_SCOPE);
  const municipal = lines.filter((l) => l.authority !== KNESSET_SCOPE);

  const ballotsCast = lines.reduce((sum, l) => sum + l.ballots, 0);
  const authorities = new Set(municipal.map((l) => l.authority)).size;

  return (
    <div className={`np-page ${styles.page}`}>
      <main>
        <div className={styles.hero}>
          <div className={styles.mastheadCompact}>
            <Masthead
              locale={locale}
              liveDashboardHref={`${localePath(locale, '/4')}#books`}
            />
          </div>

          <header className={styles.manifest}>
            <h1 className={styles.headline}>כל קול נרשם. כל הכרעה נשמרת.</h1>
            <p className={styles.claim}>
              תראו היא פלטפורמת הצבעה ציבורית: שאלות אמיתיות מול הממשלה ומול
              הרשויות המקומיות, וכל קול הוא שורה בפנקס פתוח שכולם יכולים לבדוק.
            </p>
            <div className={styles.actions}>
              <a className={styles.cta} href="#books">
                הוסיפו שורה לפנקס
              </a>
              <a
                className={styles.ctaGhost}
                href={localePath(locale, '/mandate')}
              >
                הפנקס המלא
              </a>
            </div>
            <dl className={styles.totals}>
              <div className={styles.totalCell}>
                <dt className={styles.totalLabel}>הצבעות פתוחות</dt>
                <dd className={styles.totalFigure}>
                  {lines.length.toLocaleString('he-IL')}
                </dd>
              </div>
              <div className={styles.totalCell}>
                <dt className={styles.totalLabel}>קולות שנספרו</dt>
                <dd className={styles.totalFigure}>
                  {ballotsCast.toLocaleString('he-IL')}
                </dd>
              </div>
              <div className={styles.totalCell}>
                <dt className={styles.totalLabel}>רשויות</dt>
                <dd className={styles.totalFigure}>
                  {authorities.toLocaleString('he-IL')}
                </dd>
              </div>
              <div className={styles.totalCell}>
                <dt className={styles.totalLabel}>הכרעות בפנקס</dt>
                <dd className={styles.totalFigure}>
                  {mandate.totals.decided.toLocaleString('he-IL')}
                </dd>
              </div>
            </dl>
          </header>

          <div id="books" className={styles.books}>
            <LedgerBook
              kicker="ספר ראשון · ממשלה"
              title="מול הכנסת והממשלה"
              lines={national}
              emptyText="אין כרגע שאלה לאומית פתוחה — הגיליון הבא בהכנה."
              locale={locale}
            />
            <LedgerBook
              kicker="ספר שני · רשויות"
              title="מול הרשויות המקומיות"
              lines={municipal}
              emptyText="אין כרגע שאלה מקומית פתוחה — הגיליון הבא בהכנה."
              locale={locale}
            />
          </div>

          <p className={styles.imprint}>
            גיליון {issueDateOf(locale)} · ירושלים · כל שורה ניתנת לביקורת
          </p>
        </div>

        <HowToJoin locale={locale} />
      </main>
      <Colophon locale={locale} />
    </div>
  );
}
