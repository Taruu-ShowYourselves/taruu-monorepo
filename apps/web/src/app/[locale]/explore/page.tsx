import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { CIVIC_EXPLORE_COPY } from '@sync/civic/press/CivicExplore.copy';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile, type TileKind } from '@/components/press/bento/Tile';
import { Arrow, Figure, mapTileClass } from '@/components/press/bento/parts';
import { BigFigure, Display, Lede, Tag } from '@/components/press/bento/type';
import {
  LedgerFigure,
  LedgerLegend,
  LedgerMap,
  LedgerStamp,
  LiveLedger,
} from '@/components/press/home/LiveLedger';
import { countRegisteredUsers } from '@/lib/supabase/db';
import { activeVotes } from '@/server/read/active-votes';
import { localePrefix, navHref, type Locale } from '@/lib/i18n';
import { ledger } from '@/server/read/ledger';
import { heardTowns } from '@/server/read/heard-topics';
import { closedTowns, latestClosures, mostDiscussedClosures } from '@/server/read/latest-closures';
import { RECORD_DESK } from '@/lib/living-consensus/params';
import { buildExploreEdition, getMoneyStats, muniRowsOf } from './data';
import { ExploreRail } from './components/ExploreRail';
import { NowDecidingDesk } from './components/NowDecidingDesk';
import { MuniIndex } from './components/MuniIndex';
import { KnessetStrip } from './components/KnessetStrip';
import { MoneyDesk } from './components/MoneyDesk';
import { MechanismTiles } from './components/MechanismTiles';
import { JoinDesk } from './components/JoinDesk';
import sheet from './components/ExploreSheets.module.css';

// Cached edition: refreshes every 5 minutes like home/knesset/municipality -
// zero Supabase load per request.
export const revalidate = 300;

const METADATA: Record<Locale, Metadata> = {
  he: {
    title: 'סדר היום המלא',
    description:
      'מפת המערכת של תַּרְאוּ: כל ההצבעות החיות בכל הרשויות, סדר היום בכנסת, ' +
      'הקרן האזרחית ושוק ה-BAGS - אינדקס אחד, שקוף ופתוח לכולם.',
  },
  en: {
    title: 'The Full Agenda',
    description:
      'The system map of Taruu: every live vote in every municipality, the Knesset agenda, ' +
      'the civic fund and the BAGS market - one index, transparent and open to all.',
  },
};

interface ExplorePageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: ExplorePageProps): Promise<Metadata> {
  const { locale } = await params;
  return METADATA[locale];
}

interface PulseTileProps {
  readonly area: string;
  readonly kind: TileKind;
  readonly mark: number;
  readonly label: string;
  /** The figure: a live reading of the ledger, or one read for the page. */
  readonly figure: ReactNode;
  readonly href?: string;
}

/** One pulse figure, its label the way on when it has one. */
function PulseTile({ area, kind, mark, label, figure, href }: PulseTileProps) {
  return (
    <Tile area={area} kind={kind} mark={mark} className={sheet.pulse}>
      <BigFigure className={sheet.pulseFigure}>{figure}</BigFigure>
      {href ? (
        <Link href={href} className={sheet.pulseLink}>
          {label}
          <Arrow />
        </Link>
      ) : (
        <Lede>{label}</Lede>
      )}
    </Tile>
  );
}

/**
 * /explore - the newsroom floor plan (docs/SITE_BENTO.md §5, Civic). The
 * homepage is the front page; this is the full standing index of everything
 * the paper covers, ordered by visitor intent: see it live → near you → the
 * country → the money → the mechanism → join. The opening is a `mosaic`:
 * the title and the section index over the record's pulse, beside the live
 * map. The pulse and the map print the live ledger (docs/SITE_BENTO_LIVE.md
 * §3), the home's own reading, polled while the page is open; the fund and
 * the registered residents are read for the page. Public end to end; the only gated acts (vote / create / dashboard)
 * bounce through /sign-in?redirect=… on their own pages.
 *
 * One page, one reading of the open votes, the shared one (S3/S4/S5 all
 * derive from it); a read that fails prints as one where its figures would
 * be, never as an empty edition (docs/SITE_BENTO_LIVE.md §2).
 */
export default async function ExplorePage({ params }: ExplorePageProps) {
  const { locale } = await params;

  const [votes, money, registered, reading, heard, closed, discussed, national] = await Promise.all([
    activeVotes(),
    getMoneyStats().catch(() => null),
    countRegisteredUsers().catch(() => null),
    ledger(),
    // The record beside the open votes, each a shared read; a failed one prints as withheld.
    heardTowns().unwrapOr(null),
    closedTowns().unwrapOr(null),
    mostDiscussedClosures('municipal', RECORD_DESK.discussed, RECORD_DESK.discussedRead).unwrapOr(null),
    latestClosures('national', RECORD_DESK.closures).unwrapOr(null),
  ]);

  // No edition when the open votes could not be read: each surface says so.
  const edition = votes.map(buildExploreEdition).unwrapOr(null);
  const t = CIVIC_EXPLORE_COPY[locale];
  const l = LEDGER_COPY[locale];

  return (
    <BentoMain page="explore">
      <LiveLedger initial={reading.unwrapOr(null)}>
        <Sheet composition="mosaic" height="opening" label={t.openingLabel}>
          <Tile area="head" kind="bare" mark={1} className={sheet.head}>
            <Tag dot>{t.kicker}</Tag>
            <Display>
              {t.headline} <span className={sheet.accent}>{t.headlineRed}</span>
            </Display>
            <Lede className={sheet.standfirst}>{t.standfirst}</Lede>
          </Tile>

          {/* The record's own figures, the home's reading, counting and polled live. */}
          <PulseTile
            area="a"
            kind="paper"
            mark={2}
            label={l.readout.heardWeek}
            figure={<LedgerFigure field="heardWeek" locale={locale} />}
          />
          <PulseTile
            area="b"
            kind="spot"
            mark={3}
            label={l.readout.votesClosed}
            figure={<LedgerFigure field="votesClosed" locale={locale} />}
            href={navHref(locale, RECORD_COPY[locale].archive.href)}
          />
          <PulseTile
            area="c"
            kind="paper"
            mark={4}
            label={l.readout.townsWeek}
            figure={<LedgerFigure field="townsWeek" locale={locale} />}
          />
          <PulseTile
            area="d"
            kind="ink"
            mark={5}
            label={t.fundLabel}
            figure={
              <>
                {money === null ? null : <span className={sheet.pulseUnit}>₪</span>}
                <Figure
                  value={money === null ? null : Math.round(money.totalRaisedIls)}
                  locale={locale}
                  withheld={t.withheld}
                />
              </>
            }
            href={`${localePrefix(locale)}/treasury`}
          />
          <PulseTile
            area="e"
            kind="paper"
            mark={6}
            label={t.registeredLabel}
            figure={<Figure value={registered} locale={locale} withheld={t.withheld} />}
          />

          <Tile area="f" kind="paper" mark={7} className={sheet.index}>
            <ExploreRail items={[...t.railItems]} locale={locale} />
          </Tile>

          <Tile area="tall" kind="media" mark={8} className={mapTileClass}>
            <LedgerMap locale={locale} />
            <Notch corner="top-center" mark={9}>
              <Tag dot>{l.mapKicker}</Tag>
              <LedgerStamp locale={locale} />
            </Notch>
            <LedgerLegend locale={locale} />
          </Tile>
        </Sheet>

        {/* Inside the opening's reading: with nothing open, its side prints the live dispatch. */}
        <NowDecidingDesk locale={locale} topics={edition?.nowDeciding ?? null} discussed={discussed} />
      </LiveLedger>
      <MuniIndex locale={locale} rows={muniRowsOf(edition?.openByTown ?? null, heard, closed)} />
      <KnessetStrip locale={locale} topics={edition?.knessetTop ?? null} closures={national} />
      <MoneyDesk locale={locale} totalRaisedIls={money?.totalRaisedIls ?? null} />
      <MechanismTiles locale={locale} />
      <JoinDesk locale={locale} />
    </BentoMain>
  );
}
