import 'server-only';
import { civicMandate } from '@/server/read/mandate';
import { localePrefix, type Locale } from '@/lib/i18n';
import { MandateSheet } from './MandateSheet';
import { STAGE_COPY as COPY } from '@sync/civic/press/BeatStages.copy';
import styles from './BeatStages.module.css';

/**
 * The backdrops the thesis beats stand in front of.
 *
 * Each beat makes a different claim, so each gets the part of the product that
 * makes that claim true rather than a pattern that decorates it. The ballots
 * themselves are not here: the beat about legitimacy is backed by the live
 * carousel, the real desk rather than a drawing of it. What is here is the
 * mandate read out of them. These are server components off the same reads
 * the rest of the site uses - the intro is a client island, so they are handed
 * down as nodes rather than fetched again. The scores those ballots add up to
 * print on the home's score sheet (docs/HOME_SHEETS.md §3.4).
 *
 * Every one of them prints an honest empty state. A young ledger is a true
 * fact about this product today, and a backdrop that invented decisions to
 * look busy would be inventing exactly the thing the page is asking to be
 * trusted about.
 */

/* ------------------------------------------------------------------ */
/* Beat: the court - the mandate that would be handed over.             */
/* ------------------------------------------------------------------ */

/**
 * The mandate as it would be read out: one clause per decision, in the
 * ballot's own words, with the majority behind it. This is the same register
 * the /mandate page prints in full - the beat is a window onto it, not a
 * separate claim.
 */
export async function BeatMandateStage({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const mandate = await civicMandate();
  const clauses = mandate === null ? [] : [...mandate.national, ...mandate.municipal].slice(0, 4);

  return (
    <div className={styles.stage} aria-hidden>
      <span className={styles.stageKicker}>{t.mandateKicker}</span>

      <MandateSheet
        clauses={clauses}
        votePathPrefix={`${localePrefix(locale)}/votes`}
        numberLocale={locale === 'he' ? 'he-IL' : 'en-US'}
        copy={{
          lead: t.mandateLead,
          empty: t.mandateEmpty,
          emptyNote: t.mandateEmptyNote,
          shareUnit: t.mandateShareUnit,
          ballotsUnit: t.ballotsUnit,
          demoStamp: t.demoStamp,
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* The opening splash: the mandate sheet as the hero's witness.         */
/* ------------------------------------------------------------------ */

/**
 * The same sheet the court beat stands on, standing beside the opening claim
 * instead of scattered behind it. A wrapper class undoes the stage scatter -
 * the sheet is the card here, not a mark in a field.
 */
export async function OpeningMandateSheet({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const mandate = await civicMandate();
  const clauses = mandate === null ? [] : [...mandate.national, ...mandate.municipal].slice(0, 6);

  return (
    <div className={styles.openingSheet}>
      <MandateSheet
        clauses={clauses}
        votePathPrefix={`${localePrefix(locale)}/votes`}
        numberLocale={locale === 'he' ? 'he-IL' : 'en-US'}
        copy={{
          lead: t.mandateLead,
          empty: t.mandateEmpty,
          emptyNote: t.mandateEmptyNote,
          shareUnit: t.mandateShareUnit,
          ballotsUnit: t.ballotsUnit,
          demoStamp: t.demoStamp,
        }}
      />
    </div>
  );
}
