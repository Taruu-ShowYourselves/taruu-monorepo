/**
 * The score claim (docs/REAL_TIME_DIFFUSION_UI.md §13.7): the thesis chapter
 * with its door and the score cards scattered or stacked by the frame's
 * width. Pure: the scores, the town and the theme in, a section out.
 */

import { formatScore, scoreBand } from '@sync/civic/living-consensus/score';
import { STAGE_COPY, type StageCopy } from '@sync/civic/press/BeatStages.copy';
import { CHAPTER_CTA_COPY, CHAPTER_DOORS, chapterDoor } from '@sync/civic/press/ChapterCta.copy';
import { atDepth, CARD_DEPTH, CARD_MARKS, CARD_SLOTS, DEPTH_ORIGIN } from '@sync/civic/press/field';
import type { LedgerMarkKind } from '@sync/civic/press/ledger-marks';
import {
  bandGlyph,
  scoreCards,
  type ScoreCard,
  type ScoreSource,
} from '@sync/civic/press/score-cards';
import { KNESSET_SCOPE } from '@sync/shared';
import { FRONT_PAGE_CHAPTERS, THESIS_BEATS } from '@sync/civic/press/thesisBeats';
import {
  box,
  chunked,
  column,
  door,
  filled,
  ground,
  inked,
  instrument,
  row,
  rule,
  runsOf,
  section,
  text,
  veil,
  type Locale,
  type Theme,
} from '../../components';
import type { BoxElement, Element, Style } from '../../layout';
import { CSS_REM, fluid } from '../../tokens';
import { sheetReserve } from '../dock';
import { rulers, slotInset, type Rulers } from '../intro';

/**
 * The sections, in the readable homepage's order, by the names both faces use
 * (`@sync/civic`'s list, the site's `[data-section]` marks; A7 holds the two to
 * one census); the desks' ids are the readable site's anchors, so its links
 * into the page land.
 */
import { DOOR_LABEL_WEIGHT, SMALL, styled } from '../rules';
import type { FrameSize } from '../rules';

/**
 * The score claim (`ThesisChapters` `.chapter`, `.copy`, `.head`, `.note`,
 * `.cta`) and its stage (`BeatStages` `.stage`, `.stageKicker`, `.scoreCard`
 * and its rows), as the site's stylesheets write them. Past 1100 CSS px the
 * cards hang at their slots behind the centred claim, each at its depth;
 * from there down the site stacks them under the claim as a grid at full
 * depth - three across, two on a phone with the last cards folded away.
 */
export const CLAIM = {
  /** `.chapter` padding-block-end: clamp(space-8, 8vh, space-16). */
  padBottom: { minRem: 2, vh: 8, maxRem: 4 },
  /** `.copy`: inline-size min(100% - 2 gutters, 52rem), row gap space-4. */
  copyMaxRem: 52,
  copyGapRem: 1,
  /** `.head`: clamp(text-2xl, 4.6vw, text-5xl), 900, line-height 1.12. */
  headFont: { minRem: 1.728, vw: 4.6, maxRem: 2.986 },
  headWeight: 900,
  headLead: 1.12,
  /** `.note`: clamp(text-base, 1.6vw, text-lg) over 44ch, line-height 1.55. */
  noteFont: { minRem: 1, vw: 1.6, maxRem: 1.2 },
  noteCh: 44,
  noteLead: 1.55,
  /** `.cta`: margin-block-start space-2, mono text-sm 800, padding 0.7em 1.5em, the glyph 0.5em on. */
  ctaTopRem: 0.5,
  ctaPadEm: { vertical: 0.7, horizontal: 1.5 },
  /** `.stage` inset: clamp(5rem, 11vh, 7.5rem) 0 clamp(2.5rem, 7vh, 5rem). */
  stageTop: { minRem: 5, vh: 11, maxRem: 7.5 },
  stageBottom: { minRem: 2.5, vh: 7, maxRem: 5 },
  /** `.stageKicker`: bottom clamp(1.6rem, 4vh, 3.5rem), end max(50% - 42rem, 4vw), mono clamp(0.54rem, 0.66vw, 0.68rem) 800. */
  kickerBottom: { minRem: 1.6, vh: 4, maxRem: 3.5 },
  kickerEndHalfRem: 42,
  kickerEndVw: 4,
  kickerFont: { minRem: 0.54, vw: 0.66, maxRem: 0.68 },
  kickerWeight: 800,
  /** `.scoreCard`: min(17vw, 13rem) wide, gap 0.34rem, padding 0.85rem 0.95rem; its 24% border is under the veil floor. */
  cardWidth: { minRem: 0, vw: 17, maxRem: 13 },
  cardGapRem: 0.34,
  cardPadRem: { vertical: 0.85, horizontal: 0.95 },
  /** `.scoreLabel`: body 0.68rem 750 in the soft ink. */
  labelFontRem: 0.68,
  labelWeight: 750,
  /** `.demoStamp`: 0.4rem on, padding 0.05rem 0.32rem, mono 0.5rem 800 punched from the red. */
  stampGapRem: 0.4,
  stampPadRem: { vertical: 0.05, horizontal: 0.32 },
  stampFontRem: 0.5,
  stampWeight: 800,
  /** `.scoreValue`: display clamp(1.3rem, 2vw, 2rem) 900, line-height 0.98, in the red when the band is down. */
  valueFont: { minRem: 1.3, vw: 2, maxRem: 2 },
  valueWeight: 900,
  valueLead: 0.98,
  /** `.scoreBandGlyph`: 0.55em of the value. */
  glyphEm: 0.55,
  /** `.scoreMark`: min(8vw, 5.5rem) wide at 68% of the ink. */
  markWidth: { minRem: 0, vw: 8, maxRem: 5.5 },
  markShare: 0.68,
  /** `.scoreTrack`: 0.38rem tall (its 12% ground is under the floor); the zero mark 1px, 0.12rem past each edge. */
  trackRem: 0.38,
  zeroPastRem: 0.12,
  zeroPx: 1,
  /** `.scoreSub`: mono 0.52rem in the soft ink. */
  subFontRem: 0.52,
  /** Stacked (`max-width: 1100px`): three columns, gap space-3, row gap clamp(space-6, 5vh, space-10), padding-block-end clamp(space-8, 8vh, space-12), the kicker 0.6rem. */
  stackBelowPx: 1100,
  stackedColumns: 3,
  stackedGapRem: 0.75,
  stackedRowGap: { minRem: 1.5, vh: 5, maxRem: 2.5 },
  stackedPadBottom: { minRem: 2, vh: 8, maxRem: 3 },
  stackedKickerRem: 0.6,
  /** A phone (`max-width: 800px`): two columns, gap space-2, the first four cards, gap 0.22rem, padding 0.6rem 0.7rem, the kicker 0.5rem. */
  phoneBelowPx: 800,
  phoneColumns: 2,
  phoneGapRem: 0.5,
  phoneCards: 4,
  phoneCardGapRem: 0.22,
  phoneCardPadRem: { vertical: 0.6, horizontal: 0.7 },
  phoneKickerRem: 0.5,
  /**
   * The entrance (`ThesisChapters.module.css`, "Entrance", armed by
   * `<Reveal />` at its default threshold): the copy's children rise 18 px
   * and fade in over 0.65 s on `--np-ease`, 120 ms apart; the evidence layer
   * behind them fades in after 80 ms.
   */
  entrance: {
    threshold: 0.25,
    ms: 650,
    riseCss: 18,
    copyDelaysMs: [0, 120, 240],
    stageDelayMs: 80,
  },
} as const;

/** The signed track's length in score points: −100 to +100. */
export const TRACK_SPAN = 200;

/** The glyph stands off its label by an en space: the site's `gap: 0.5em`. */
export const EN_SPACE = ' ';
export const THIN_SPACE = ' ';

export const PERCENT_UNIT = 100;

/** How a stacked stage sets at a CSS width: the site's two narrow grids. */
export interface Stacking {
  readonly columns: number;
  readonly gapRem: number;
  readonly cards: number;
  readonly cardGapRem: number;
  readonly cardPadRem: { readonly vertical: number; readonly horizontal: number };
  readonly kickerRem: number;
}

export const stackingAt = (cssWidth: number): Stacking | null =>
  cssWidth <= CLAIM.phoneBelowPx
    ? {
        columns: CLAIM.phoneColumns,
        gapRem: CLAIM.phoneGapRem,
        cards: CLAIM.phoneCards,
        cardGapRem: CLAIM.phoneCardGapRem,
        cardPadRem: CLAIM.phoneCardPadRem,
        kickerRem: CLAIM.phoneKickerRem,
      }
    : cssWidth <= CLAIM.stackBelowPx
      ? {
          columns: CLAIM.stackedColumns,
          gapRem: CLAIM.stackedGapRem,
          cards: CARD_SLOTS.length,
          cardGapRem: CLAIM.cardGapRem,
          cardPadRem: CLAIM.cardPadRem,
          kickerRem: CLAIM.stackedKickerRem,
        }
      : null;

export interface ScoreCardProps {
  readonly id: string;
  readonly mark: LedgerMarkKind;
  /** The depth's scale on every size; 1 where the card sets at full depth. */
  readonly scale: number;
  /** The card's outer width, model px. */
  readonly width: number;
  readonly gapRem: number;
  readonly padRem: { readonly vertical: number; readonly horizontal: number };
}

/** A card's padding, model px, at its scale. */
export const cardPadding = (r: Rulers, props: ScoreCardProps) => ({
  vertical: r.rem(props.padRem.vertical) * props.scale,
  horizontal: r.rem(props.padRem.horizontal) * props.scale,
});

/**
 * One score card's face: the label with its stamp where the score is a
 * demonstration, the signed score with its arrow (both in the red when the
 * band is down), the instrument on the magnitude, the track whose bar runs
 * from zero by the deviation, and the scope line.
 */
export function scoreCardFace(
  r: Rulers,
  words: StageCopy,
  card: ScoreCard,
  props: ScoreCardProps
): Element[] {
  const { t } = r;
  const { scale, id } = props;
  const band = scoreBand(card.score);
  const red = band === 'down';
  const labelFont = t.fontPx(CLAIM.labelFontRem * CSS_REM * scale, 'body', CLAIM.labelWeight);
  const stampFont = t.fontPx(CLAIM.stampFontRem * CSS_REM * scale, 'meta', CLAIM.stampWeight);
  const valueFont = t.fontPx(fluid(CLAIM.valueFont, r.css) * scale, 'display', CLAIM.valueWeight);
  const glyphFont = t.fontPx(
    (valueFont.sizePx / t.zoom) * CLAIM.glyphEm,
    'display',
    CLAIM.valueWeight
  );
  const subFont = t.fontPx(CLAIM.subFontRem * CSS_REM * scale, 'meta');
  const label = row({ align: 'center', gap: r.rem(CLAIM.stampGapRem) * scale }, [
    inked('soft', {}, [
      text(runsOf(card.label, labelFont), { lineHeight: t.lineHeight(labelFont) }),
    ]),
    ...(card.demo
      ? [
          filled(
            'red',
            {
              padding: {
                vertical: r.rem(CLAIM.stampPadRem.vertical) * scale,
                horizontal: r.rem(CLAIM.stampPadRem.horizontal) * scale,
              },
            },
            [text(runsOf(words.demoStamp, stampFont), { lineHeight: t.lineHeight(stampFont) })],
            { id: `${id}:stamp` }
          ),
        ]
      : []),
  ]);
  const value = text(
    [
      { text: formatScore(card.score), font: valueFont, key: red ? 'red' : 'body' },
      { text: `${THIN_SPACE}${bandGlyph(band)}`, font: glyphFont, key: red ? 'red' : 'body' },
    ],
    { lineHeight: valueFont.sizePx * CLAIM.valueLead },
    { id: `${id}:value` }
  );
  const magnitude = card.score === null ? null : Math.abs(card.score);
  const mark = veil(CLAIM.markShare, {}, [
    instrument(r.fl(CLAIM.markWidth) * scale, props.mark, magnitude),
  ]);
  // Zero is drawn and the bar runs from it: its length is the deviation, not the value.
  const trackHeight = r.rem(CLAIM.trackRem) * scale;
  const past = r.rem(CLAIM.zeroPastRem) * scale;
  const from = card.score === null ? 0.5 : 0.5 + Math.min(0, card.score) / TRACK_SPAN;
  const span = card.score === null ? 0 : Math.abs(card.score) / TRACK_SPAN;
  const inner = props.width - 2 * cardPadding(r, props).horizontal;
  const track = box(
    { position: 'relative', height: trackHeight, alignSelf: 'stretch' },
    [
      filled(
        'ink',
        {
          position: 'absolute',
          inset: { top: 0, bottom: 0, start: inner * from },
          width: inner * span,
        },
        [],
        { id: `${id}:bar` }
      ),
      rule(t, 'hair', {
        position: 'absolute',
        inset: { top: -past, start: inner / 2 },
        width: t.zoom * CLAIM.zeroPx,
        height: trackHeight + 2 * past,
      }),
    ],
    { id: `${id}:track` }
  );
  const sub = inked('soft', {}, [
    text(runsOf(card.score === null ? words.scoreUnmeasured : card.sub, subFont), {
      lineHeight: t.lineHeight(subFont),
    }),
  ]);
  return [label, value, mark, track, sub];
}

export const cardStyle = (r: Rulers, props: ScoreCardProps): Style => ({
  width: props.width,
  gap: r.rem(props.gapRem) * props.scale,
  padding: cardPadding(r, props),
  align: 'start',
});

/** The scattered stage: each card at its slot, scaled and veiled by its depth, the kicker at the foot. */
export function scatteredStage(
  r: Rulers,
  words: StageCopy,
  cards: readonly ScoreCard[],
  frame: FrameSize
): BoxElement[] {
  const top = r.fl(CLAIM.stageTop);
  const bottom = r.fl(CLAIM.stageBottom);
  const height = Math.max(0, frame.height - top - bottom);
  const stage = box(
    { position: 'absolute', inset: { top, bottom, left: 0, right: 0 } },
    cards.flatMap((card, index) => {
      const slot = CARD_SLOTS.at(index);
      const mark = CARD_MARKS.at(index);
      if (!slot || !mark) return [];
      const scale = atDepth(CARD_DEPTH.scale, slot.depth);
      const props = {
        id: `claim:card:${card.key}`,
        mark,
        scale,
        width: r.fl(CLAIM.cardWidth) * scale,
        gapRem: CLAIM.cardGapRem,
        padRem: CLAIM.cardPadRem,
      };
      return [
        veil(
          atDepth(CARD_DEPTH.opacity, slot.depth),
          {
            ...cardStyle(r, props),
            position: 'absolute',
            inset: slotInset(slot, frame.width, height),
            scaled: { by: scale, origin: DEPTH_ORIGIN },
          },
          scoreCardFace(r, words, card, props),
          { id: props.id }
        ),
      ];
    }),
    { id: 'claim:stage' }
  );
  const end =
    r.t.zoom *
    Math.max(
      r.css.width / 2 - CLAIM.kickerEndHalfRem * CSS_REM,
      (r.css.width * CLAIM.kickerEndVw) / PERCENT_UNIT
    );
  const kicker_ = box(
    { position: 'absolute', inset: { bottom: r.fl(CLAIM.kickerBottom), end } },
    [styled(r, words.scoresKicker, CLAIM.kickerFont, 'meta', CLAIM.kickerWeight, { ink: 'red' })],
    { id: 'claim:kicker' }
  );
  return [stage, kicker_];
}

/** The stacked stage: the kicker over the cards in rows, each on its own rounded paper at full depth. */
export function stackedStage(
  r: Rulers,
  words: StageCopy,
  cards: readonly ScoreCard[],
  stacking: Stacking,
  frame: FrameSize
): BoxElement {
  const { t } = r;
  const kickerFont = t.fontPx(stacking.kickerRem * CSS_REM, 'meta', CLAIM.kickerWeight);
  const gap = r.rem(stacking.gapRem);
  // The grid's width is the copy's; its columns share it less the gaps between them.
  const width = Math.min(frame.width - 2 * t.space(6), r.rem(CLAIM.copyMaxRem));
  const columnWidth = (width - (stacking.columns - 1) * gap) / stacking.columns;
  const shown = cards.slice(0, stacking.cards).flatMap((card, index) => {
    const mark = CARD_MARKS.at(index);
    if (!mark) return [];
    const props = {
      id: `claim:card:${card.key}`,
      mark,
      scale: 1,
      width: columnWidth,
      gapRem: stacking.cardGapRem,
      padRem: stacking.cardPadRem,
    };
    return [ground(cardStyle(r, props), scoreCardFace(r, words, card, props), { id: props.id })];
  });
  return column(
    { alignSelf: 'center', width, gap },
    [
      text(runsOf(words.scoresKicker, kickerFont, 'red'), { lineHeight: t.lineHeight(kickerFont) }),
      ...chunked(shown, stacking.columns).map((cells) => row({ gap, align: 'stretch' }, cells)),
    ],
    { id: 'claim:stage' }
  );
}

/** A chapter's copy: the headline (its stress in the red), the note, the door with its glyph. */
export function chapterCopy(
  r: Rulers,
  locale: Locale,
  index: number,
  town: string | null
): BoxElement | null {
  const { t } = r;
  const beat = THESIS_BEATS[locale][index];
  const kind = CHAPTER_DOORS[index];
  if (!beat || !kind) return null;
  const chapterDoor_ = chapterDoor(kind, town, locale);
  const headFont = t.fontPx(fluid(CLAIM.headFont, r.css), 'display', CLAIM.headWeight);
  const noteFont = t.fontPx(fluid(CLAIM.noteFont, r.css), 'body');
  const ctaFont = t.font(SMALL, 'meta', DOOR_LABEL_WEIGHT);
  return column(
    {
      align: 'center',
      alignSelf: 'center',
      width: '100%',
      maxWidth: r.rem(CLAIM.copyMaxRem),
      gap: r.rem(CLAIM.copyGapRem),
    },
    [
      text(
        runsOf(beat.head, headFont),
        { lineHeight: headFont.sizePx * CLAIM.headLead, textAlign: 'center', balance: 0.5 },
        { id: `claim:${index}` }
      ),
      ...(beat.note !== undefined
        ? [
            inked(
              'soft',
              { maxWidth: t.ch(noteFont, CLAIM.noteCh) },
              [
                text(runsOf(beat.note, noteFont), {
                  lineHeight: noteFont.sizePx * CLAIM.noteLead,
                  textAlign: 'center',
                  balance: 0.5,
                }),
              ],
              { id: `claim:${index}:note` }
            ),
          ]
        : []),
      box(
        { margin: { top: r.rem(CLAIM.ctaTopRem) } },
        [
          door(t, `${chapterDoor_.label}${EN_SPACE}${CHAPTER_CTA_COPY[locale].glyph}`, {
            id: `claim:${index}:door`,
            target: { kind: 'leaves', path: chapterDoor_.path },
            face: 'meta',
            step: SMALL,
            padding: {
              vertical: ctaFont.sizePx * CLAIM.ctaPadEm.vertical,
              horizontal: ctaFont.sizePx * CLAIM.ctaPadEm.horizontal,
            },
          }),
        ],
        { id: `claim:${index}:cta` }
      ),
    ],
    { id: `claim:copy:${index}` }
  );
}

/**
 * The score claim: a full-height chapter with its copy centred, and the
 * score cards behind it - or, stacked, under it - where the chapter is the
 * score's.
 */
export function claim(
  t: Theme,
  locale: Locale,
  town: string | null,
  frame: FrameSize,
  scores: ScoreSource
): BoxElement {
  const r = rulers(t, frame);
  const words = STAGE_COPY[locale];
  const copies = FRONT_PAGE_CHAPTERS.flatMap((index) => {
    const copy = chapterCopy(r, locale, index, town);
    return copy ? [copy] : [];
  });
  const scored = FRONT_PAGE_CHAPTERS.some((index) => CHAPTER_DOORS[index] === 'score');
  const cards = scored ? scoreCards(scores, words, KNESSET_SCOPE) : [];
  const stacking = stackingAt(r.css.width);
  const stage = !scored
    ? []
    : stacking
      ? [stackedStage(r, words, cards, stacking, frame)]
      : scatteredStage(r, words, cards, frame);
  const { entrance } = CLAIM;
  // The copy's children, each chapter's in its order: the head, the note where there is one, the door.
  const copyRows = copies.flatMap((copy) =>
    copy.children.flatMap((child, index) =>
      child.id === undefined ? [] : [{ id: child.id, delayMs: entrance.copyDelaysMs[index] ?? 0 }]
    )
  );
  return section(
    t,
    {
      id: 'claim',
      surface: 'paper-2',
      entrance: {
        threshold: entrance.threshold,
        ms: entrance.ms,
        riseCss: entrance.riseCss,
        rows: [
          ...(scored
            ? [{ id: 'claim:stage', delayMs: entrance.stageDelayMs, fades: true as const }]
            : []),
          ...copyRows,
        ],
      },
      full: true,
      frameHeight: frame.height,
      // The chapter is full-bleed: its field scatters to the frame's edges, not the container's.
      style: {
        position: 'relative',
        justify: 'center',
        maxWidth: frame.width,
        padding: {
          horizontal: t.space(6),
          top: sheetReserve(r),
          bottom: r.fl(stacking ? CLAIM.stackedPadBottom : CLAIM.padBottom),
        },
        gap: stacking ? r.fl(CLAIM.stackedRowGap) : 0,
      },
    },
    stacking ? [...copies, ...stage] : [...stage, ...copies]
  );
}
