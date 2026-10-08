import 'server-only';
import { KNESSET_SCOPE } from '@sync/shared';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { DESK_TABS_COPY } from '@sync/civic/press/DeskTabs.copy';
import { KNESSET_DESK_COPY } from '@sync/civic/press/KnessetDesk.copy';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import { PlanList } from '@/components/press/bento/PlanList';
import { RisoField } from '@/components/press/bento/RisoField';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { Figure, Headline, Hotspot } from '@/components/press/bento/parts';
import { Actions, BigFigure, Cta, Kicker, Lede, titleClass } from '@/components/press/bento/type';
import { plateOf } from '@/components/press/government/plates';
import { KnessetDesk } from '@/components/press/sections/KnessetDesk';
import { DESK_TABS, type DeskTab } from '@/components/press/sections/deskTabsModel';
import { localPanelFor, localPanelLeadsWithRecord } from '@/components/press/sections/localPanel';
import { municipalityHref } from '@/components/uikit/municipality-link';
import { RECORD_DESK } from '@/lib/living-consensus/params';
import { navHref, type Locale } from '@/lib/i18n';
import { activeVotes } from '@/server/read/active-votes';
import { closedRecordPage, closedTowns, latestClosures } from '@/server/read/latest-closures';
import {
  closedOfTowns,
  HOTSPOT_CORNERS,
  newestTowns,
  openByScope,
  recordRows,
  RECORD_SCOPE_OF,
  scopeHeadline,
  type ScopeTally,
} from './desk-sheet';
import { DeskSheet } from './DeskSheet';

/** Each edition's node of one tile. */
const perScope = <T,>(of: (tab: DeskTab) => T): Record<DeskTab, T> =>
  Object.fromEntries(DESK_TABS.map((tab) => [tab, of(tab)])) as Record<DeskTab, T>;

/**
 * The consensus desk (docs/HOME_SHEETS.md §3.1), a `ribbon`: the councils'
 * edition and the government's as two scopes of one sheet. Each edition's
 * tally is read here (the open ledger, the latest closures, the closed
 * count) and every tile's node is rendered here; the client sheet only
 * chooses which edition shows. With topics open the wide tile is the
 * desk's stream; with none, the latest closures under their true states.
 */
export async function ConsensusSheet({
  locale,
  path,
}: {
  readonly locale: Locale;
  /** The page the local desk's links return to. */
  readonly path?: string;
}) {
  const t = DESK_TABS_COPY[locale];
  const r = RECORD_COPY[locale];
  const b = BENTO_COPY[locale];
  const k = KNESSET_DESK_COPY[locale];

  const [ledger, latestLocal, latestNational, townsClosed, nationalClosed] = await Promise.all([
    activeVotes(),
    latestClosures(RECORD_SCOPE_OF.local, RECORD_DESK.closures),
    latestClosures(RECORD_SCOPE_OF.national, RECORD_DESK.closures),
    closedTowns(),
    closedRecordPage(KNESSET_SCOPE, 0, 1),
  ]);
  const open = ledger.map(openByScope).unwrapOr(null);
  /* Each edition's closed count from its own read; a failed read withholds it. */
  const closed = {
    local: townsClosed.map(closedOfTowns).unwrapOr(null),
    national: nationalClosed.map((page) => page.total).unwrapOr(null),
  };
  const latest = { local: latestLocal.unwrapOr(null), national: latestNational.unwrapOr(null) };
  const tally = perScope<ScopeTally>((tab) => ({
    open: open?.[tab] ?? null,
    latest: latest[tab],
    closed: closed[tab],
  }));
  /* The newest open topics' towns while any are open, else the latest closures'. */
  const newestOpen = ledger
    .map((votes) =>
      [...votes]
        .sort((x, y) => y.created_at.localeCompare(x.created_at))
        .map((v) => v.municipality_id)
    )
    .unwrapOr([]);

  const plate = { local: plateOf(locale, 'square'), national: plateOf(locale, 'knesset') };
  const kicker = { local: t.localKicker, national: k.kicker };
  const standfirst = { local: t.localStandfirst, national: k.standfirst };
  const archive = {
    local: { href: navHref(locale, r.archive.href), label: r.archive.label },
    national: { href: navHref(locale, t.nationalRecord.href), label: t.nationalRecord.label },
  };
  const stream = {
    local: localPanelFor(locale, path),
    national: <KnessetDesk locale={locale} embedded />,
  };

  const head = perScope((tab) => {
    const headline = scopeHeadline(tally[tab], t, r, locale);
    return (
      <>
        <Kicker>{kicker[tab]}</Kicker>
        {headline === null ? (
          <Lede>{b.unreadable}</Lede>
        ) : (
          <Headline as="h2" text={headline} mosaic={false} className={titleClass} />
        )}
        <Lede>{tally[tab].open === 0 ? r.deskNote : standfirst[tab]}</Lede>
      </>
    );
  });

  /* The stream, unless the edition leads with the record: nothing open, on
     the shipping desk (a gated local variant prints its own empty state; an
     unread ledger leaves the desk to say so). */
  const leadsWithRecord = (tab: DeskTab) =>
    tally[tab].open === 0 && (tab === 'national' || localPanelLeadsWithRecord());

  const wide = perScope((tab) => {
    if (!leadsWithRecord(tab)) return stream[tab];
    const entries = tally[tab].latest;
    if (entries === null) return <Lede>{b.unreadable}</Lede>;
    if (entries.length === 0) return <Lede>{r.deskEmpty}</Lede>;
    return (
      <>
        <Kicker>{r.deskKicker}</Kicker>
        <PlanList rows={recordRows(entries, r, locale)} />
      </>
    );
  });

  const note = perScope((tab) => (
    <>
      <BigFigure>
        <Figure value={tally[tab].closed} locale={locale} withheld={b.withheld} />
      </BigFigure>
      <Lede>{t.closedLabel}</Lede>
      <Actions>
        <Cta href={archive[tab].href} tone="secondary" onward>
          {archive[tab].label}
        </Cta>
      </Actions>
    </>
  ));

  const media = perScope((tab) => {
    const towns = newestTowns(
      (tally[tab].open ?? 0) > 0 ? newestOpen : (tally[tab].latest ?? []).map((e) => e.town),
      HOTSPOT_CORNERS.length
    );
    return (
      <>
        <RisoField src={fieldSrcOf(plate[tab].src, plate[tab].alt)} alt={plate[tab].alt} />
        {towns.map((town, index) => (
          <Hotspot key={town} at={HOTSPOT_CORNERS[index]} href={municipalityHref(town, locale)}>
            {town}
          </Hotspot>
        ))}
      </>
    );
  });

  const tabs = perScope((tab) => ({
    label: tab === 'local' ? t.localTab : t.nationalTab,
    open: tally[tab].open === null ? null : countOf(tally[tab].open ?? 0, locale).text,
  }));

  return (
    <DeskSheet
      locale={locale}
      label={t.sectionLabel}
      tablistLabel={t.tablistLabel}
      tabs={tabs}
      head={head}
      wide={wide}
      note={note}
      media={media}
    />
  );
}
