import 'server-only';
import type { Result } from 'neverthrow';
import { KNESSET_SCOPE } from '@sync/shared';
import { countOf, formatCivicTime } from '@sync/civic/living-consensus/civic-format';
import { LEDGER } from '@sync/civic/living-consensus/params';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { DESK_TABS_COPY } from '@sync/civic/press/DeskTabs.copy';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { NATIONAL_BOARD_COPY } from '@sync/civic/press/NationalBoard.copy';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import type { RailItem } from '@/components/press/bento/Rail';
import { RecordCard } from '@/components/press/bento/RecordCard';
import { RisoField } from '@/components/press/bento/RisoField';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { Figure, Headline, Readout } from '@/components/press/bento/parts';
import { Actions, Cta, Kicker, Lede, titleClass } from '@/components/press/bento/type';
import { GOV_COPY } from '@/components/press/government/copy';
import { plateOf, type PlateName } from '@/components/press/government/plates';
import { RECORD_DESK } from '@/lib/living-consensus/params';
import { navHref, type Locale } from '@/lib/i18n';
import { activeVotes } from '@/server/read/active-votes';
import { governmentStats } from '@/server/read/government';
import { closedRecordPage, closedTowns, latestClosures } from '@/server/read/latest-closures';
import { ledger } from '@/server/read/ledger';
import { municipalityCivicStatsRead } from '@/server/read/municipality-stats';
import { closedOfTowns, openByScope, RECORD_SCOPE_OF, scopeHeadline } from './desk-sheet';
import { LedgerFigure, LiveLedger } from './LiveLedger';
import { NationalBoardSheet, type BoardPocket } from './NationalBoardSheet';

/** A slab's plate, printed as a riso field under the whole slab. */
function Plate({ locale, name }: { readonly locale: Locale; readonly name: PlateName }) {
  const plate = plateOf(locale, name);
  return <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} />;
}

/** A rail's pocket from its read: its cards, or why there are none. */
const pocketOf = <T,>(
  rows: readonly T[] | null,
  card: (row: T) => RailItem,
  empty: string,
  unreadable: string
): BoardPocket =>
  rows === null
    ? { kind: 'note', note: unreadable }
    : rows.length === 0
      ? { kind: 'note', note: empty }
      : { kind: 'cards', items: rows.map(card) };

/**
 * The national status board (docs/HOME_SHEETS.md §3.6), a `board`: the
 * state-wide record over the municipal one. This half makes the reads,
 * each one the home already makes, and prints what is the page's own: each
 * scope's counts, the Knesset's latest closures, the house's matched and
 * agreed items and every town's score, stamped with the edition they were
 * printed in. The ledger's live reading is laid into the chrome's hold and
 * printed by the client half, which owns the order, the rails and the clock.
 */
export async function NationalBoard({ locale }: { readonly locale: Locale }) {
  const c = NATIONAL_BOARD_COPY[locale];
  const t = DESK_TABS_COPY[locale];
  const r = RECORD_COPY[locale];
  const b = BENTO_COPY[locale];
  const g = GOV_COPY[locale];
  const l = LEDGER_COPY[locale];

  const [reading, votes, knessetClosed, townsClosed, latest, house, authorities] =
    await Promise.all([
      ledger(),
      activeVotes(),
      closedRecordPage(KNESSET_SCOPE, 0, 1),
      closedTowns(),
      latestClosures(RECORD_SCOPE_OF.national, RECORD_DESK.closures),
      governmentStats(),
      municipalityCivicStatsRead(),
    ]);
  /* The edition: the hour this page was printed, which the figures not
     marked live belong to. */
  const printedAt = formatCivicTime(new Date().toISOString(), locale);
  const edition = printedAt === null ? null : <Lede>{c.edition(printedAt)}</Lede>;

  const open = votes.map(openByScope);
  const closed = {
    national: knessetClosed.map((page) => page.total),
    local: townsClosed.map(closedOfTowns),
  };
  const closures = latest.unwrapOr(null);
  const headline = scopeHeadline(
    {
      open: open.map((scope) => scope.national).unwrapOr(null),
      latest: closures,
      closed: closed.national.unwrapOr(null),
    },
    t,
    r,
    locale
  );
  /* Each town's score by its name, as the ledger names it; null where it is
     not measured, and no map at all when the read failed. */
  const scores = authorities
    .map((rows) => Object.fromEntries(rows.map((row) => [row.municipality, row.overallScore])))
    .unwrapOr(null);

  /* A printed figure from its read: its count; unmeasured where the read
     holds none (the house before its first roster sync); unread where the
     read failed, its tile then saying so once. */
  const printed = (read: Result<number | null, unknown>) =>
    read.match(
      (value) => <Figure value={value} locale={locale} withheld={b.withheld} />,
      () => <Figure value={null} locale={locale} withheld={b.unread} />
    );
  const footOf = (reads: readonly Result<unknown, unknown>[]) => (
    <>
      {reads.some((read) => read.isErr()) ? <Lede>{b.unreadable}</Lede> : null}
      {edition}
    </>
  );
  const liveFigure = (field: 'knessetItems' | 'heardAll' | 'townsWeek' | 'sourcesWatched') => (
    <LedgerFigure field={field} locale={locale} />
  );

  return (
    <LiveLedger initial={reading.unwrapOr(null)}>
      <NationalBoardSheet
        locale={locale}
        scores={scores}
        nhead={
          <>
            <Kicker>{c.national.kicker}</Kicker>
            {headline === null ? (
              <Lede>{b.unreadable}</Lede>
            ) : (
              <Headline as="h2" text={headline} mosaic={false} className={titleClass} />
            )}
            <Lede>{c.national.standfirst(countOf(LEDGER.pollSeconds, locale))}</Lede>
          </>
        }
        nplate={<Plate locale={locale} name="knesset" />}
        knesset={{
          kicker: closed.national.match(
            (count) => c.national.closures(countOf(count, locale)),
            () => c.national.closuresLabel
          ),
          pocket: pocketOf(
            closures,
            (entry) => ({ key: entry.id, node: <RecordCard entry={entry} locale={locale} /> }),
            r.deskEmpty,
            b.unreadable
          ),
        }}
        nfig={
          <>
            <Readout
              liveLabel={c.liveFigure}
              rows={[
                {
                  key: 'open',
                  label: c.national.open,
                  figure: printed(open.map((scope) => scope.national)),
                },
                { key: 'closed', label: c.national.closed, figure: printed(closed.national) },
                {
                  key: 'items',
                  label: c.national.items,
                  figure: liveFigure('knessetItems'),
                  live: true,
                },
                {
                  key: 'matched',
                  label: g.railMatched,
                  figure: printed(house.map((stats) => stats?.matchedItems ?? null)),
                },
                {
                  key: 'agreed',
                  label: g.verdictAgreed,
                  figure: printed(house.map((stats) => stats?.agreedItems ?? null)),
                },
              ]}
            />
            {footOf([votes, knessetClosed, house])}
          </>
        }
        knessetDesk={{
          href: navHref(locale, t.nationalRecord.href),
          label: t.nationalRecord.label,
        }}
        mplate={<Plate locale={locale} name="council" />}
        mfig={
          <>
            <Readout
              liveLabel={c.liveFigure}
              rows={[
                {
                  key: 'open',
                  label: c.municipal.open,
                  figure: printed(open.map((scope) => scope.local)),
                },
                { key: 'closed', label: c.municipal.closed, figure: printed(closed.local) },
                {
                  key: 'heard',
                  label: c.municipal.heardAll,
                  figure: liveFigure('heardAll'),
                  live: true,
                },
                {
                  key: 'towns',
                  label: l.readout.townsWeek,
                  figure: liveFigure('townsWeek'),
                  live: true,
                },
                {
                  key: 'sources',
                  label: l.readout.sourcesWatched,
                  figure: liveFigure('sourcesWatched'),
                  live: true,
                },
              ]}
            />
            {footOf([votes, townsClosed])}
            <Actions>
              <Cta href={navHref(locale, l.findTown.href)} tone="secondary" onward>
                {l.findTown.label}
              </Cta>
            </Actions>
          </>
        }
      />
    </LiveLedger>
  );
}
