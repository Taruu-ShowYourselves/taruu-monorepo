import { KNESSET_SCOPE } from '@sync/shared';
import { NewsButton } from '@/components/press/NewsButton';
import { activeVotes } from '@/server/read/active-votes';
import { Reveal } from '@/components/press/sections/Reveal';
import { localePath, type Locale } from '@/lib/i18n';
import { LiveLedger } from './LiveLedger';
import styles from './FrontPageLead.module.css';

interface FrontPageLeadCopy {
  kicker: string;
  headline: string;
  headlineAccent: string;
  standfirst: string;
  primaryCta: string;
  secondaryCta: string;
  arrow: string;
  stepsLabel: string;
  steps: { term: string; detail: string }[];
}

const COPY: Record<Locale, FrontPageLeadCopy> = {
  he: {
    kicker: 'מהדורה חיה · כל הארץ',
    headline: 'מה באמת חושבים ביישוב שלך,',
    headlineAccent: 'ספור.',
    standfirst:
      'תַּרְאוּ היא מערכת הצבעות לתושבים - על מה שעל סדר היום ברשות המקומית ובכנסת. כל קול נבדק מול זהות ומיקום, הספירה גלויה בזמן אמת, וההשתתפות חינם.',
    primaryCta: 'לנושאים ברשות שלי',
    secondaryCta: 'לנושאים שעל שולחן הכנסת',
    arrow: '←',
    stepsLabel: 'איך זה עובד',
    steps: [
      { term: 'בוחרים נושא', detail: 'ברשות המקומית או בכנסת' },
      { term: 'מאמתים תושבוּת', detail: 'זהות ומיקום, פעם אחת' },
      { term: 'מצביעים', detail: 'והספירה גלויה לכולם' },
    ],
  },
  en: {
    kicker: 'Live edition · nationwide',
    headline: 'What your town actually thinks,',
    headlineAccent: 'counted.',
    standfirst:
      'Taruu is a voting system for residents - on what is actually on the agenda, in your authority and in the Knesset. Every voice is checked against identity and place, every tally is open while it runs, and taking part is free.',
    primaryCta: 'Topics in my authority',
    secondaryCta: 'Topics before the Knesset',
    arrow: '→',
    stepsLabel: 'How it works',
    steps: [
      { term: 'Pick a topic', detail: 'local authority or Knesset' },
      { term: 'Verify residency', detail: 'identity and place, once' },
      { term: 'Vote', detail: 'and the tally is open to all' },
    ],
  },
};

/**
 * Variant 1's lead: the front page as a hard cut.
 *
 * Where the control opens with the cinematic intro and gives every section a
 * screen of its own, this one puts the claim and the live figures in the same
 * viewport - argument on the reading column, evidence on the rail beside it -
 * and drops the reader onto the desk in one scroll. Asymmetric by
 * construction: the type column is nearly twice the rail, and the rail is
 * dropped below the headline's baseline instead of aligned to it.
 */
export async function FrontPageLead({ locale = 'he' }: { locale?: Locale }) {
  const t = COPY[locale];

  // Both counts off the ledger the desks below already pull (request-memoised,
  // so this is free). The national figure is on the first screen on purpose:
  // 58 government topics were open while the page said nothing about them,
  // because they sat behind an unselected tab.
  // A failed read withholds both counts rather than printing zeros.
  const seed = (await activeVotes()).match(
    (votes) => {
      const national = votes.filter((v) => v.municipality_id === KNESSET_SCOPE).length;
      return { local: votes.length - national, national };
    },
    () => null
  );

  return (
    /* The masthead's live-pulse link anchors here on the variant: this rail
       IS the live count, and sending the reader to another page's overlay
       would take them off the page being measured. */
    <section
      id="live-count"
      data-lead
      className={styles.section}
      aria-labelledby="front-page-lead-headline"
    >
      <Reveal threshold={0.05} />
      <div className={styles.inner}>
        <div className={styles.lead}>
          <p className={styles.kicker} style={{ '--i': 0 } as React.CSSProperties}>
            {t.kicker}
          </p>
          <h1
            id="front-page-lead-headline"
            className={styles.headline}
            style={{ '--i': 1 } as React.CSSProperties}
          >
            {t.headline} <em className={styles.headlineAccent}>{t.headlineAccent}</em>
          </h1>
          <p className={styles.standfirst} style={{ '--i': 2 } as React.CSSProperties}>
            {t.standfirst}
          </p>
          <div className={styles.actions} style={{ '--i': 3 } as React.CSSProperties}>
            <NewsButton href={localePath(locale, '/votes')} size="lg" trailing={t.arrow}>
              {t.primaryCta}
            </NewsButton>
            <NewsButton
              href={localePath(locale, '/knesset')}
              size="lg"
              variant="outline"
              trailing={t.arrow}
            >
              {t.secondaryCta}
            </NewsButton>
          </div>
          {/* The mechanism, in three lines, on the first screen. The variant
              previously opened with a claim and no explanation of what the
              reader was looking at. */}
          <div className={styles.steps} style={{ '--i': 4 } as React.CSSProperties}>
            <p className={styles.stepsLabel}>{t.stepsLabel}</p>
            <ol className={styles.stepList}>
              {t.steps.map((step) => (
                <li key={step.term} className={styles.step}>
                  <b>{step.term}</b>
                  <span>{step.detail}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className={styles.rail} style={{ '--i': 2 } as React.CSSProperties}>
          <LiveLedger locale={locale} seed={seed} />
        </div>
      </div>
    </section>
  );
}
