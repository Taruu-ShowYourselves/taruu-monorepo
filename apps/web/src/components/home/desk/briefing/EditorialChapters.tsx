'use client';

/**
 * The editorial chapters' bodies (docs/HOME_CANVAS_BUILD.md §4.2, the canvas
 * board Desk-A): in brief (the player, why it comes up now, the two sides,
 * what is not known), who tried before (the attempts in order and what the
 * record measured), who it affects, and who proposes. Each prints only what
 * its record holds (`BallotBriefing`); its figures lie flat on the chapter's
 * tint, divided by hairlines.
 */
import { useRef, type CSSProperties } from 'react';
import Link from 'next/link';
import {
  shiftPercentOf,
  type BriefingChart,
  type BriefingShift,
  type SourceLink,
} from '@sync/civic/living-consensus/ballot-briefing';
import { formatCount } from '@sync/civic/living-consensus/civic-format';
import { DESK_BRIEFING_COPY } from '@sync/civic/press/DeskBriefing.copy';
import { localePrefix, type Locale } from '@/lib/i18n';
import palette from '../Tones.module.css';
import type {
  BriefChapter,
  ChapterKind,
  HistoryChapter,
  ImpactChapter,
  ProposersChapter,
} from './chapters';
import { Glyph } from './icons';
import { stepSpanOf, type BriefingStep, type StepFigure } from './steps';
import { useStepPlayer } from './useStepPlayer';
import styles from './Editorial.module.css';

/** The player's heading: what the in-brief chapter is named by. */
export const PLAYER_TITLE_ID = 'desk-player-title';

/** A chart of bars on one scale from zero, the proposal's own bar in the chapter's full mark. */
export function Bars({
  chart,
  locale,
}: {
  readonly chart: BriefingChart;
  readonly locale: Locale;
}) {
  const top = Math.max(1, ...chart.bars.map((bar) => bar.value));
  return (
    <ol className={styles.bars} aria-label={chart.title}>
      {chart.bars.map((bar) => (
        <li key={bar.label} className={styles.bar} data-proposed={bar.proposed || undefined}>
          <span className={styles.barColumn}>
            <span className={styles.barValue}>{formatCount(bar.value, locale)}</span>
            <span
              className={styles.barMark}
              style={{ '--bar': bar.value / top } as CSSProperties}
              aria-hidden="true"
            />
          </span>
          <span className={styles.barLabel}>{bar.label}</span>
        </li>
      ))}
    </ol>
  );
}

/* The slope's drawing, in its own viewBox's units. */
const SLOPE = {
  width: 400,
  height: 220,
  base: 190,
  top: 24,
  near: 80,
  far: 320,
  label: 214,
  dot: 8,
  lift: 20,
};
/** Headroom over the higher reading, so its figure stands inside the drawing. */
const SLOPE_HEADROOM = 1.15;
const SIGNED_MINUS = '\u2212';

/** Two readings joined by a line, earlier where the line of reading starts, from a zero baseline. */
function Slope({
  shift,
  rtl,
  locale,
}: {
  readonly shift: BriefingShift;
  readonly rtl: boolean;
  readonly locale: Locale;
}) {
  const peak = Math.max(shift.from.value, shift.to.value) * SLOPE_HEADROOM || 1;
  const yOf = (value: number) => SLOPE.base - (value / peak) * (SLOPE.base - SLOPE.top);
  const points = [
    { ...shift.from, x: rtl ? SLOPE.far : SLOPE.near, later: false },
    { ...shift.to, x: rtl ? SLOPE.near : SLOPE.far, later: true },
  ].map((point) => ({ ...point, y: yOf(point.value) }));
  const [from, to] = points;
  return (
    <figure className={styles.slope}>
      <svg
        className={styles.slopeChart}
        viewBox={`0 0 ${SLOPE.width} ${SLOPE.height}`}
        role="img"
        aria-label={points
          .map((point) => `${point.label}: ${formatCount(point.value, locale)}`)
          .join(', ')}
      >
        <line
          className={styles.slopeBase}
          x1={SLOPE.near - 40}
          x2={SLOPE.far + 40}
          y1={SLOPE.base}
          y2={SLOPE.base}
        />
        {points.map((point) => (
          <line
            key={`tick-${point.label}`}
            className={styles.slopeTick}
            x1={point.x}
            x2={point.x}
            y1={point.y}
            y2={SLOPE.base}
          />
        ))}
        {from && to ? (
          <path className={styles.slopeLine} d={`M${from.x},${from.y} L${to.x},${to.y}`} />
        ) : null}
        {points.map((point) => (
          <g key={point.label}>
            <circle
              className={styles.slopeDot}
              data-later={point.later || undefined}
              cx={point.x}
              cy={point.y}
              r={SLOPE.dot}
            />
            <text
              className={styles.slopeValue}
              x={point.x}
              y={point.y - SLOPE.lift}
              textAnchor="middle"
            >
              {formatCount(point.value, locale)}
            </text>
            <text className={styles.slopeYear} x={point.x} y={SLOPE.label} textAnchor="middle">
              {point.label}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className={styles.note}>{shift.note}</figcaption>
    </figure>
  );
}

/** The chapter's sources: checked https links only (`SourceLink`, the briefing's boundary). */
function Sources({
  sources,
  locale,
}: {
  readonly sources: readonly SourceLink[];
  readonly locale: Locale;
}) {
  if (sources.length === 0) return null;
  return (
    <p className={styles.sources}>
      <span>{DESK_BRIEFING_COPY[locale].brief.sourcesTitle}:</span>
      {sources.map((source) => (
        <a key={source.href} href={source.href} target="_blank" rel="noopener noreferrer">
          {source.label}
        </a>
      ))}
    </p>
  );
}

function StepFigureView({
  figure,
  locale,
}: {
  readonly figure: StepFigure;
  readonly locale: Locale;
}) {
  if (figure.kind === 'bars') return <Bars chart={figure.chart} locale={locale} />;
  return (
    <ul className={styles.stepRows}>
      {figure.rows.map((row) => (
        <li key={`${row.figure}:${row.note}`} className={styles.stepRow}>
          <span
            className={`${styles.stepDot} ${palette.tone}`}
            data-tone={row.tone === 'for' || row.tone === 'against' ? row.tone : undefined}
            data-mark={row.tone}
            aria-hidden="true"
          />
          <span className={styles.stepRowText}>
            <span className={styles.stepRowFigure}>{row.figure}</span>
            {row.note ? <span className={styles.stepRowNote}>{row.note}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The player ("התדריך שלכם"): the ballot told step by step, one line and its
 * figure a step, each leading to its chapter in full. It plays by itself
 * where motion is welcome (`useStepPlayer`), and is a stepper otherwise.
 */
function Player({
  steps,
  locale,
  onChapter,
}: {
  readonly steps: readonly BriefingStep[];
  readonly locale: Locale;
  readonly onChapter: (kind: ChapterKind) => void;
}) {
  const copy = DESK_BRIEFING_COPY[locale];
  const root = useRef<HTMLElement>(null);
  const player = useStepPlayer(steps.length, (at) => stepSpanOf(steps[at]?.text ?? ''), root);
  const step = steps[player.at];
  if (!step) return null;
  const last = steps.length - 1;
  return (
    <section ref={root} className={styles.player} aria-label={copy.brief.playerLabel}>
      <div className={styles.playerHead}>
        {player.canPlay ? (
          <button
            type="button"
            className={styles.playButton}
            aria-label={player.state === 'playing' ? copy.brief.pause : copy.brief.play}
            onClick={player.toggle}
          >
            <Glyph
              name={player.state === 'playing' ? 'pause' : 'play'}
              className={styles.playGlyph}
            />
          </button>
        ) : null}
        <div className={styles.playerName}>
          <h3 id={PLAYER_TITLE_ID} className={styles.playerTitle}>
            {copy.brief.playerTitle}
          </h3>
          <p className={styles.playerStatus}>
            {copy.brief.status(
              player.at + 1,
              steps.length,
              player.canPlay ? player.state : 'still'
            )}
          </p>
        </div>
      </div>

      {/* Keyed by the step, so each step arrives as it is told. */}
      <div key={step.name} className={styles.playerBody} data-figure={step.figure?.kind}>
        <div className={styles.playerSay}>
          <p className={styles.playerText} aria-live="polite">
            {step.text}
          </p>
          {step.chapter !== 'brief' ? (
            <button
              type="button"
              className={styles.toChapter}
              onClick={() => {
                onChapter(step.chapter);
              }}
            >
              {copy.brief.toChapter(copy.tabs[step.chapter])}
            </button>
          ) : null}
        </div>
        {step.figure ? <StepFigureView figure={step.figure} locale={locale} /> : null}
      </div>

      <div className={styles.playerSteps}>
        <ol className={styles.stepList}>
          {steps.map((item, index) => (
            <li key={item.name}>
              <button
                type="button"
                className={styles.stepPick}
                aria-current={index === player.at ? 'step' : undefined}
                data-state={index < player.at ? 'past' : index === player.at ? 'now' : 'ahead'}
                data-playing={(index === player.at && player.state === 'playing') || undefined}
                style={{ '--step-span': stepSpanOf(item.text) } as CSSProperties}
                onClick={() => {
                  player.pick(index);
                }}
              >
                <span className={styles.stepTrack} aria-hidden="true">
                  <span className={styles.stepFill} />
                </span>
                <span className={styles.stepLabel}>{copy.brief.steps[item.name]}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className={styles.stepArrows}>
          <button
            type="button"
            className={styles.arrow}
            aria-label={copy.brief.backStep}
            disabled={player.at === 0}
            onClick={() => {
              player.pick(player.at - 1);
            }}
          >
            <Glyph name="back" className={styles.arrowGlyph} />
          </button>
          <button
            type="button"
            className={styles.arrow}
            aria-label={copy.brief.nextStep}
            disabled={player.at === last}
            onClick={() => {
              player.pick(player.at + 1);
            }}
          >
            <Glyph name="on" className={styles.arrowGlyph} />
          </button>
        </div>
      </div>
    </section>
  );
}

const signedPercent = (percent: number): string =>
  `${percent < 0 ? SIGNED_MINUS : '+'}${Math.abs(percent)}%`;

/** In brief: the player, why it comes up now, the two sides, and what is not known yet. */
export function BriefBody({
  chapter,
  steps,
  locale,
  rtl,
  onChapter,
}: {
  readonly chapter: BriefChapter;
  readonly steps: readonly BriefingStep[];
  readonly locale: Locale;
  readonly rtl: boolean;
  readonly onChapter: (kind: ChapterKind) => void;
}) {
  const copy = DESK_BRIEFING_COPY[locale].brief;
  const { why, sides, unknown, sources } = chapter.parts;
  return (
    <div className={styles.parts}>
      <Player steps={steps} locale={locale} onChapter={onChapter} />

      {why ? (
        <section className={styles.part} aria-labelledby="desk-brief-why">
          <div className={styles.why}>
            <div className={styles.whySay}>
              <h4 id="desk-brief-why" className={styles.partTitle}>
                <Glyph name="falling" className={styles.partGlyph} />
                {why.title}
              </h4>
              <bdi dir="ltr" className={styles.shift}>
                {signedPercent(shiftPercentOf(why))}
              </bdi>
              <p className={styles.body}>{why.text}</p>
            </div>
            <Slope shift={why} rtl={rtl} locale={locale} />
          </div>
        </section>
      ) : null}

      {sides ? (
        <section className={styles.part} aria-labelledby="desk-brief-sides">
          <h4 id="desk-brief-sides" className={styles.partTitle}>
            <Glyph name="sides" className={styles.partGlyph} />
            {copy.sidesTitle}
          </h4>
          <div className={styles.sides}>
            {(
              [
                ['for', copy.forTitle, sides.for],
                ['against', copy.againstTitle, sides.against],
              ] as const
            ).map(([tone, title, text]) => (
              <div key={tone} className={styles.side}>
                <p className={styles.sideTitle}>
                  <span className={`${styles.sideMark} ${palette.tone}`} data-tone={tone}>
                    <Glyph name={tone} className={styles.sideGlyph} />
                  </span>
                  {title}
                </p>
                <p className={styles.sideText}>{text}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {unknown ? (
        <p className={`${styles.part} ${styles.unknown}`}>
          <Glyph name="unknown" className={styles.partGlyph} />
          <span>
            <b className={styles.unknownTitle}>{copy.unknownTitle}:</b> {unknown}
          </span>
        </p>
      ) : null}

      <Sources sources={sources} locale={locale} />
    </div>
  );
}

/** Who tried before: each attempt in order, then what the record measured over the years. */
export function HistoryBody({
  chapter,
  locale,
}: {
  readonly chapter: HistoryChapter;
  readonly locale: Locale;
}) {
  const { steps, charts, sources } = chapter.parts;
  return (
    <div className={styles.parts}>
      <ol className={styles.timeline}>
        {steps.map((step) => (
          <li key={`${step.year}:${step.government}`} className={styles.moment}>
            <span className={styles.momentDot} aria-hidden="true" />
            <span className={styles.momentYear}>{step.year}</span>
            <span className={styles.momentGovernment}>{step.government}</span>
            <span className={styles.momentWho}>{step.who}</span>
            <span className={styles.momentChange}>{step.change}</span>
          </li>
        ))}
      </ol>
      {charts.length > 0 ? (
        <div className={styles.charts}>
          {charts.map((chart, index) => (
            <section
              key={chart.title}
              className={styles.chart}
              aria-labelledby={`desk-history-chart-${index}`}
            >
              <h4 id={`desk-history-chart-${index}`} className={styles.partTitle}>
                {chart.title}
              </h4>
              <Bars chart={chart} locale={locale} />
            </section>
          ))}
        </div>
      ) : null}
      <Sources sources={sources} locale={locale} />
    </div>
  );
}

/** Who it affects: each group, and where measured its figure and what it counts. */
export function ImpactBody({ chapter }: { readonly chapter: ImpactChapter }) {
  return (
    <ul className={styles.groups}>
      {chapter.parts.groups.map((group) => (
        <li key={group.who} className={styles.group}>
          <Glyph name="impact" className={styles.groupGlyph} />
          <span className={styles.groupWho}>{group.who}</span>
          {group.figure ? <span className={styles.groupFigure}>{group.figure}</span> : null}
          {group.note ? <span className={styles.groupNote}>{group.note}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Who proposes: each member, their part and faction, linked to their profile where it has one. */
export function ProposersBody({
  chapter,
  locale,
}: {
  readonly chapter: ProposersChapter;
  readonly locale: Locale;
}) {
  const copy = DESK_BRIEFING_COPY[locale].proposers;
  return (
    <ul className={styles.groups}>
      {chapter.parts.map((member) => (
        <li key={`${member.name}:${member.role}`} className={styles.group}>
          {member.slug ? (
            <Link
              className={styles.groupWho}
              href={`${localePrefix(locale)}/government/${encodeURIComponent(member.slug)}`}
            >
              {member.name}
            </Link>
          ) : (
            <span className={styles.groupWho}>{member.name}</span>
          )}
          <span className={styles.groupNote}>
            {[copy.roles[member.role], member.faction].filter(Boolean).join(', ')}
          </span>
        </li>
      ))}
    </ul>
  );
}
