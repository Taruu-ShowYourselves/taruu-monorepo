'use client';

/**
 * The ballot's background (docs/HOME_VOTE_DESK.md §2): the public seated in
 * the chamber beside how the chamber voted, the populations behind the
 * answers, the trend, the answers coming in, and the other open ballots.
 * Before the visitor answers, the split is veiled: seats and rows print
 * participation only.
 */
import { useState, type CSSProperties } from 'react';
import {
  DIMENSIONS,
  type BreakdownTable,
  type DimensionId,
} from '@sync/civic/living-consensus/breakdown';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import type { DeskArrival } from '@sync/civic/living-consensus/demo-desk';
import type { Tally } from '@sync/civic/living-consensus/tally';
import { BREAKDOWN_COPY, valueLabel } from '@sync/civic/press/Breakdown.copy';
import { VOTE_DESK_COPY } from '@sync/civic/press/VoteDesk.copy';
import type { Locale } from '@/lib/i18n';
import type { DeskBallot } from '@/lib/vote-desk';
import { Hemicycle, type SeatTone } from './Hemicycle';
import { inPrintOrder, toneOf } from './tones';
import styles from './VoteDesk.module.css';

interface DeskGroundProps {
  readonly locale: Locale;
  readonly rtl: boolean;
  readonly ballot: DeskBallot;
  readonly tally: Tally;
  readonly revealed: boolean;
  readonly publicSeats: readonly number[];
  readonly publicTones: readonly SeatTone[];
  readonly chamberTones: readonly SeatTone[] | null;
  readonly cuts: readonly BreakdownTable[] | null;
  readonly trend: readonly number[] | null;
  readonly trendHours: number;
  readonly arrivals: readonly DeskArrival[];
  readonly queue: readonly DeskBallot[];
  readonly current: string;
  readonly answers: Readonly<Record<string, string>>;
  readonly tallyFor: (ballot: DeskBallot) => Tally;
  readonly onPick: (id: string) => void;
}

/** The cuts a desk offers first: the ones a reader asks of a national question. */
const CUT_ORDER: readonly DimensionId[] = ['age', 'camp', 'religiosity', 'gender', 'community'];

export function DeskGround(props: DeskGroundProps) {
  const { locale, rtl, ballot, tally, revealed, cuts, trend, arrivals } = props;
  const copy = VOTE_DESK_COPY[locale];
  const breakdownCopy = BREAKDOWN_COPY[locale];
  const offered = CUT_ORDER.filter((id) => cuts?.some((table) => table.dimension === id));
  const [dimension, setDimension] = useState<DimensionId>('age');
  const shown = cuts?.find((table) => table.dimension === dimension) ?? cuts?.[0] ?? null;
  const ballotTitles = new Map(props.queue.map((item) => [item.id, item.title]));
  const labelOf = (voteId: string, optionId: string): string =>
    props.queue.find((item) => item.id === voteId)?.options.find((option) => option.id === optionId)
      ?.label ?? '';
  const ordered = inPrintOrder(tally.segments);

  return (
    <div className={styles.ground} data-revealed={revealed}>
      <div className={styles.groundGrid}>
        <section className={styles.chambers} aria-label={copy.publicChamber[ballot.chamber.kind]}>
          <figure className={styles.chamberFigure}>
            <Hemicycle
              seats={ballot.chamber.seats}
              tones={props.publicTones}
              rtl={rtl}
              label={copy.publicChamber[ballot.chamber.kind]}
            />
            <figcaption className={styles.chamberCaption}>
              <span className={styles.chamberTitle}>{copy.publicChamber[ballot.chamber.kind]}</span>
              <span className={styles.chamberCount}>
                {copy.voters(countOf(tally.total, locale))}
              </span>
            </figcaption>
            <ul className={styles.legend}>
              {ordered.map((segment) => (
                <li key={segment.id} data-tone={toneOf(segment.position)}>
                  <span className={styles.legendSwatch} aria-hidden="true" />
                  <span>{segment.label}</span>
                  <strong className={styles.legendFigure}>
                    {revealed
                      ? copy.seats(countOf(props.publicSeats[segment.position] ?? 0, locale))
                      : '—'}
                  </strong>
                </li>
              ))}
            </ul>
          </figure>

          {props.chamberTones && ballot.chamberVote ? (
            <figure className={styles.chamberFigureSmall}>
              <Hemicycle
                seats={ballot.chamber.seats}
                tones={revealed ? props.chamberTones : []}
                rtl={rtl}
                label={copy.actualChamber}
                size="small"
              />
              <figcaption className={styles.chamberCaption}>
                <span className={styles.chamberTitle}>{copy.actualChamber}</span>
                <span className={styles.chamberCount}>
                  {revealed
                    ? ordered
                        .map(
                          (segment) =>
                            `${ballot.chamberVote?.[segment.position] ?? 0} ${segment.label}`
                        )
                        .join('  ')
                    : '—'}
                </span>
              </figcaption>
            </figure>
          ) : null}
          {!revealed ? <p className={styles.veil}>{copy.veil}</p> : null}
        </section>

        {shown ? (
          <section className={styles.cuts} aria-labelledby="desk-cuts">
            <div className={styles.panelHead}>
              <h2 id="desk-cuts" className={styles.panelTitle}>
                {copy.cutsTitle}
              </h2>
              <div className={styles.cutTabs} role="group" aria-label={copy.cutsLabel}>
                {offered.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={shown.dimension === id}
                    className={styles.cutTab}
                    onClick={() => {
                      setDimension(id);
                    }}
                  >
                    {breakdownCopy.dimensions[id]}
                  </button>
                ))}
              </div>
            </div>
            <CutRows
              table={shown}
              locale={locale}
              revealed={revealed}
              withheld={copy.withheld}
              ofVoters={copy.ofVoters}
            />
          </section>
        ) : null}

        {trend ? (
          <section className={styles.trend} aria-labelledby="desk-trend">
            <h2 id="desk-trend" className={styles.panelTitle}>
              {copy.trendTitle(countOf(props.trendHours, locale))}
            </h2>
            <Trend points={trend} rtl={rtl} revealed={revealed} aria={copy.trendAria} />
          </section>
        ) : null}

        {arrivals.length > 0 ? (
          <section className={styles.arrivals} aria-labelledby="desk-arrivals">
            <h2 id="desk-arrivals" className={styles.panelTitle}>
              <span className={styles.pulseDot} aria-hidden="true" />
              {copy.arrivalsTitle}
            </h2>
            <ol className={styles.arrivalList}>
              {arrivals.map((arrival) => (
                <li key={arrival.tick} className={styles.arrival}>
                  {props.answers[arrival.voteId] === undefined ? (
                    <span className={styles.arrivalAnswer} data-tone="veiled">
                      {copy.arrivalVeiled}
                    </span>
                  ) : (
                    <span className={styles.arrivalAnswer} data-tone={toneOf(arrival.position)}>
                      {labelOf(arrival.voteId, arrival.optionId)}
                    </span>
                  )}
                  <span className={styles.arrivalWho}>
                    {arrival.town}, {copy.arrivalAge(valueLabel(breakdownCopy, 'age', arrival.age))}
                  </span>
                  <span className={styles.arrivalWhat}>
                    {ballotTitles.get(arrival.voteId) ?? ''}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <section className={styles.queue} aria-labelledby="desk-queue">
          <h2 id="desk-queue" className={styles.panelTitle}>
            {copy.queueTitle}
          </h2>
          <ul className={styles.queueList}>
            {props.queue.map((item) => {
              const itemTally = props.tallyFor(item);
              const answered = props.answers[item.id] !== undefined;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={styles.queueItem}
                    aria-current={item.id === props.current}
                    onClick={() => {
                      props.onPick(item.id);
                    }}
                  >
                    <span className={styles.queuePlace}>{item.place}</span>
                    <span className={styles.queueTitle}>{item.title}</span>
                    <span className={styles.queueMeta}>
                      {copy.voters(countOf(itemTally.total, locale))}
                    </span>
                    <SplitBar tally={itemTally} revealed={answered} thin />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

function SplitBar({
  tally,
  revealed,
  thin = false,
}: {
  readonly tally: Tally;
  readonly revealed: boolean;
  readonly thin?: boolean;
}) {
  return (
    <span className={thin ? styles.splitThin : styles.split} aria-hidden="true">
      {revealed
        ? inPrintOrder(tally.segments).map((segment) => (
            <span
              key={segment.id}
              className={styles.splitPart}
              data-tone={toneOf(segment.position)}
              style={{ inlineSize: `${segment.share * 100}%` }}
            />
          ))
        : null}
    </span>
  );
}

function CutRows({
  table,
  locale,
  revealed,
  withheld,
  ofVoters,
}: {
  readonly table: BreakdownTable;
  readonly locale: Locale;
  readonly revealed: boolean;
  readonly withheld: string;
  readonly ofVoters: (percent: number) => string;
}) {
  const copy = BREAKDOWN_COPY[locale];
  const totals = table.rows.map((row) => row.split?.total ?? 0);
  const all = totals.reduce((sum, total) => sum + total, 0);
  const known = DIMENSIONS.some((item) => item.id === table.dimension);

  return (
    <ul className={styles.cutRows}>
      {known
        ? table.rows.map((row, index) => {
            const share = all > 0 ? (totals[index] ?? 0) / all : 0;
            const first = row.split?.segments.find((segment) => segment.position === 0);
            return (
              <li key={row.value} className={styles.cutRow}>
                <span className={styles.cutLabel}>
                  {valueLabel(copy, table.dimension, row.value)}
                </span>
                {row.split ? (
                  <>
                    <span className={styles.cutBarTrack}>
                      {revealed ? (
                        <SplitBar tally={row.split} revealed />
                      ) : (
                        <span
                          className={styles.cutVolume}
                          style={{ '--volume': share } as CSSProperties}
                        />
                      )}
                    </span>
                    <span className={styles.cutFigure}>
                      {revealed ? `${first?.percent ?? 0}%` : ofVoters(Math.round(share * 100))}
                    </span>
                  </>
                ) : (
                  <span className={styles.cutWithheld}>{withheld}</span>
                )}
              </li>
            );
          })
        : null}
    </ul>
  );
}

function Trend({
  points,
  rtl,
  revealed,
  aria,
}: {
  readonly points: readonly number[];
  readonly rtl: boolean;
  readonly revealed: boolean;
  readonly aria: (first: number, last: number) => string;
}) {
  const width = 100;
  const height = 36;
  const xOf = (index: number) => {
    const x = Math.round((index / Math.max(1, points.length - 1)) * width * 100) / 100;
    return rtl ? width - x : x;
  };
  /* Two places is a hundredth of the chart: the server's and the browser's trig agree there. */
  const yOf = (share: number) => Math.round((height - share * height) * 100) / 100;
  const line = points.map((share, index) => `${xOf(index)},${yOf(share)}`).join(' ');
  const last = points[points.length - 1] ?? 0;
  const first = points[0] ?? 0;

  return (
    <svg
      className={styles.trendChart}
      viewBox={`0 -2 ${width} ${height + 4}`}
      role="img"
      aria-label={revealed ? aria(Math.round(first * 100), Math.round(last * 100)) : undefined}
      aria-hidden={revealed ? undefined : true}
    >
      <line className={styles.trendMid} x1="0" x2={width} y1={height / 2} y2={height / 2} />
      <polyline className={styles.trendLine} points={line} />
      {revealed ? (
        <circle className={styles.trendNow} cx={xOf(points.length - 1)} cy={yOf(last)} r="1.6" />
      ) : null}
    </svg>
  );
}
