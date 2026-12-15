'use client';

/**
 * The ballot's background (docs/HOME_VOTE_DESK.md §2): one compact row under
 * the spotlight - the public seated in the chamber beside how the chamber
 * voted, the populations behind the answers, and the trend over the answers
 * coming in. Before the visitor answers, the split is veiled: seats and rows
 * print participation only, arrivals print as "a new vote".
 */
import { useState, type CSSProperties } from 'react';
import {
  DESK_FRAME,
  DESK_VIEWBOX,
  ISRAEL_MAP_PATH,
  pointForMunicipality,
} from '@sync/civic/press/israel-map';
import {
  DIMENSIONS,
  type BreakdownTable,
  type DimensionId,
} from '@sync/civic/living-consensus/breakdown';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import type { DeskArrival, DeskPlace } from '@sync/civic/living-consensus/demo-desk';
import { tallyOf, type Tally, type TallyOption } from '@sync/civic/living-consensus/tally';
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
  /** The answers by town, where the ballot has places (`deskPlacesOf`). */
  readonly places: readonly DeskPlace[];
  readonly options: readonly TallyOption[];
  readonly arrivals: readonly DeskArrival[];
  /** The ballots the arrivals may land in, for their titles and labels. */
  readonly ballots: readonly DeskBallot[];
  readonly answers: Readonly<Record<string, string>>;
}

/** The cuts a desk offers first: the ones a reader asks of a national question. */
const CUT_ORDER: readonly DimensionId[] = ['age', 'camp', 'religiosity', 'gender', 'community'];

/** The cuts' views: a dimension of the residents, or the map. */
type CutView = DimensionId | 'location';

/** Towns the list beside the map prints, the largest first. */
const PLACES_LISTED = 6;
/** The largest town's dot, as a share of the map's width. */
const DOT_SHARE = 0.09;
const NO_COUNTS: ReadonlyMap<string, number> = new Map();
/** A coordinate as printed: the server's and the browser's arithmetic agree to four places. */
const at4 = (value: number): number => Math.round(value * 1e4) / 1e4;

export function DeskGround(props: DeskGroundProps) {
  const { locale, rtl, ballot, tally, revealed, cuts, trend, arrivals } = props;
  const copy = VOTE_DESK_COPY[locale];
  const breakdownCopy = BREAKDOWN_COPY[locale];
  const hasPlaces = props.places.length > 0;
  const offered: readonly CutView[] = [
    ...(hasPlaces ? (['location'] as const) : []),
    ...CUT_ORDER.filter((id) => cuts?.some((table) => table.dimension === id)),
  ];
  const [chosen, setChosen] = useState<CutView | null>(null);
  const view: CutView | null = chosen && offered.includes(chosen) ? chosen : (offered[0] ?? null);
  const shown =
    view && view !== 'location' ? (cuts?.find((table) => table.dimension === view) ?? null) : null;
  const ordered = inPrintOrder(tally.segments);
  const find = (voteId: string) => props.ballots.find((item) => item.id === voteId);

  return (
    <div className={styles.ground} data-revealed={revealed}>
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
            <span className={styles.chamberCount}>{copy.voters(countOf(tally.total, locale))}</span>
          </figcaption>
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
            </figcaption>
          </figure>
        ) : null}

        <table className={styles.legend}>
          <thead>
            <tr>
              <td />
              <th scope="col">{copy.legendPublic}</th>
              {ballot.chamberVote ? <th scope="col">{copy.legendChamber}</th> : null}
            </tr>
          </thead>
          <tbody>
            {ordered.map((segment) => (
              <tr key={segment.id} data-tone={toneOf(segment.position)}>
                <th scope="row">
                  <span className={styles.legendSwatch} aria-hidden="true" />
                  {segment.label}
                </th>
                <td className={styles.legendFigure}>
                  {revealed ? (props.publicSeats[segment.position] ?? 0) : '—'}
                </td>
                {ballot.chamberVote ? (
                  <td className={styles.legendActual}>
                    {revealed ? (ballot.chamberVote[segment.position] ?? 0) : '—'}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className={styles.cuts} aria-labelledby="desk-cuts">
        <div className={styles.panelHead}>
          <h2 id="desk-cuts" className={styles.panelTitle}>
            {copy.cutsTitle}
          </h2>
          {offered.length > 0 ? (
            <div className={styles.cutTabs} role="group" aria-label={copy.cutsLabel}>
              {offered.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={view === id}
                  className={styles.cutTab}
                  onClick={() => {
                    setChosen(id);
                  }}
                >
                  {id === 'location' ? copy.locationTab : breakdownCopy.dimensions[id]}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {view === 'location' ? (
          <Places
            places={props.places}
            options={props.options}
            revealed={revealed}
            locale={locale}
          />
        ) : shown ? (
          <CutRows
            table={shown}
            locale={locale}
            revealed={revealed}
            withheld={copy.withheld}
            ofVoters={copy.ofVoters}
          />
        ) : (
          <p className={styles.veil}>{copy.withheld}</p>
        )}
      </section>

      {trend || arrivals.length > 0 ? (
        <section
          className={styles.pulsePanel}
          aria-labelledby={trend ? 'desk-trend' : 'desk-arrivals'}
        >
          {trend ? (
            <>
              <h2 id="desk-trend" className={styles.panelTitle}>
                {copy.trendTitle(countOf(props.trendHours, locale))}
              </h2>
              <Trend points={trend} rtl={rtl} revealed={revealed} aria={copy.trendAria} />
            </>
          ) : null}
          {arrivals.length > 0 ? (
            <>
              <h2 id="desk-arrivals" className={styles.panelTitle}>
                <span className={styles.pulseDot} aria-hidden="true" />
                {copy.arrivalsTitle}
              </h2>
              <ol className={styles.arrivalList}>
                {arrivals.map((arrival) => {
                  const into = find(arrival.voteId);
                  const veiled = props.answers[arrival.voteId] === undefined;
                  return (
                    <li key={arrival.tick} className={styles.arrival}>
                      <span
                        className={styles.arrivalAnswer}
                        data-tone={veiled ? 'veiled' : toneOf(arrival.position)}
                      >
                        {veiled
                          ? copy.arrivalVeiled
                          : into?.options.find((option) => option.id === arrival.optionId)?.label}
                      </span>
                      <span className={styles.arrivalWho}>
                        {arrival.town},{' '}
                        {copy.arrivalAge(valueLabel(breakdownCopy, 'age', arrival.age))}
                      </span>
                      <span className={styles.arrivalWhat}>{into?.title ?? ''}</span>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : null}
          {!revealed ? <p className={styles.veil}>{copy.veil}</p> : null}
        </section>
      ) : null}
    </div>
  );
}

/**
 * The answers on the map (docs/HOME_VOTE_DESK.md §2): a dot per town, its
 * area the town's voters, its colour the town's majority once the visitor
 * has answered; beside it the largest towns as rows. The map is geography,
 * so it is never mirrored for the page's direction.
 */
function Places({
  places,
  options,
  revealed,
  locale,
}: {
  readonly places: readonly DeskPlace[];
  readonly options: readonly TallyOption[];
  readonly revealed: boolean;
  readonly locale: Locale;
}) {
  const copy = VOTE_DESK_COPY[locale];
  const rows = places
    .map((place) => ({
      town: place.town,
      point: pointForMunicipality(place.town),
      tally: tallyOf(
        options.map((option, index) => ({ ...option, votes: place.counts[index] ?? 0 })),
        NO_COUNTS
      ),
    }))
    .sort((a, b) => b.tally.total - a.tally.total);
  const largest = Math.max(1, ...rows.map((row) => row.tally.total));
  const all = rows.reduce((sum, row) => sum + row.tally.total, 0);
  const dot = DESK_FRAME.width * DOT_SHARE;

  return (
    <div className={styles.places}>
      <svg
        className={styles.placesMap}
        viewBox={DESK_VIEWBOX}
        role="img"
        aria-label={copy.placesAria(countOf(rows.length, locale))}
      >
        <path className={styles.placesLand} d={ISRAEL_MAP_PATH} />
        {rows.map((row) => {
          if (!row.point) return null;
          const first = row.tally.segments.find((segment) => segment.position === 0)?.votes ?? 0;
          const second = row.tally.segments.find((segment) => segment.position === 1)?.votes ?? 0;
          const margin = row.tally.total > 0 ? Math.abs(first - second) / row.tally.total : 0;
          return (
            <circle
              key={row.town}
              className={styles.placeDot}
              data-tone={revealed ? (first >= second ? 'for' : 'against') : 'veiled'}
              style={{ '--margin': at4(margin) } as CSSProperties}
              cx={at4(row.point.x)}
              cy={at4(row.point.y)}
              r={at4(dot * Math.sqrt(row.tally.total / largest))}
            />
          );
        })}
      </svg>
      <div className={styles.placesSide}>
        <ul className={styles.cutRows}>
          {rows.slice(0, PLACES_LISTED).map((row) => {
            const share = all > 0 ? row.tally.total / all : 0;
            const first = row.tally.segments.find((segment) => segment.position === 0);
            return (
              <li key={row.town} className={styles.cutRow}>
                <span className={styles.cutLabel}>{row.town}</span>
                <span className={styles.cutBarTrack}>
                  {revealed ? (
                    <SplitBar tally={row.tally} />
                  ) : (
                    <span
                      className={styles.cutVolume}
                      style={{ '--volume': row.tally.total / largest } as CSSProperties}
                    />
                  )}
                </span>
                <span className={styles.cutFigure}>
                  {revealed ? `${first?.percent ?? 0}%` : copy.ofVoters(Math.round(share * 100))}
                </span>
              </li>
            );
          })}
        </ul>
        <p className={styles.veil}>{copy.placesNote}</p>
      </div>
    </div>
  );
}

function SplitBar({ tally }: { readonly tally: Tally }) {
  return (
    <span className={styles.split} aria-hidden="true">
      {inPrintOrder(tally.segments).map((segment) => (
        <span
          key={segment.id}
          className={styles.splitPart}
          data-tone={toneOf(segment.position)}
          style={{ inlineSize: `${segment.share * 100}%` }}
        />
      ))}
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
  const largest = Math.max(1, ...totals);
  const known = DIMENSIONS.some((item) => item.id === table.dimension);

  return (
    <ul className={styles.cutRows}>
      {known
        ? table.rows.map((row, index) => {
            const total = totals[index] ?? 0;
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
                        <SplitBar tally={row.split} />
                      ) : (
                        <span
                          className={styles.cutVolume}
                          style={{ '--volume': total / largest } as CSSProperties}
                        />
                      )}
                    </span>
                    <span className={styles.cutFigure}>
                      {revealed
                        ? `${first?.percent ?? 0}%`
                        : ofVoters(all > 0 ? Math.round((total / all) * 100) : 0)}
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
  const height = 24;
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
      preserveAspectRatio="none"
      role="img"
      aria-label={revealed ? aria(Math.round(first * 100), Math.round(last * 100)) : undefined}
      aria-hidden={revealed ? undefined : true}
    >
      <line className={styles.trendMid} x1="0" x2={width} y1={height / 2} y2={height / 2} />
      <polyline className={styles.trendLine} points={line} />
    </svg>
  );
}
