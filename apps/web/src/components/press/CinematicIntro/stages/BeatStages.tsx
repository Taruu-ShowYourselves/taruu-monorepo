import 'server-only';
import { ScoreText } from '@/components/uikit/score-text';
import { scoreBand } from '@/lib/civic/score';
import { municipalityCivicStats } from '@/server/read/municipality-stats';
import { governmentStats } from '@/server/read/government';
import { civicMandate } from '@/server/read/mandate';
import { localePrefix, type Locale } from '@/lib/i18n';
import { LedgerMark } from '../ledgerMarks';
import { CARD_MARKS, CARD_SLOTS } from '@sync/civic/press/field';
import { bandGlyph, scoreCards } from '@sync/civic/press/score-cards';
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
 * scores those ballots add up to, and the mandate read out of them. All three are server components off the same reads
 * the rest of the site uses - the intro is a client island, so they are handed
 * down as nodes rather than fetched again.
 *
 * Every one of them prints an honest empty state. A young ledger is a true
 * fact about this product today, and a backdrop that invented decisions to
 * look busy would be inventing exactly the thing the page is asking to be
 * trusted about.
 */

const he = (value: number, locale: Locale) =>
  value.toLocaleString(locale === 'he' ? 'he-IL' : 'en-US');

/** Where a stage's cards hang in the field, clear of the centred beat column. */
function slotStyle(index: number) {
  const slot = CARD_SLOTS[index % CARD_SLOTS.length];
  return {
    '--card-x': `${slot.x * 100}%`,
    '--card-y': `${slot.y * 100}%`,
    '--depth': slot.depth,
  } as React.CSSProperties;
}

/* ------------------------------------------------------------------ */
/* Beat: the rating - the scores the answers add up to.                 */
/* ------------------------------------------------------------------ */

/**
 * The score cards, on the same signed −100..+100 track the government and
 * municipality profiles use, built by the shared `scoreCards`: where the
 * ledger has no reading yet, a fixed demonstration stands in, stamped on the
 * face of the card (the same contract as the demo mandate); a measured score
 * always wins over its demo.
 */
export async function BeatScoresStage({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const [gov, authorities] = await Promise.all([governmentStats(), municipalityCivicStats()]);
  const cards = scoreCards(
    {
      gov: gov.unwrapOr(null),
      authorities: authorities.map((authority) => ({
        municipality: authority.municipality,
        openTopics: authority.openTopics ?? 0,
        overallScore: authority.overallScore,
      })),
    },
    t,
    t.knessetScope
  );

  /* Each card carries its own instrument (see ledgerMarks): the reading and
     the drawing of it, the way the opening field prints its figures. One
     kind per slot, never repeated. */

  return (
    <div className={styles.stage} aria-hidden>
      <span className={styles.stageKicker}>{t.scoresKicker}</span>
      {cards.map((card, index) => (
        <article
          className={styles.scoreCard}
          data-thesis-metric
          data-depth={CARD_SLOTS[index % CARD_SLOTS.length].depth}
          data-band={scoreBand(card.score)}
          key={card.key}
          style={slotStyle(index)}
        >
          <span className={styles.scoreLabel}>
            {card.label}
            {card.demo && <b className={styles.demoStamp}>{t.demoStamp}</b>}
          </span>
          <b className={styles.scoreValue}>
            <ScoreText score={card.score} />
            <i className={styles.scoreBandGlyph} data-band={scoreBand(card.score)}>
              {bandGlyph(scoreBand(card.score))}
            </i>
          </b>
          {/* The instrument draws the reading's magnitude on the 0-100 face. */}
          <LedgerMark
            className={styles.scoreMark}
            kind={CARD_MARKS[index % CARD_MARKS.length]}
            value={card.score === null ? null : Math.abs(card.score)}
          />
          {/* Zero is drawn, and the bar runs from it, so the length of the bar
              is the deviation rather than the value - the same track the
              profiles use. */}
          <span className={styles.scoreTrack} aria-hidden>
            <i
              style={{
                insetInlineStart: `${card.score === null ? 50 : 50 + Math.min(0, card.score) / 2}%`,
                inlineSize: `${card.score === null ? 0 : Math.abs(card.score) / 2}%`,
              }}
            />
            <u />
          </span>
          <span className={styles.scoreSub}>
            {card.score === null ? t.scoreUnmeasured : card.sub}
          </span>
        </article>
      ))}
    </div>
  );
}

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
