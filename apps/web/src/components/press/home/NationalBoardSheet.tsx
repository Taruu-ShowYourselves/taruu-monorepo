'use client';

import { useState, type ReactNode } from 'react';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { LEDGER } from '@sync/civic/living-consensus/params';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { MARK_STATES, type MarkState } from '@sync/civic/press/map-marks';
import { NATIONAL_BOARD_COPY } from '@sync/civic/press/NationalBoard.copy';
import {
  MUNICIPAL_ANCHOR,
  mostOf,
  townOrderOf,
  townsInOrder,
} from '@sync/civic/press/national-board';
import { HeardCard } from '@/components/press/bento/HeardCard';
import {
  Rail,
  RailKeys,
  useRail,
  type RailHandle,
  type RailItem,
} from '@/components/press/bento/Rail';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { TownTallyCard } from '@/components/press/bento/TownTallyCard';
import { Headline, stageTileClass, stageTracksClass } from '@/components/press/bento/parts';
import {
  Kicker,
  Lede,
  pillClass,
  pillCountClass,
  pillsClass,
  RoundAction,
  titleClass,
} from '@/components/press/bento/type';
import { chime } from '@/lib/feedback/chime';
import type { Locale } from '@/lib/i18n';
import { LedgerClock, useLedger } from './LiveLedger';

/** What a rail's pocket holds: its cards, or the line that says why there are none. */
export type BoardPocket =
  | { readonly kind: 'cards'; readonly items: readonly RailItem[] }
  | { readonly kind: 'note'; readonly note: string };

/** A slab: the kit's stage tile across the sheet's tracks, so a pocket takes a track. */
const SLAB = `${stageTileClass} ${stageTracksClass}`;

/** A pocket's rail, or its note. */
function PocketRail({
  rail,
  label,
  pocket,
}: {
  readonly rail: RailHandle;
  readonly label: string;
  readonly pocket: BoardPocket;
}) {
  return pocket.kind === 'note' ? (
    <Lede>{pocket.note}</Lede>
  ) : (
    <Rail rail={rail} size="mid" label={label} items={pocket.items} />
  );
}

interface NationalBoardSheetProps {
  readonly locale: Locale;
  /** Each town's score by its name, null where not measured; null when the scores were not read. */
  readonly scores: Readonly<Record<string, number | null>> | null;
  readonly nhead: ReactNode;
  readonly nplate: ReactNode;
  /** The Knesset's latest closures: the pocket's kicker and its cards. */
  readonly knesset: { readonly kicker: string; readonly pocket: BoardPocket };
  readonly nfig: ReactNode;
  /** The round action into the Knesset's desk. */
  readonly knessetDesk: { readonly href: string; readonly label: string };
  readonly mplate: ReactNode;
  readonly mfig: ReactNode;
}

/**
 * The national status board's client half (docs/HOME_SHEETS.md §3.6): the
 * page's print as the server laid it, and the ledger's live parts around
 * it; the reading's clock, the municipal head, the dispatch, the towns'
 * order and their rail. The order follows the reading (open first once a
 * town holds an open vote) until the reader picks one; it orders the one
 * rail, it does not switch panels, so its pills are pressed buttons.
 */
export function NationalBoardSheet({
  locale,
  scores,
  nhead,
  nplate,
  knesset,
  nfig,
  knessetDesk,
  mplate,
  mfig,
}: NationalBoardSheetProps) {
  const c = NATIONAL_BOARD_COPY[locale];
  const b = BENTO_COPY[locale];
  const l = LEDGER_COPY[locale];
  const ledger = useLedger();
  const knessetRail = useRail(locale);
  const dispatchRail = useRail(locale);
  const townRail = useRail(locale);
  const [picked, setPicked] = useState<MarkState | null>(null);

  const towns = ledger?.towns ?? null;
  const order = towns === null ? null : townOrderOf(towns);
  const state = picked ?? order?.opening ?? 'heard';
  const pick = (next: MarkState) => {
    if (next === state) return;
    chime('tick');
    setPicked(next);
  };

  const dispatch: BoardPocket =
    ledger === null
      ? { kind: 'note', note: b.unreadable }
      : ledger.dispatch.length === 0
        ? { kind: 'note', note: l.dispatchEmpty }
        : {
            kind: 'cards',
            items: ledger.dispatch.map((topic) => ({
              key: topic.id,
              node: <HeardCard topic={topic} locale={locale} />,
            })),
          };

  const most = towns === null ? null : mostOf(towns);
  const townCards: readonly RailItem[] =
    towns === null || most === null
      ? []
      : townsInOrder(towns, state).map((town) => ({
          key: town.town,
          node: (
            <TownTallyCard
              town={town}
              most={most}
              score={scores === null ? undefined : (scores[town.town] ?? null)}
              scoreLabel={c.towns.score}
              locale={locale}
            />
          ),
        }));

  return (
    <Sheet
      composition="board"
      id="national-board"
      label={c.sectionLabel}
      data-section={homeSectionAttr('national-board')}
    >
      <Tile area="nhead" kind="bare" mark={1}>
        {nhead}
      </Tile>

      <Tile area="nslab" kind="media" mark={2} className={SLAB}>
        <Notch corner="top-end" mark={3}>
          <LedgerClock locale={locale} />
        </Notch>
        {nplate}
        <Notch corner="bottom-start" fill mark={4}>
          <Kicker>{knesset.kicker}</Kicker>
          <PocketRail rail={knessetRail} label={c.national.closuresLabel} pocket={knesset.pocket} />
        </Notch>
      </Tile>

      <Tile area="nfig" kind="spot" mark={5}>
        {nfig}
        <Notch corner="bottom-end" mark={6}>
          <RoundAction href={knessetDesk.href} label={knessetDesk.label} />
        </Notch>
      </Tile>

      <Tile area="mhead" kind="bare" mark={7} id={MUNICIPAL_ANCHOR}>
        <Kicker>{c.municipal.kicker}</Kicker>
        {ledger === null ? (
          <Lede>{b.unreadable}</Lede>
        ) : (
          <Headline
            as="h2"
            text={c.municipal.headline(
              countOf(ledger.readout.townsWeek, locale),
              countOf(ledger.readout.heardWeek, locale)
            )}
            mosaic={false}
            className={titleClass}
          />
        )}
        <Lede>{c.municipal.standfirst(countOf(LEDGER.mapDays, locale))}</Lede>
      </Tile>

      <Tile area="mslab" kind="media" mark={8} className={SLAB}>
        {order === null ? null : (
          <Notch corner="top-start" mark={9}>
            <div role="group" aria-label={c.towns.orderLabel} className={pillsClass}>
              {MARK_STATES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={pillClass}
                  aria-pressed={option === state}
                  onClick={() => pick(option)}
                >
                  {l.states[option]}
                  <span className={pillCountClass}>
                    {countOf(order.counts[option], locale).text}
                  </span>
                </button>
              ))}
            </div>
          </Notch>
        )}
        {mplate}
        <Notch corner="bottom-end" fill mark={10}>
          <Kicker>{l.dispatchKicker}</Kicker>
          <PocketRail rail={dispatchRail} label={c.municipal.dispatchLabel} pocket={dispatch} />
        </Notch>
      </Tile>

      <Tile area="mfig" mark={11}>
        {mfig}
      </Tile>

      <Tile area="mrail" mark={12}>
        {townCards.length === 0 ? null : (
          <Notch corner="top-center" mark={13}>
            <RailKeys rail={townRail} previous={c.towns.previous} next={c.towns.next}>
              <Kicker as="span">
                {c.towns.count(countOf(townCards.length, locale), countOf(LEDGER.mapDays, locale))}
              </Kicker>
            </RailKeys>
          </Notch>
        )}
        {towns === null ? (
          <Lede>{b.unreadable}</Lede>
        ) : townCards.length === 0 ? (
          <Lede>{c.towns.empty}</Lede>
        ) : (
          <>
            {scores === null ? <Lede>{c.towns.scoresUnread}</Lede> : null}
            <Rail rail={townRail} size="drag" label={c.towns.railLabel} items={townCards} />
          </>
        )}
      </Tile>
    </Sheet>
  );
}
