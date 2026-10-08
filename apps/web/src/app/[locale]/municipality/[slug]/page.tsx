import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MUNICIPALITIES } from '@sync/shared';
import {
  civicScorePercent,
  type LocalAuthorityKind,
  type MunicipalityCivicStats,
} from '@sync/shared/contracts';
import { BENTO_COPY, topicsLabelOf, type BentoPlate } from '@sync/civic/press/Bento.copy';
import { marksOfPins } from '@sync/civic/press/map-marks';
import { formatCount } from '@sync/civic/living-consensus/civic-format';
import kit from '@/components/press/bento/Bento.module.css';
import { CountUp } from '@/components/press/bento/CountUp';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { MapField } from '@/components/press/bento/MapField';
import { RecordCard } from '@/components/press/bento/RecordCard';
import { DeskHeard } from '@/components/press/sections/DeskHeard';
import { RisoField } from '@/components/press/bento/RisoField';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile, type TileKind } from '@/components/press/bento/Tile';
import { Figure } from '@/components/press/bento/parts';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { municipalityHref } from '@/components/uikit/municipality-link';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/uikit/tabs';
import { AnimateIn } from '@/components/uikit/animate-in';
import { HEARD_DESK, RECORD_ARCHIVE } from '@/lib/living-consensus/params';
import { logger } from '@/lib/logger';
import { MUNICIPALITY_MIN_COHORT, printableCount, printableSum } from '@/lib/stats';
import {
  getCardArtByVoteIds,
  getMunicipalityProfile,
  type MunicipalityProfile,
  type MunicipalityVoteSummary,
} from '@/lib/supabase/db';
import { heardTopics } from '@/server/read/heard-topics';
import { closedRecordPage, type RecordPage } from '@/server/read/latest-closures';
import { mapReadings } from '@/server/read/map-readings';
import { municipalityCivicStats } from '@/server/read/municipality-stats';
import { localePrefix, type Locale } from '@/lib/i18n';
import { BallotTile, type BallotKind } from './BallotTile';
import {
  EM_DASH,
  formatScore,
  median,
  percent,
  scoreBand,
  trackGeometry,
} from './civicFigures';
import { COPY, type MunicipalityCopy } from './copy';
import styles from './MunicipalityProfile.module.css';

// Aggregations are heavy-ish; refresh every 5 minutes like the homepage desks.
export const revalidate = 300;

interface PageProps {
  params: Promise<{ locale: Locale; slug: string }>;
}

function resolveMunicipality(slug: string): string | null {
  const name = decodeURIComponent(slug).trim();
  return (MUNICIPALITIES as readonly string[]).includes(name) ? name : null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = COPY[locale];
  const name = resolveMunicipality(slug);
  if (!name) return { title: t.notFoundTitle };
  return { title: t.metaTitle(name), description: t.metaDescription(name) };
}

// ---------------------------------------------------------------------------
// Figures
// ---------------------------------------------------------------------------

function formatHours(t: MunicipalityCopy, hours: number): string {
  if (hours < 1) return t.minutes(Math.round(hours * 60));
  if (hours < 48) return t.hours(Math.round(hours));
  return t.days(Math.round(hours / 24));
}

/**
 * A head-count prints only at or over the cohort floor (lib/stats.ts): "one
 * person registered here" is a statement about a person, not a statistic.
 * Zero is an honest zero and prints.
 */
const printable = printableCount;

/**
 * A vote's ballot count is a head-count too: ballots are UNIQUE(user_id,
 * vote_id), so one vote's count is its distinct voters, and its option split
 * says how they voted. Both print only when the count does.
 */
const ballotsPrint = (vote: MunicipalityVoteSummary): boolean => printable(vote.totalBallots);

/** A plate of the kit's copy, by its file, so the alt text is the kit's own. */
const plateOf = (plates: readonly BentoPlate[], file: string, fallback: BentoPlate): BentoPlate =>
  plates.find((plate) => plate.src.endsWith(file)) ?? fallback;

// ---------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------

interface FigureTileProps {
  id: string;
  area: string;
  mark: number;
  kind?: TileKind;
  label: string;
  /** null prints `withheld` in the figure's place. */
  value: number | null;
  withheld: string;
  note: string;
  locale: string;
}

/** One figure of the opening: its name, the count, and what the count is. */
function FigureTile({ id, area, mark, kind = 'paper', label, value, withheld, note, locale }: FigureTileProps) {
  return (
    <Tile area={area} kind={kind} mark={mark} labelledBy={id} className={styles.figureTile}>
      <Kicker id={id}>{label}</Kicker>
      <BigFigure className={styles.figure}>
        {value === null ? (
          <span className={styles.withheldValue}>{withheld}</span>
        ) : (
          <CountUp value={value} locale={locale} withheld={withheld} />
        )}
      </BigFigure>
      <Lede className={styles.figureNote}>{note}</Lede>
    </Tile>
  );
}

interface ScoreCardProps {
  label: string;
  score: number | null;
  medianScore: number | null;
  method: string;
  locale: string;
  t: MunicipalityCopy;
}

/**
 * One signed score on the shared -100..+100 track. Zero is drawn rather than
 * implied, and the national median is ticked onto the same track - a score
 * with nothing to stand against is only a number.
 */
function ScoreCard({ label, score, medianScore, method, locale, t }: ScoreCardProps) {
  const band = scoreBand(score);
  // The bar is drawn as a deviation from zero: where it starts and how far it
  // runs, not one percentage of the whole scale.
  const { from, span } = trackGeometry(score);
  return (
    <div className={styles.score} data-band={band} data-animate>
      <div className={styles.scoreHead}>
        <span className={styles.scoreLabel}>{label}</span>
        <b className={styles.scoreValue}>
          {score === null ? EM_DASH : <CountUp value={score} locale={locale} withheld={EM_DASH} signed />}
        </b>
      </div>

      <div className={styles.track}>
        <span
          className={styles.trackFill}
          style={{
            ['--from' as string]: `${from}%`,
            ['--span' as string]: `${span}%`,
          }}
        />
        <span aria-hidden className={styles.trackZero} />
        {medianScore !== null ? (
          <span
            aria-hidden
            className={styles.trackMedian}
            style={{ ['--at' as string]: `${civicScorePercent(medianScore)}%` }}
          />
        ) : null}
      </div>

      <div className={styles.scaleRow}>
        <span>{t.scaleMin}</span>
        <span>0</span>
        <span>{t.scaleMax}</span>
      </div>

      <span className={styles.scoreNote}>
        {score === null
          ? t.unmeasured
          : medianScore !== null
            ? t.medianNote(formatScore(medianScore))
            : t.medianNone}
      </span>
      <p className={styles.scoreMethod}>{method}</p>
    </div>
  );
}

interface TempoCellProps {
  label: string;
  display: string;
  /** 0-100 bar position; null prints the hatched "not measured" track. */
  fill: number | null;
  caption: string;
}

function TempoCell({ label, display, fill, caption }: TempoCellProps) {
  const empty = fill === null;
  return (
    <div className={styles.tempoCell} data-animate>
      <span className={styles.scoreLabel}>{label}</span>
      <b className={styles.tempoValue} data-empty={empty ? 'true' : undefined}>
        {display}
      </b>
      <span aria-hidden className={styles.tempoTrack} data-empty={empty ? 'true' : undefined}>
        <span
          className={styles.tempoFill}
          style={{ ['--fill' as string]: `${Math.max(0, Math.min(100, fill ?? 0))}%` }}
        />
      </span>
      <span className={styles.tempoCaption}>{caption}</span>
    </div>
  );
}

interface StretchProps {
  votes: MunicipalityVoteSummary[];
  kind: BallotKind;
  art: Map<string, string>;
  locale: Locale;
  t: MunicipalityCopy;
  /** Why the stretch is empty; without it an empty stretch prints nothing, for a tab that says so itself. */
  empty?: { title: string; body: string; cta?: { href: string; label: string } };
}

interface EmptyNoticeProps {
  kicker: string;
  title: string;
  body: string;
  cta?: { href: string; label: string };
}

/** Why a tab is empty, as a printed notice with a way out of it, not a dashed grey box apologising. */
function EmptyNotice({ kicker, title, body, cta }: EmptyNoticeProps) {
  return (
    <div className={styles.empty}>
      <Tag dot>{kicker}</Tag>
      <TitleSm>{title}</TitleSm>
      <Lede className={styles.emptyBody}>{body}</Lede>
      {cta ? (
        <Cta href={cta.href} onward>
          {cta.label}
        </Cta>
      ) : null}
    </div>
  );
}

/** A stretch of ballots, or the reason there are none. */
function Stretch({ votes, kind, art, locale, t, empty }: StretchProps) {
  if (votes.length === 0) {
    return empty ? <EmptyNotice kicker={t.emptyKicker} title={empty.title} body={empty.body} cta={empty.cta} /> : null;
  }

  // The heat rule is comparable only inside one stretch, so it is scaled to
  // the busiest ballot printed beside it rather than to a global maximum. A
  // withheld count neither sets the scale nor draws a share of it, since
  // either would give the count back.
  const busiest = votes
    .filter(ballotsPrint)
    .reduce((max, vote) => Math.max(max, vote.totalBallots), 0);
  const withheldBallots = t.ballotsWithheld(MUNICIPALITY_MIN_COHORT);

  return (
    <AnimateIn className={styles.ballotGrid}>
      {/* No `data-animate` wrapper: a grid item has to be the tile itself, so
          AnimateIn falls back to staggering the grid's direct children. */}
      {votes.map((vote, i) => (
        <BallotTile
          key={vote.id}
          vote={vote}
          index={i + 1}
          heat={busiest > 0 && ballotsPrint(vote) ? (vote.totalBallots / busiest) * 100 : 0}
          withheldBallots={ballotsPrint(vote) ? null : withheldBallots}
          artUrl={art.get(vote.id) ?? null}
          kind={kind}
          locale={locale}
          t={t}
        />
      ))}
    </AnimateIn>
  );
}

interface ClosedRecordProps {
  /** The first page of the authority's closed record; null when it could not be read. */
  record: RecordPage | null;
  name: string;
  locale: Locale;
  t: MunicipalityCopy;
  unreadable: string;
}

/**
 * The authority's closed record, newest closure first: the archive's first
 * page for this town (docs/SITE_BENTO_LIVE.md §2), every vote stamped by the
 * kit's RecordCard with what became of it, so a vote nobody answered never
 * prints a leading option, and the way to the rest of it.
 */
function ClosedRecord({ record, name, locale, t, unreadable }: ClosedRecordProps) {
  if (record === null) {
    return (
      <p className={styles.emptyBody} role="alert">
        {unreadable}
      </p>
    );
  }
  if (record.entries.length === 0) {
    return <EmptyNotice kicker={t.emptyKicker} title={t.emptyClosedTitle} body={t.emptyClosedBody(name)} />;
  }
  const archive = `${localePrefix(locale)}/votes/archive?${new URLSearchParams({ town: name })}`;
  return (
    <div className={styles.closedRecord}>
      <div className={kit.recordGrid}>
        {record.entries.map((entry) => (
          <RecordCard key={entry.id} entry={entry} locale={locale} />
        ))}
      </div>
      {record.total > record.entries.length ? (
        <Cta href={archive} tone="secondary" onward>
          {t.recordAll(name)}
        </Cta>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const EMPTY_PROFILE: MunicipalityProfile = {
  metrics: {
    residents: 0,
    participants: 0,
    engagementRate: null,
    avgTimeToEngageHours: null,
    satisfactionAvg: null,
    satisfactionCount: 0,
  },
  openVotes: [],
  closedVotes: [],
};

/**
 * One authority's edition (docs/SITE_BENTO.md §5), in four sheets: the
 * opening (`mosaic`: the name, its six figures, the overall score on the
 * council plate), the civic index (`column`), the ballots on the table
 * (`notch`, the tabs in the slab) and the other authorities beside the live
 * map (`triptych`).
 */
export default async function MunicipalityProfilePage({ params }: PageProps) {
  const { locale, slug } = await params;
  const t = COPY[locale];
  const b = BENTO_COPY[locale];
  const name = resolveMunicipality(slug);
  if (!name) notFound();

  // Degrade to the empty state rather than a 500 - the page's "no data yet"
  // copy is honest for both an unreachable DB and a genuinely empty one.
  const [profile, stats, map, record, heard] = await Promise.all([
    getMunicipalityProfile(name).catch((error) => {
      logger.error('municipality profile unavailable', { error, name });
      return EMPTY_PROFILE;
    }),
    municipalityCivicStats(),
    // The live map beside the other authorities; null when the ledger could not be read.
    mapReadings(),
    // The closed record, the archive's read: its count is the whole record, not a page of it.
    closedRecordPage(name, 0, RECORD_ARCHIVE.pageSize).match(
      (page) => page,
      (error) => {
        logger.error('municipality closed record unavailable', { error, name });
        return null;
      }
    ),
    // What the town is raising: the Topics tab's desk reads the same memoised page.
    heardTopics(HEARD_DESK.topics, name).match(
      (page) => page,
      (error) => {
        logger.error('municipality heard topics unavailable', { error, name });
        return null;
      }
    ),
  ]);
  const { metrics, openVotes, closedVotes } = profile;

  // Faded tile plates from the desk's art job; degrades to an empty map.
  const art = await getCardArtByVoteIds(openVotes.map((vote) => vote.id));

  // Open votes split by whether anyone has actually voted: with ballots they
  // are live races; without, they are topics waiting for a first voice.
  const liveVotes = openVotes.filter((v) => v.totalBallots > 0);
  const openTopics = openVotes.filter((v) => v.totalBallots === 0);
  // The sum is withheld when any vote in it is: the difference between the
  // total and the printed votes would give a withheld count back.
  const counted = [...openVotes, ...closedVotes];
  const ballotsCounted = printableSum(counted.map((vote) => vote.totalBallots));
  const ballotsPartsPrint = counted.every(ballotsPrint);

  // ---- Where this city stands in the field --------------------------------
  const self: MunicipalityCivicStats | undefined = stats.find((entry) => entry.municipality === name);
  /* Falls back to the column's own default when the dial is unreachable: the
     page still has to name what it is about, and every authority that resolves
     to a slug today is a municipality. */
  const kind: LocalAuthorityKind = self?.kind ?? 'municipality';
  const ranked = stats
    .filter((entry) => entry.overallScore !== null)
    .sort((a, b) => (b.overallScore ?? 0) - (a.overallScore ?? 0));
  const rank = ranked.findIndex((entry) => entry.municipality === name);
  const medians = {
    overall: median(stats.map((s) => s.overallScore)),
    engagement: median(stats.map((s) => s.engagementScore)),
    cooperation: median(stats.map((s) => s.cooperationScore)),
    satisfaction: median(stats.map((s) => s.satisfactionScore)),
  };

  /* Registered residents come from the profile RPC (a head-count of platform
     users); the population figure comes from the civic-stats RPC, which only
     reports one where a sourced, dated figure exists. They are different
     numbers and the band prints them as such - a platform head-count in a
     row labelled "residents" would be a claim about the city that Taruu is
     in no position to make. */
  const registered = Math.max(metrics.residents, self?.platformUsers ?? 0);
  const activeVoters = Math.max(metrics.participants, self?.activeParticipants ?? 0);
  const population = self?.residents ?? null;
  const openCount = Math.max(openVotes.length, self?.openTopics ?? 0);

  // A head-count under the floor is withheld, and so is every rate formed from it.
  const registeredPrints = printable(registered);
  const votersPrint = registeredPrints && printable(activeVoters);
  const reachPct = registeredPrints ? percent(registered, population) : null;
  const votedPct = votersPrint ? percent(activeVoters, registered) : null;
  const cohortWithheld = t.cohortWithheld(MUNICIPALITY_MIN_COHORT);
  const cohortNote = t.cohortNote(MUNICIPALITY_MIN_COHORT);
  const engagementRate = votersPrint ? metrics.engagementRate : null;
  // An average over fewer raters than the floor is withheld with its count.
  const ratingsPrint = printable(metrics.satisfactionCount);
  const satisfaction = ratingsPrint ? metrics.satisfactionAvg : null;

  // Faster engagement fills the bar more; 72h+ reads as empty.
  const timeFill =
    metrics.avgTimeToEngageHours !== null
      ? Math.max(0, Math.min(100, 100 - (metrics.avgTimeToEngageHours / 72) * 100))
      : null;

  const others = stats
    .filter((entry) => entry.municipality !== name)
    .sort((a, b) => {
      if (a.overallScore === b.overallScore) return a.municipality.localeCompare(b.municipality);
      if (a.overallScore === null) return 1;
      if (b.overallScore === null) return -1;
      return b.overallScore - a.overallScore;
    });

  const createHref = `${localePrefix(locale)}/votes/create`;
  const homeHref = localePrefix(locale) || '/';
  // Topics: the open ones waiting for a first voice, and what the town is raising.
  const topicCount = heard === null ? null : openTopics.length + heard.total;
  const defaultTab = liveVotes.length > 0 ? 'live' : (topicCount ?? openTopics.length) > 0 ? 'topics' : 'closed';
  const overall = self?.overallScore ?? null;

  const councilPlate = plateOf(b.plates, 'route-local.webp', b.slab);

  return (
    <BentoMain page="municipality">
      {/* ---- Opening: the name, its six figures, the score on the plate ---- */}
      <Sheet composition="mosaic" height="opening" label={name}>
        <Tile area="head" kind="bare" mark={1} className={styles.head}>
          <nav className={styles.crumbs} aria-label={t.crumbDesk}>
            <a className={styles.crumb} href={homeHref}>
              {t.crumbHome}
            </a>
            <span aria-hidden>/</span>
            <span>{name}</span>
          </nav>
          <Kicker>{t.kicker(kind)}</Kicker>
          <Display className={styles.name}>{name}</Display>
          <Lede className={styles.standfirst}>{t.standfirst(name)}</Lede>
          <div className={styles.actions}>
            <Cta href={createHref} onward>
              {t.openTopicCta(name)}
            </Cta>
            <Cta href={homeHref} tone="secondary">
              {t.deskCta}
            </Cta>
          </div>
        </Tile>

        <FigureTile
          id="muni-residents"
          area="a"
          mark={2}
          label={t.railResidents}
          value={population}
          withheld={t.unmeasured}
          note={population === null ? t.railResidentsUnknown : t.railResidentsSourced}
          locale={t.dateLocale}
        />
        <FigureTile
          id="muni-registered"
          area="b"
          mark={3}
          label={t.railPlatform}
          value={registeredPrints ? registered : null}
          withheld={cohortWithheld}
          note={
            !registeredPrints ? cohortNote : reachPct ? t.railPlatformNote(reachPct) : t.railPlatformNoReach
          }
          locale={t.dateLocale}
        />
        <FigureTile
          id="muni-voters"
          area="c"
          mark={4}
          label={t.railVoters}
          value={votersPrint ? activeVoters : null}
          withheld={cohortWithheld}
          note={
            !votersPrint
              ? cohortNote
              : votedPct && activeVoters > 0
                ? t.railVotersNote(votedPct)
                : t.railVotersNone
          }
          locale={t.dateLocale}
        />
        <FigureTile
          id="muni-open"
          area="d"
          mark={5}
          kind="spot"
          label={t.railOpen}
          value={openCount}
          withheld={t.unmeasured}
          note={t.railOpenNote}
          locale={t.dateLocale}
        />
        <FigureTile
          id="muni-decided"
          area="e"
          mark={6}
          label={t.railClosed}
          value={record?.total ?? null}
          withheld={t.unmeasured}
          note={t.railClosedNote}
          locale={t.dateLocale}
        />
        <FigureTile
          id="muni-ballots"
          area="f"
          mark={7}
          label={t.railBallots}
          value={ballotsCounted}
          withheld={ballotsPartsPrint ? cohortWithheld : t.cohortHeld}
          note={ballotsCounted === null ? cohortNote : t.railBallotsNote}
          locale={t.dateLocale}
        />

        <Tile area="tall" kind="media" mark={8}>
          <RisoField src={fieldSrcOf(councilPlate.src, councilPlate.alt)} alt={councilPlate.alt} />
          <Notch corner="bottom-start" mark={9} label={t.plateLabel}>
            <Kicker>{t.plateLabel}</Kicker>
            <BigFigure className={styles.plateValue} as="p">
              <span data-band={scoreBand(overall)} className={styles.plateBand}>
                {overall === null ? t.unmeasured : formatScore(overall)}
              </span>
            </BigFigure>
            <p className={styles.plateRank}>{rank >= 0 ? t.plateRank(rank + 1, ranked.length) : t.plateUnranked}</p>
          </Notch>
        </Tile>
      </Sheet>

      {/* ---- The civic index: four scores, the tempo, the median ---------- */}
      <Sheet composition="column" label={t.indexTitle}>
        <Tile area="head" kind="bare" mark={1} className={styles.sectionHead}>
          <Title>{t.indexTitle}</Title>
          <Lede className={styles.sectionNote}>{t.indexNote}</Lede>
        </Tile>

        <Tile area="strip" kind="paper" mark={2}>
          <AnimateIn className={styles.scoreGrid}>
            <ScoreCard
              label={t.scoreOverall}
              score={overall}
              medianScore={medians.overall}
              method={t.methodOverall}
              locale={t.dateLocale}
              t={t}
            />
            <ScoreCard
              label={t.scoreEngagement}
              score={self?.engagementScore ?? null}
              medianScore={medians.engagement}
              method={t.methodEngagement}
              locale={t.dateLocale}
              t={t}
            />
            <ScoreCard
              label={t.scoreCooperation}
              score={self?.cooperationScore ?? null}
              medianScore={medians.cooperation}
              method={t.methodCooperation}
              locale={t.dateLocale}
              t={t}
            />
            <ScoreCard
              label={t.scoreSatisfaction}
              score={self?.satisfactionScore ?? null}
              medianScore={medians.satisfaction}
              method={t.methodSatisfaction}
              locale={t.dateLocale}
              t={t}
            />
          </AnimateIn>
        </Tile>

        <Tile area="foot" kind="paper" mark={3}>
          <AnimateIn className={styles.tempo}>
            <TempoCell
              label={t.tempoParticipation}
              display={engagementRate !== null ? `${Math.round(engagementRate * 100)}%` : EM_DASH}
              fill={engagementRate !== null ? engagementRate * 100 : null}
              caption={
                engagementRate !== null
                  ? t.tempoParticipationCaption(
                      activeVoters.toLocaleString(t.dateLocale),
                      registered.toLocaleString(t.dateLocale)
                    )
                  : metrics.engagementRate !== null
                    ? cohortNote
                    : t.tempoNoData
              }
            />
            <TempoCell
              label={t.tempoTime}
              display={
                metrics.avgTimeToEngageHours !== null ? formatHours(t, metrics.avgTimeToEngageHours) : EM_DASH
              }
              fill={timeFill}
              caption={metrics.avgTimeToEngageHours !== null ? t.tempoTimeCaption : t.tempoNoData}
            />
            <TempoCell
              label={t.tempoSatisfaction}
              display={satisfaction !== null ? `${satisfaction.toFixed(1)} / 5` : EM_DASH}
              fill={satisfaction !== null ? (satisfaction / 5) * 100 : null}
              caption={
                metrics.satisfactionCount === 0
                  ? t.tempoNoRatings
                  : ratingsPrint
                    ? t.tempoSatisfactionCaption(metrics.satisfactionCount.toLocaleString(t.dateLocale))
                    : cohortNote
              }
            />
          </AnimateIn>
        </Tile>

        <Tile area="tall" kind="media" mark={4}>
          <RisoField src={fieldSrcOf(b.rail.src, b.rail.alt)} alt={b.rail.alt} />
          <Notch corner="bottom-start" mark={5} label={t.medianLabel}>
            <Kicker>{t.medianLabel}</Kicker>
            <BigFigure className={styles.plateValue}>
              {medians.overall === null ? (
                <span className={styles.withheldValue}>{t.medianNone}</span>
              ) : (
                formatScore(medians.overall)
              )}
            </BigFigure>
          </Notch>
        </Tile>
      </Sheet>

      {/* ---- On the table: the ballots, by state -------------------------- */}
      <Sheet composition="notch" label={t.votesTitle}>
        <Tile area="a" kind="bare" mark={1} className={styles.sectionHead}>
          <Title>{t.votesTitle}</Title>
          <Lede className={styles.sectionNote}>{t.votesNote}</Lede>
        </Tile>

        <Tile area="slab" kind="paper" mark={2} className={styles.ballots}>
          <Tabs className={styles.tabsBlock} defaultValue={defaultTab} dir={locale === 'he' ? 'rtl' : 'ltr'}>
            <TabsList className={styles.tabList}>
              <TabsTrigger value="live" className={styles.tab}>
                {t.tabLive}
                <span className={styles.tabCount}>{liveVotes.length}</span>
              </TabsTrigger>
              <TabsTrigger value="topics" className={styles.tab}>
                {t.tabTopics}
                {topicCount === null ? null : (
                  <span className={styles.tabCount}>{formatCount(topicCount, locale)}</span>
                )}
              </TabsTrigger>
              <TabsTrigger value="closed" className={styles.tab}>
                {t.tabClosed}
                {record ? <span className={styles.tabCount}>{formatCount(record.total, locale)}</span> : null}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="live">
              <Stretch
                votes={liveVotes}
                kind="live"
                art={art}
                locale={locale}
                t={t}
                empty={{ title: t.emptyLiveTitle, body: t.emptyLiveBody(name) }}
              />
            </TabsContent>

            <TabsContent value="topics">
              <Stretch votes={openTopics} kind="topic" art={art} locale={locale} t={t} />
              <DeskHeard locale={locale} town={name} action={{ href: createHref, label: t.openTopicCta(name) }} />
            </TabsContent>

            <TabsContent value="closed">
              <ClosedRecord record={record} name={name} locale={locale} t={t} unreadable={b.unreadable} />
            </TabsContent>
          </Tabs>
        </Tile>

        <Tile area="b" kind="media" mark={3} className={styles.railPlate}>
          <div className={styles.platePin}>
            <RisoField src={fieldSrcOf(b.slab.src, b.slab.alt)} alt={b.slab.alt} />
          </div>
        </Tile>

        <Tile area="c" kind="ink" mark={4} className={styles.ask}>
          <TitleSm as="h2">{t.closingTitle}</TitleSm>
          <Lede>{t.closingBody(name)}</Lede>
          <Cta href={createHref} tone="secondary" onward>
            {t.openTopicCta(name)}
          </Cta>
        </Tile>
      </Sheet>

      {/* ---- The other authorities, beside the live map ------------------- */}
      <Sheet composition="triptych" label={t.stripTitle}>
        <Tile area="lead" kind="paper" mark={1} className={styles.othersLead}>
          <Title>{t.stripTitle}</Title>
          <Lede>{t.stripNote}</Lede>
          <div className={styles.measured}>
            <BigFigure className={styles.figure}>
              <Figure
                value={stats.length > 0 ? ranked.length : null}
                locale={locale}
                withheld={t.unmeasured}
              />
            </BigFigure>
            <Kicker>{t.measuredLabel}</Kicker>
          </div>
        </Tile>

        <Tile area="hero" kind="media" mark={2} className={styles.mapTile}>
          <MapField
            locale={locale}
            marks={map ? marksOfPins(map.pins) : null}
            alt={b.mapAlt}
            labelOf={(mark) => `${mark.name}: ${topicsLabelOf(b, mark.open)}`}
            emptyLabel={b.mapEmpty}
            unreadableLabel={b.unreadable}
          />
          <Notch corner="top-center" mark={3}>
            <Tag dot>{b.mapKicker}</Tag>
            {map !== null && map.pins.length > 0 ? (
              <span className={styles.legend}>
                <Figure value={map.pins.length} locale={locale} withheld={b.withheld} className={styles.legendFigure} />{' '}
                {b.orbitAuthorities}
              </span>
            ) : null}
          </Notch>
        </Tile>

        <Tile area="side" kind="paper" mark={4} as="nav" label={t.stripTitle} className={styles.others}>
          {others.length > 0 ? (
            <ol className={styles.otherList}>
              {others.map((entry) => (
                <li key={entry.municipality}>
                  <a className={styles.other} href={municipalityHref(entry.municipality, locale)}>
                    <span className={styles.otherName}>{entry.municipality}</span>
                    <span className={styles.otherScore} data-band={scoreBand(entry.overallScore)}>
                      {formatScore(entry.overallScore)}
                    </span>
                    <span className={styles.otherMeta}>
                      {t.kindLabel[entry.kind]} · {t.stripTopics(entry.openTopics)}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          ) : (
            <Lede>{t.othersEmpty}</Lede>
          )}
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
