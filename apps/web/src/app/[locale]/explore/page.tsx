import type { Metadata } from 'next';
import Link from 'next/link';
import { BENTO_COPY, topicsLabelOf } from '@sync/civic/press/Bento.copy';
import { marksOfPins } from '@sync/civic/press/map-marks';
import { CIVIC_EXPLORE_COPY } from '@sync/civic/press/CivicExplore.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { MapField } from '@/components/press/bento/MapField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile, type TileKind } from '@/components/press/bento/Tile';
import { Arrow, Figure } from '@/components/press/bento/parts';
import { BigFigure, Display, Lede, Tag } from '@/components/press/bento/type';
import { getActiveVotesWithOptions, countRegisteredUsers } from '@/lib/supabase/db';
import { localePrefix, type Locale } from '@/lib/i18n';
import { mapReadings } from '@/server/read/map-readings';
import { buildExploreEdition, getMoneyStats } from './data';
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
  readonly locale: Locale;
  readonly label: string;
  readonly value: number | null;
  readonly withheld: string;
  /** Printed before a live figure (the ₪ glyph). */
  readonly unit?: string;
  readonly href?: string;
}

/** One pulse figure: live or withheld, its label the way on when it has one. */
function PulseTile({
  area,
  kind,
  mark,
  locale,
  label,
  value,
  withheld,
  unit,
  href,
}: PulseTileProps) {
  return (
    <Tile area={area} kind={kind} mark={mark} className={sheet.pulse}>
      <BigFigure className={sheet.pulseFigure}>
        {value !== null && unit ? <span className={sheet.pulseUnit}>{unit}</span> : null}
        <Figure value={value} locale={locale} withheld={withheld} />
      </BigFigure>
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
 * the title and the section index over the network's pulse, beside the live
 * map. Public end to end; the only gated acts (vote / create / dashboard)
 * bounce through /sign-in?redirect=… on their own pages.
 *
 * One page, one votes query (S3/S4/S5 all derive from it); every server
 * fetch degrades to an honest empty edition (issue #39 pattern).
 */
export default async function ExplorePage({ params }: ExplorePageProps) {
  const { locale } = await params;

  const [votes, money, registered, map] = await Promise.all([
    getActiveVotesWithOptions().catch(() => []),
    getMoneyStats().catch(() => null),
    countRegisteredUsers().catch(() => null),
    mapReadings(),
  ]);

  const edition = buildExploreEdition(votes);
  const t = CIVIC_EXPLORE_COPY[locale];
  const b = BENTO_COPY[locale];
  const growth = money?.weeklyGrowth ?? null;
  const growthPct = growth === null ? null : Math.round(Math.abs(growth) * 100);
  const growthLine =
    growth === null
      ? t.growthKicker
      : growth === 0
        ? t.growthFlat
        : growth > 0
          ? t.growthMore
          : t.growthLess;

  return (
    <BentoMain page="explore">
      <Sheet composition="mosaic" height="opening" label={t.openingLabel}>
        <Tile area="head" kind="bare" mark={1} className={sheet.head}>
          <Tag dot>{t.kicker}</Tag>
          <Display>
            {t.headline} <span className={sheet.accent}>{t.headlineRed}</span>
          </Display>
          <Lede className={sheet.standfirst}>{t.standfirst}</Lede>
        </Tile>

        <PulseTile
          area="a"
          kind="paper"
          mark={2}
          locale={locale}
          label={t.registeredLabel}
          value={registered}
          withheld={t.withheld}
        />
        <PulseTile
          area="b"
          kind="spot"
          mark={3}
          locale={locale}
          label={t.activeVotesLabel}
          value={edition.activeVotes}
          withheld={t.withheld}
          href={`${localePrefix(locale)}/votes`}
        />
        <PulseTile
          area="c"
          kind="paper"
          mark={4}
          locale={locale}
          label={t.municipalitiesLabel}
          value={edition.municipalitiesLive}
          withheld={t.withheld}
        />
        <PulseTile
          area="d"
          kind="ink"
          mark={5}
          locale={locale}
          label={t.fundLabel}
          value={money === null ? null : Math.round(money.totalRaisedIls)}
          withheld={t.withheld}
          unit="₪"
          href={`${localePrefix(locale)}/treasury`}
        />

        <Tile area="e" kind="paper" mark={6} className={sheet.pulse}>
          <BigFigure className={sheet.pulseFigure}>
            {growth !== null && growth !== 0 ? (
              <span className={sheet.pulseUnit} aria-hidden>
                {growth > 0 ? '↑' : '↓'}
              </span>
            ) : null}
            <Figure value={growthPct} locale={locale} withheld={t.withheld} />
            {growthPct !== null ? '%' : null}
          </BigFigure>
          <Lede>{growthLine}</Lede>
        </Tile>

        <Tile area="f" kind="paper" mark={7} className={sheet.index}>
          <ExploreRail items={[...t.railItems]} locale={locale} />
        </Tile>

        <Tile area="tall" kind="media" mark={8} className={sheet.map}>
          <MapField
            locale={locale}
            marks={map ? marksOfPins(map.pins) : null}
            alt={b.mapAlt}
            labelOf={(mark) => `${mark.name}: ${topicsLabelOf(b, mark.open)}`}
            emptyLabel={b.mapEmpty}
            unreadableLabel={b.unreadable}
          />
          <Notch corner="top-center" mark={9}>
            <Tag dot>{t.mapKicker}</Tag>
          </Notch>
        </Tile>
      </Sheet>

      <NowDecidingDesk locale={locale} topics={edition.nowDeciding} />
      <MuniIndex locale={locale} rows={edition.muniRows} hasData={edition.hasVotes} />
      <KnessetStrip locale={locale} topics={edition.knessetTop} />
      <MoneyDesk locale={locale} totalRaisedIls={money?.totalRaisedIls ?? null} />
      <MechanismTiles locale={locale} />
      <JoinDesk locale={locale} />
    </BentoMain>
  );
}
