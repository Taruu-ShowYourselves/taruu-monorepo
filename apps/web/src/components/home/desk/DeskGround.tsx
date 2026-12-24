'use client';

/**
 * The ground's figures (docs/HOME_VOTE_DESK.md §2), printed by the briefing's
 * chapters (docs/HOME_CANVAS_BUILD.md §4.2): the voters seated in the chamber
 * beside how the chamber voted (the results), the trend and the answers
 * coming in (right now), and the populations behind the answers (the map).
 * Before the visitor answers, the split is veiled: seats and rows print
 * participation only, arrivals print as "a new vote". Each part colours on
 * any ground: the vote tones are the palette's (Tones.module.css).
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
import { seatOwners } from '@sync/civic/living-consensus/chamber';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import type { DeskPlace } from '@sync/civic/living-consensus/demo-desk';
import { tallyOf, type Tally, type TallyOption } from '@sync/civic/living-consensus/tally';
import { BREAKDOWN_COPY, valueLabel } from '@sync/civic/press/Breakdown.copy';
import { DESK_BRIEFING_COPY } from '@sync/civic/press/DeskBriefing.copy';
import { VOTE_DESK_COPY } from '@sync/civic/press/VoteDesk.copy';
import type { Locale } from '@/lib/i18n';
import type { DeskBallot } from '@/lib/vote-desk';
import { Arrivals } from './Arrivals';
import type { GapParts, LiveParts } from './briefing/chapters';
import { Hemicycle, type SeatTone } from './Hemicycle';
import { inPrintOrder, printOrderOf, toneOf } from './tones';
import { Trend } from './Trend';
import palette from './Tones.module.css';
import styles from './VoteDesk.module.css';

/** The cuts a desk offers first: the ones a reader asks of a national question. */
const CUT_ORDER: readonly DimensionId[] = ['age', 'camp', 'religiosity', 'gender', 'community'];

/** The cuts' views: a dimension of the residents, or the map. */
type CutView = DimensionId | 'location';

/**
 * Towns a run of the list beside the map prints, the largest first. Where the
 * side holds two runs it prints two, so the list stands about the map's
 * height; where it holds one, the second run is not shown.
 */
const PLACES_PER_RUN = 6;
const PLACES_LISTED = PLACES_PER_RUN * 2;
/** The largest town's dot, as a share of the map's width. */
const DOT_SHARE = 0.09;
const NO_COUNTS: ReadonlyMap<string, number> = new Map();
/** Arrivals the feed prints at once, the newest first. */
const ARRIVALS_SHOWN = 4;
/** A coordinate as printed: the server's and the browser's arithmetic agree to four places. */
const at4 = (value: number): number => Math.round(value * 1e4) / 1e4;

interface ChambersProps {
  readonly locale: Locale;
  readonly rtl: boolean;
  readonly tally: Tally;
  readonly revealed: boolean;
  readonly parts: GapParts;
}

/**
 * The results' figure: the voters apportioned into the chamber beside how
 * the chamber voted, where the source carries its vote, and a legend table
 * of both. The seats open with the visitor's answer.
 */
export function GroundChambers({ locale, rtl, tally, revealed, parts }: ChambersProps) {
  const copy = VOTE_DESK_COPY[locale];
  const { chamber, publicSeats, houseSeats } = parts;
  const order = printOrderOf(tally.segments.length);
  const publicTones: readonly SeatTone[] = revealed
    ? seatOwners(publicSeats, order).map(toneOf)
    : [];
  const houseTones: readonly SeatTone[] | null = houseSeats
    ? [
        ...seatOwners(houseSeats, order).map(toneOf),
        ...Array.from(
          {
            length: Math.max(0, chamber.seats - houseSeats.reduce((sum, seats) => sum + seats, 0)),
          },
          () => 'absent' as const
        ),
      ]
    : null;
  const ordered = inPrintOrder(tally.segments);

  return (
    <div className={styles.chambers}>
      <figure className={styles.chamberFigure}>
        <Hemicycle
          seats={chamber.seats}
          tones={publicTones}
          rtl={rtl}
          label={copy.publicChamber[chamber.kind]}
        />
        <figcaption className={styles.chamberCaption}>
          <span className={styles.chamberTitle}>{copy.publicChamber[chamber.kind]}</span>
        </figcaption>
      </figure>

      {houseTones ? (
        <figure className={styles.chamberFigureSmall}>
          <Hemicycle
            seats={chamber.seats}
            tones={revealed ? houseTones : []}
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
            {houseSeats ? <th scope="col">{copy.legendChamber}</th> : null}
          </tr>
        </thead>
        <tbody>
          {ordered.map((segment) => (
            <tr key={segment.id} className={palette.tone} data-tone={toneOf(segment.position)}>
              <th scope="row">
                <span className={styles.legendSwatch} aria-hidden="true" />
                {segment.label}
              </th>
              <td className={styles.legendFigure}>
                {revealed ? (publicSeats[segment.position] ?? 0) : '—'}
              </td>
              {houseSeats ? (
                <td className={styles.legendActual}>
                  {revealed ? (houseSeats[segment.position] ?? 0) : '—'}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface PulseProps {
  readonly locale: Locale;
  readonly rtl: boolean;
  readonly revealed: boolean;
  readonly parts: LiveParts;
  readonly trendHours: number;
  /** The ballots the arrivals land in, for their titles and labels. */
  readonly ballots: readonly DeskBallot[];
  readonly answers: Readonly<Record<string, string>>;
}

/** Right now's figures: the support over the last hours, and the answers coming in. */
export function GroundPulse({
  locale,
  rtl,
  revealed,
  parts,
  trendHours,
  ballots,
  answers,
}: PulseProps) {
  const copy = VOTE_DESK_COPY[locale];
  const { trend, arrivals } = parts;
  return (
    <div className={styles.pulsePanel}>
      {trend ? (
        <section className={styles.pulsePart} aria-labelledby="desk-trend">
          <h4 id="desk-trend" className={styles.panelTitle}>
            {copy.trendTitle(countOf(trendHours, locale))}
          </h4>
          <Trend
            points={trend}
            rtl={rtl}
            revealed={revealed}
            aria={copy.trendAria}
            className={styles.trendChart}
          />
        </section>
      ) : null}
      {arrivals.length > 0 ? (
        <section className={styles.pulsePart} aria-labelledby="desk-arrivals">
          <h4 id="desk-arrivals" className={styles.panelTitle}>
            <span className={styles.pulseDot} aria-hidden="true" />
            {DESK_BRIEFING_COPY[locale].live.arrivalsTitle}
          </h4>
          <Arrivals
            locale={locale}
            arrivals={arrivals.slice(0, ARRIVALS_SHOWN)}
            ballots={ballots}
            revealed={(voteId) => answers[voteId] !== undefined}
          />
        </section>
      ) : null}
    </div>
  );
}

interface CutsProps {
  readonly locale: Locale;
  readonly revealed: boolean;
  /** The answers by town, where the ballot has places. */
  readonly places: readonly DeskPlace[];
  readonly cuts: readonly BreakdownTable[];
  readonly options: readonly TallyOption[];
}

/** Who votes what: the answers by town on the map, or by a population, behind tabs. */
export function GroundCuts({ locale, revealed, places, cuts, options }: CutsProps) {
  const copy = VOTE_DESK_COPY[locale];
  const breakdownCopy = BREAKDOWN_COPY[locale];
  const offered: readonly CutView[] = [
    ...(places.length > 0 ? (['location'] as const) : []),
    ...CUT_ORDER.filter((id) => cuts.some((table) => table.dimension === id)),
  ];
  const [chosen, setChosen] = useState<CutView | null>(null);
  const view: CutView | null = chosen && offered.includes(chosen) ? chosen : (offered[0] ?? null);
  const shown =
    view && view !== 'location' ? (cuts.find((table) => table.dimension === view) ?? null) : null;

  return (
    <section className={styles.cuts} aria-labelledby="desk-cuts">
      <div className={styles.panelHead}>
        <h4 id="desk-cuts" className={styles.panelTitle}>
          {copy.cutsTitle}
        </h4>
        {offered.length > 1 ? (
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
        <Places places={places} options={options} revealed={revealed} locale={locale} />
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
              className={`${styles.placeDot} ${palette.tone}`}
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
          {rows.slice(0, PLACES_LISTED).map((row, index) => {
            const share = all > 0 ? row.tally.total / all : 0;
            const first = row.tally.segments.find((segment) => segment.position === 0);
            return (
              <li
                key={row.town}
                className={styles.cutRow}
                data-run={index < PLACES_PER_RUN ? 'first' : 'second'}
              >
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
          className={`${styles.splitPart} ${palette.tone}`}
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
