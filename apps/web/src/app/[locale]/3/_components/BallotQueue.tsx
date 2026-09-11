import type { CSSProperties } from 'react';
import Link from 'next/link';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import type { Locale } from '@/lib/i18n';
import { sideHref, type Ballot } from '../_lib/ballot';
import styles from './BallotQueue.module.css';

interface QueueCopy {
  heading: string;
  standfirst: string;
  standingAria: string;
  daysOf: (n: number) => string;
  ballotsOf: (n: number) => string;
  noBallots: string;
  all: string;
  arrow: string;
  emptyLocal: string;
  emptyNational: string;
}

const COPY: Record<Locale, QueueCopy> = {
  he: {
    heading: 'מה עוד פתוח עכשיו',
    standfirst: 'כל שורה היא קלפי פתוחה. בחרו צד כאן, או פתחו את הנושא במלואו.',
    standingAria: 'המצב הנוכחי',
    daysOf: (n) => (n === 0 ? 'נסגר היום' : n === 1 ? 'נסגר מחר' : `${n} ימים`),
    ballotsOf: (n) => `${n.toLocaleString('he-IL')} קולות`,
    noBallots: 'טרם הוצבע',
    all: 'לכל ההצבעות',
    arrow: '←',
    emptyLocal: 'אין כרגע נושא מקומי פתוח.',
    emptyNational: 'אין כרגע נושא ארצי פתוח. הדסק הארצי בהכנה.',
  },
  en: {
    heading: 'What else is open now',
    standfirst: 'Every row is an open ballot. Pick a side here, or open the topic in full.',
    standingAria: 'Current standing',
    daysOf: (n) => (n === 0 ? 'closes today' : n === 1 ? 'closes tomorrow' : `${n} days`),
    ballotsOf: (n) => `${n.toLocaleString('en-US')} votes`,
    noBallots: 'No votes yet',
    all: 'All votes',
    arrow: '→',
    emptyLocal: 'No local topic is open right now.',
    emptyNational: 'No national topic is open right now. The national desk is in preparation.',
  },
};

interface BallotQueueProps {
  /** Anchor target - the fold link points at the first queue. */
  id: string;
  /** The desk this queue prints: local councils, or the Knesset. */
  label: string;
  ballots: Ballot[];
  locale: Locale;
  /** Only the closing queue carries the link to the full ledger. */
  allHref?: string;
}

/**
 * One desk's open ballots, as a ruled ledger rather than a row of cards.
 *
 * A server component on purpose: nothing here holds a selection, so nothing
 * here needs to ship. Each row offers both sides as plain links carrying
 * `?option=`, which means the variant's hypothesis - answer first, read
 * second - survives past the fold without a single kilobyte of client state.
 * The row is not itself a link: two side links inside a row link would be
 * invalid, and the reader would lose the choice the row is for.
 *
 * Rendered once per sovereign. An empty desk still prints its label and says
 * it is empty - a national section that vanishes on a quiet week teaches the
 * reader the platform is municipal, which is the opposite of true.
 */
export function BallotQueue({ id, label, ballots, locale, allHref }: BallotQueueProps) {
  const t = COPY[locale];
  const national = ballots[0]?.scope === 'national' || id.includes('national');

  return (
    <section className={styles.queue} id={id} aria-labelledby={`${id}-label`}>
      <header className={styles.head}>
        <p className={styles.kicker} id={`${id}-label`}>
          {label}
        </p>
        {/* The heading is set once, on the first desk - the second is the same
            question asked of a different sovereign, not a new section. */}
        {allHref ? null : (
          <>
            <h2 className={styles.heading}>{t.heading}</h2>
            <p className={styles.standfirst}>{t.standfirst}</p>
          </>
        )}
      </header>

      {ballots.length === 0 ? (
        <p className={styles.empty}>
          {national ? t.emptyNational : t.emptyLocal}
        </p>
      ) : (
        <ol className={styles.rows}>
          {ballots.map((ballot, i) => (
            <li
              className={styles.row}
              key={ballot.id}
              style={{ '--i': i } as CSSProperties}
            >
              <span className={styles.index} aria-hidden>
                {String(i + 1).padStart(2, '0')}
              </span>

              <div className={styles.subject}>
                {/* The instrument, for bills: a reader needs to know whether
                    they are answering a law or a motion before they answer. */}
                {ballot.kicker ? (
                  <span className={styles.instrument}>{ballot.kicker}</span>
                ) : null}
                <Link href={ballot.href} className={styles.title}>
                  {ballot.headline}
                </Link>
                <p className={styles.meta}>
                  <MunicipalityLink name={ballot.city} locale={locale} />
                  <span className={styles.sep} aria-hidden>
                    ·
                  </span>
                  <span className={styles.tabular}>
                    {ballot.total > 0 ? t.ballotsOf(ballot.total) : t.noBallots}
                  </span>
                </p>
              </div>

              <div
                className={styles.standing}
                role="img"
                aria-label={`${t.standingAria}: ${ballot.forSide?.pct ?? 0}% / ${ballot.againstSide?.pct ?? 0}%`}
              >
                <span className={styles.track}>
                  <span
                    className={styles.forBar}
                    style={{ '--pct': `${ballot.forSide?.pct ?? 0}%` } as CSSProperties}
                  />
                  <span
                    className={styles.againstBar}
                    style={{ '--pct': `${ballot.againstSide?.pct ?? 0}%` } as CSSProperties}
                  />
                </span>
                <span className={`${styles.split} ${styles.tabular}`}>
                  {ballot.forSide?.pct ?? 0}% / {ballot.againstSide?.pct ?? 0}%
                </span>
              </div>

              <div className={styles.sides}>
                {ballot.forSide ? (
                  <Link
                    href={sideHref(ballot, ballot.forSide)}
                    className={`${styles.sideLink} ${styles.sideFor}`}
                  >
                    {ballot.forSide.label}
                  </Link>
                ) : null}
                {ballot.againstSide ? (
                  <Link
                    href={sideHref(ballot, ballot.againstSide)}
                    className={styles.sideLink}
                  >
                    {ballot.againstSide.label}
                  </Link>
                ) : null}
              </div>

              <span className={`${styles.days} ${styles.tabular}`}>
                {t.daysOf(ballot.daysLeft)}
              </span>
            </li>
          ))}
        </ol>
      )}

      {allHref ? (
        <Link href={allHref} className={styles.all}>
          <span>{t.all}</span>
          <span aria-hidden>{t.arrow}</span>
        </Link>
      ) : null}
    </section>
  );
}
