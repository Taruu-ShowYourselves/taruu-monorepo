'use client';

import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { localeDirections, navHref } from '@sync/civic/i18n/config';
import {
  SCORE_SECTION_COPY,
  type ScoreBodyKey,
  type ScoreLine,
  type ScoreSectionCopy,
} from '@sync/civic/press/ScoreSection.copy';
import { familyVars } from '@/components/home/family-ink';
import { ScoreText } from '@/components/uikit/score-text';
import type { Locale } from '@/lib/i18n';
import {
  AXES,
  axisCopy,
  BODY_LINKS,
  bodyCopy,
  familyOfAxis,
  gaugeOf,
  overallNote,
  percentFrame,
  pictureDots,
  toneOf,
  type AxisView,
  type BodyView,
  type Direction,
  type PictureView,
} from './score-model';
import styles from './ScoreDesk.module.css';

/** Custom properties set from data (a weight, a family's roles): the stylesheet holds every rule. */
const vars = (values: Readonly<Record<`--${string}`, number | string>>): CSSProperties =>
  values as CSSProperties;

/** A line of copy with its signed scores set as scores. */
function Line({ line }: { readonly line: ScoreLine }) {
  return (
    <>
      {line.map((part, index) =>
        typeof part === 'string' ? part : <ScoreText key={index} score={part.score} />
      )}
    </>
  );
}

/** A signed score, or the words for its absence, in its tone. */
function Score({
  score,
  none,
  className,
}: {
  readonly score: number | null;
  readonly none: string;
  readonly className: string;
}) {
  return (
    <span className={className} data-tone={toneOf(score)}>
      {score === null ? none : <ScoreText score={score} />}
    </span>
  );
}

/** What a panel draws from its read: a mark for each percent of the matched topics or the registered. */
function Picture({
  picture,
  direction,
  copy,
}: {
  readonly picture: PictureView;
  readonly direction: Direction;
  readonly copy: ScoreSectionCopy;
}) {
  const label =
    picture.kind === 'matched'
      ? copy.matchedAria(picture.alike, picture.unlike)
      : copy.turnoutAria(picture.voted);
  return (
    <svg
      className={styles.picture}
      viewBox={`0 0 ${percentFrame.width} ${percentFrame.height}`}
      role="img"
      aria-label={label}
    >
      {pictureDots(picture, direction).map((dot, index) => (
        <circle
          key={index}
          className={styles.dot}
          data-tone={dot.tone}
          cx={dot.x}
          cy={dot.y}
          r={dot.r}
        />
      ))}
    </svg>
  );
}

/** The overall score, the parts it rests on at their weights, and what is still missing. */
function Overall({ view, copy }: { readonly view: BodyView; readonly copy: ScoreSectionCopy }) {
  return (
    <div className={styles.overall} data-theme="dark">
      <span className={styles.overallLabel}>{copy.overallLabel}</span>
      <Score score={view.overall} none={copy.overallNone} className={styles.overallValue} />
      <div className={styles.shares} aria-hidden="true">
        {view.parts.map((part) => (
          <span
            key={part.key}
            className={styles.share}
            data-tone={toneOf(part.score)}
            style={vars({ '--weight': part.percent })}
          >
            <span className={styles.shareBar} />
            <span className={styles.shareName}>{axisCopy(view, part.key, copy).name}</span>
          </span>
        ))}
      </div>
      <p className={styles.overallNote}>{overallNote(view, copy)}</p>
    </div>
  );
}

/** The reader's own values on one axis's scale, and the score they give; never the read's. */
function TryIt({
  id,
  body,
  axis,
  values,
  onChange,
  copy,
  words,
}: {
  readonly id: string;
  readonly body: ScoreBodyKey;
  readonly axis: string;
  readonly values: readonly number[];
  readonly onChange: (values: readonly number[]) => void;
  readonly copy: ScoreSectionCopy;
  readonly words: ReturnType<typeof axisCopy>;
}) {
  const gauge = gaugeOf(body, axis);
  const score = gauge.score(values);
  const inputIds = gauge.inputs.map((_, index) => `${id}-input-${index}`);
  return (
    <div id={id} className={styles.try}>
      {gauge.inputs.map((input, index) => {
        const value = values[index] ?? input.start;
        const sentence = words.inputs[index]?.(value) ?? '';
        return (
          <label key={index} className={styles.tryInput} htmlFor={inputIds[index]}>
            <span>{sentence}</span>
            <input
              id={inputIds[index]}
              type="range"
              min={input.min}
              max={input.max}
              step={input.step}
              value={value}
              aria-valuetext={sentence}
              onChange={(event) =>
                onChange(values.map((old, at) => (at === index ? Number(event.target.value) : old)))
              }
            />
          </label>
        );
      })}
      <p className={styles.tryResult}>
        <span>{copy.tryResult}</span>
        <output htmlFor={inputIds.join(' ')} aria-live="polite">
          <Score score={score} none={copy.unmeasured} className={styles.tryScore} />
        </output>
      </p>
    </div>
  );
}

interface AxisRowProps {
  readonly view: BodyView;
  readonly axis: AxisView<string>;
  readonly idBase: string;
  readonly open: boolean;
  readonly trying: boolean;
  readonly values: readonly number[];
  readonly onToggle: () => void;
  readonly onTry: () => void;
  readonly onValues: (values: readonly number[]) => void;
  readonly direction: Direction;
  readonly copy: ScoreSectionCopy;
}

/** One axis: its chip, name and question as the row's button; its panel under it. */
function AxisRow({
  view,
  axis,
  idBase,
  open,
  trying,
  values,
  onToggle,
  onTry,
  onValues,
  direction,
  copy,
}: AxisRowProps) {
  const words = axisCopy(view, axis.key, copy);
  const ids = {
    button: `${idBase}-${view.kind}-${axis.key}`,
    panel: `${idBase}-${view.kind}-${axis.key}-panel`,
    try: `${idBase}-${view.kind}-${axis.key}-try`,
  };
  const status = axis.score === null ? words.unmeasured : words.measured;
  return (
    <div className={styles.axis}>
      <h3 className={styles.axisHead}>
        <button
          type="button"
          id={ids.button}
          className={styles.axisButton}
          aria-expanded={open}
          aria-controls={ids.panel}
          onClick={onToggle}
        >
          <Score score={axis.score} none={copy.unmeasured} className={styles.chip} />
          <span className={styles.axisWords}>
            <span className={styles.axisName}>{words.name}</span>
            <span className={styles.axisQuestion}>{words.question}</span>
          </span>
          <span className={styles.sign} aria-hidden="true">
            {open ? '−' : '+'}
          </span>
        </button>
      </h3>
      <div
        id={ids.panel}
        role="region"
        aria-labelledby={ids.button}
        className={styles.panel}
        data-axis={axis.key}
        style={familyVars(familyOfAxis(axis.key)) as CSSProperties}
        hidden={!open}
      >
        <p className={styles.intro}>{axis.picture && words.legend ? words.legend : words.intro}</p>
        {axis.picture ? <Picture picture={axis.picture} direction={direction} copy={copy} /> : null}
        <div className={styles.numbers}>
          {axis.figures.map((figure) => (
            <div key={figure.key} className={styles.number}>
              <span className={styles.figure}>{figure.text ?? copy.noFigure}</span>
              <span className={styles.figureLabel}>{copy.figures[figure.key]}</span>
            </div>
          ))}
          <button
            type="button"
            className={styles.tryToggle}
            aria-expanded={trying}
            aria-controls={ids.try}
            onClick={onTry}
          >
            {trying ? copy.tryClose : copy.tryOpen}
          </button>
        </div>
        {trying ? (
          <TryIt
            id={ids.try}
            body={view.kind}
            axis={axis.key}
            values={values}
            onChange={onValues}
            copy={copy}
            words={words}
          />
        ) : null}
        {status ? <p className={styles.status}>{status}</p> : null}
        {words.scale ? (
          <p className={styles.scale}>
            <Line line={[copy.scaleLead, ...words.scale]} />
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** The board's onward arrow: a shaft and its head, pointing the reading way (mirrored by CSS in LTR). */
function ForwardArrow() {
  return (
    <svg className={styles.arrowIcon} viewBox="0 0 24 24" focusable="false">
      <path d="M20 12H4.5" />
      <path d="M11 5l-7 7 7 7" />
    </svg>
  );
}

const firstAxis = (body: ScoreBodyKey): string => AXES[body][0];

const startOf = (body: ScoreBodyKey, axis: string): readonly number[] =>
  gaugeOf(body, axis).inputs.map((input) => input.start);

/**
 * The score section's working part (docs/HOME_CANVAS_BUILD.md §4.4): the switch between the
 * bodies read, the overall score, the axes as rows that open, how the body earns its score,
 * the call and the profiles. The reads are the server's; this island only chooses what shows.
 * Its first render is the server's: the first body read, its first axis open.
 */
export function ScoreDesk({
  locale,
  bodies,
  children,
}: {
  readonly locale: Locale;
  /** The bodies whose read succeeded; a failed read's body does not print. */
  readonly bodies: readonly BodyView[];
  /** The section's headline. */
  readonly children: ReactNode;
}) {
  const copy = SCORE_SECTION_COPY[locale];
  const idBase = useId();
  const [active, setActive] = useState<ScoreBodyKey>(bodies[0]?.kind ?? 'gov');
  const [open, setOpen] = useState<string | null>(firstAxis(active));
  const [trying, setTrying] = useState<string | null>(null);
  const [values, setValues] = useState<Readonly<Record<string, readonly number[]>>>({});
  const view = bodies.find((body) => body.kind === active);
  const words = view ? bodyCopy(view, copy) : copy.bodies[active];
  const links = BODY_LINKS[active];
  const direction = localeDirections[locale];

  const choose = (body: ScoreBodyKey) => {
    setActive(body);
    setOpen(firstAxis(body));
    setTrying(null);
  };

  return (
    <div className={styles.frame}>
      <div className={styles.layout}>
        <div className={styles.head}>{children}</div>

        {bodies.length > 1 ? (
          <div className={styles.bodies} role="group" aria-label={copy.bodiesLabel}>
            {bodies.map((body) => (
              <button
                key={body.kind}
                type="button"
                className={styles.body}
                aria-pressed={body.kind === active}
                onClick={() => choose(body.kind)}
              >
                {bodyCopy(body, copy).label}
              </button>
            ))}
          </div>
        ) : null}

        {view ? <Overall view={view} copy={copy} /> : null}

        {view ? (
          <div className={styles.axes}>
            {view.axes.map((axis) => {
              const key = `${view.kind}.${axis.key}`;
              return (
                <AxisRow
                  key={key}
                  view={view}
                  axis={axis}
                  idBase={idBase}
                  open={open === axis.key}
                  trying={trying === axis.key}
                  values={values[key] ?? startOf(view.kind, axis.key)}
                  onToggle={() => {
                    setOpen(open === axis.key ? null : axis.key);
                    setTrying(null);
                  }}
                  onTry={() => setTrying(trying === axis.key ? null : axis.key)}
                  onValues={(next) => setValues({ ...values, [key]: next })}
                  direction={direction}
                  copy={copy}
                />
              );
            })}
          </div>
        ) : null}

        <div className={styles.how}>
          <h3 className={styles.howTitle}>{words.howTitle}</h3>
          <ol className={styles.steps} role="list">
            {words.how.map((step, index) => (
              <li key={index} className={styles.step}>
                <span className={styles.stepNumber} aria-hidden="true">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <Link className={styles.cta} href={navHref(locale, links.decide)}>
          {copy.cta}
        </Link>

        <Link className={styles.profiles} href={navHref(locale, links.profiles)}>
          <span className={styles.profilesWords}>
            <span className={styles.profilesTitle}>{words.profilesTitle}</span>
            <span className={styles.profilesText}>{words.profilesText}</span>
          </span>
          <span className={styles.arrow} aria-hidden="true">
            <ForwardArrow />
          </span>
        </Link>
      </div>
    </div>
  );
}
