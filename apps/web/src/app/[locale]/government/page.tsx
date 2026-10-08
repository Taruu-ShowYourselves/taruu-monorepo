import type { Metadata } from 'next';
import { Result } from 'neverthrow';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet, type Composition } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Figure, Mark } from '@/components/press/bento/parts';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { GOV_COPY, type GovernmentCopy } from '@/components/press/government/copy';
import { FigureTile, ScoreTrack } from '@/components/press/government/GovTiles';
import { plateOf } from '@/components/press/government/plates';
import { MatchedVoteList } from '@/components/press/government/MatchedVoteList';
import { memberAxesOf, overallBasisOf } from '@/components/press/government/member-axes';
import {
  RosterBoard,
  type RosterEntry,
} from '@/components/press/government/RosterBoard';
import { ScoreMeter } from '@/components/press/government/ScoreMeter';
import styles from '@/components/press/government/Government.module.css';
import { EM_DASH, formatScore, scoreBand } from '@/lib/civic/score';
import { localePrefix, navHref, type Locale } from '@/lib/i18n';
import { ReadFailedDesk } from '@/components/press/ReadFailedDesk';
import {
  governmentStats,
  houseMatchedVotes,
  knessetRoster,
} from '@/server/read/government';
import { subjectOf } from '@/server/read/subject';
import type { GovOffice, KnessetMember } from '@sync/shared/contracts';

// The roster changes on reshuffles and the record on sitting days; five
// minutes matches the municipal profiles and the desks.
export const revalidate = 300;

interface PageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = GOV_COPY[locale];
  return { title: t.metaTitle, description: t.metaDescription };
}

/** Offices that make someone a member of the government rather than the house. */
const CABINET_OFFICES = new Set<GovOffice>([
  'pm',
  'alternate_pm',
  'deputy_pm',
  'minister',
  'deputy_minister',
]);

/**
 * Which axes a member's overall score actually rests on, in words.
 *
 * Today most of the roster scores on attendance alone - the chamber's record
 * is mirrored but no citizen has voted on a national item yet - and a bare
 * "+100" beside a politician's name reads as a verdict on how well they
 * represent their voters. The card says what was measured.
 */
function basisOf(member: KnessetMember, t: GovernmentCopy): string {
  const { roster } = t;
  const names = {
    alignment: roster.basisAlignment,
    participation: roster.basisParticipation,
    trust: roster.basisTrust,
  } as const;
  const basis = overallBasisOf(memberAxesOf(member.scores, t));
  return basis.length === 0
    ? roster.basisNone
    : `${roster.basisPrefix} ${basis.map((axis) => names[axis.key]).join(' · ')}`;
}

/** "Minister · Justice", or just the office when it carries no portfolio. */
function officeLineOf(
  member: KnessetMember,
  officeNames: Record<GovOffice, string>
): string {
  const top =
    member.positions.find((position) => position.office === member.topOffice) ??
    member.positions[0];
  const name = officeNames[member.topOffice];
  return top?.portfolio ? `${name} · ${top.portfolio}` : name;
}

/**
 * The roster's sheet takes whichever composition its neighbour above does not
 * (docs/SITE_BENTO.md §2): `column` after the cabinet's `notch`, `notch`
 * straight after the evidence's `column` when there is no cabinet. Its four
 * regions map one to one between the two.
 */
const ROSTER_SHEET = {
  column: { title: 'head', board: 'strip', closing: 'foot', plate: 'tall' },
  notch: { title: 'a', board: 'slab', plate: 'b', closing: 'c' },
} as const satisfies Partial<Record<Composition, Record<string, string>>>;

/**
 * The house's own page (docs/SITE_BENTO.md §5, Civic): the Knesset as one
 * institution on the civic scale, then its figures, the four axes of the
 * index, the evidence item by item, the cabinet and the whole roster.
 */
export default async function GovernmentPage({ params }: PageProps) {
  const { locale } = await params;
  const t = GOV_COPY[locale];

  const [statsRead, rosterRead, matchedRead] = await Promise.all([
    governmentStats(),
    knessetRoster(),
    houseMatchedVotes(12),
  ]);
  // The house and its members are what this page is about: a failed read of
  // either keeps the last good print (`subjectOf`), never an empty house.
  const house = subjectOf(Result.combine([statsRead, rosterRead]));
  if (house === null) return <ReadFailedDesk />;
  const [stats, roster] = house;
  // The roll-call evidence is one panel of it: a failure there prints as one.
  const matched = matchedRead.unwrapOr(null);

  const numberFormat = (value: number) => value.toLocaleString(t.dateLocale);
  const term = stats?.knessetNum ?? null;
  const overall = stats?.overallScore ?? null;

  const cabinet = roster.filter((member) => CABINET_OFFICES.has(member.topOffice));
  const memberHref = (slug: string) =>
    `${localePrefix(locale)}/government/${encodeURIComponent(slug)}`;

  const entries: RosterEntry[] = roster.map((member) => ({
    slug: member.slug,
    fullName: member.fullName,
    factionName: member.factionName,
    officeLine: officeLineOf(member, t.officeNames),
    overallScore: member.scores.overallScore,
    basis: basisOf(member, t),
    href: memberHref(member.slug),
  }));

  const matchedEvidence =
    stats && stats.matchedItems > 0
      ? t.evidenceMatched(stats.agreedItems, stats.matchedItems)
      : t.unmeasured;

  const figure = (value: number | null | undefined) => (
    <Figure value={value ?? null} locale={locale} withheld={t.unmeasured} />
  );

  const rosterAreas = ROSTER_SHEET[cabinet.length > 0 ? 'column' : 'notch'];

  return (
    <BentoMain page="government">
      {/* ---- Opening: the house, its plate, its overall score ------------- */}
      <Sheet composition="triptych" height="opening" label={t.houseName}>
        <Tile area="lead" kind="bare" className={styles.lead}>
          <nav className={styles.crumbs} aria-label={t.crumbGovernment}>
            <Mark n={1} />
            <a href={localePrefix(locale) || '/'}>{t.crumbHome}</a>
            <span aria-hidden>/</span>
            <span aria-current="page">{t.crumbGovernment}</span>
          </nav>
          <div className={styles.leadBody}>
            <Mark n={2} />
            <Kicker>{t.kicker}</Kicker>
            <Display>{t.houseName}</Display>
            <Lede>{t.standfirst}</Lede>
          </div>
          <div className={styles.ctas}>
            <Mark n={3} />
            <Cta href="#roster">{t.membersCta}</Cta>
            <Cta href={navHref(locale, 'knesset')} tone="secondary" onward>
              {t.deskCta}
            </Cta>
          </div>
        </Tile>

        <PlateTile area="hero" plate={plateOf(locale, 'knesset')} mark={4}>
          <Notch corner="top-center" mark={5}>
            <Tag dot>{term !== null ? t.term(term) : t.termUnknown}</Tag>
          </Notch>
        </PlateTile>

        <Tile area="side" kind="ink" mark={6} className={styles.plate} labelledBy="gov-plate">
          <Kicker id="gov-plate">{t.plateLabel}</Kicker>
          {/* The overall score rests on the two axes that measure the house
              (the index's own note); the plate says which, and where each stands. */}
          <dl className={styles.plateAxes}>
            {[
              { label: t.scoreRepresentation, score: stats?.representationScore ?? null },
              { label: t.scoreTrust, score: stats?.trustScore ?? null },
            ].map(({ label, score }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd data-band={scoreBand(score)}>
                  {score === null ? t.unmeasured : formatScore(score)}
                </dd>
              </div>
            ))}
          </dl>
          <div className={styles.plateBody}>
            <BigFigure className={styles.plateValue}>
              {overall === null ? figure(null) : formatScore(overall)}
            </BigFigure>
            <ScoreTrack score={overall} scaleMin={t.scaleMin} scaleMax={t.scaleMax} />
            <Lede>
              {stats && stats.matchedItems > 0
                ? t.plateEvidence(stats.matchedItems)
                : t.plateUnmeasured}
            </Lede>
          </div>
        </Tile>
      </Sheet>

      {/* ---- The house in figures ---------------------------------------- */}
      <Sheet composition="mosaic" label={t.railTitle}>
        <Tile area="head" kind="bare" mark={1} className={styles.head}>
          <Kicker>{t.kicker}</Kicker>
          <Title>{t.railTitle}</Title>
        </Tile>
        <FigureTile area="a" mark={2} label={t.railMembers} figure={figure(stats?.members)} note={t.railMembersNote} />
        <FigureTile area="b" mark={3} label={t.railFactions} figure={figure(stats?.factions)} note={t.railFactionsNote} />
        <FigureTile area="c" mark={4} label={t.railClosed} figure={figure(stats?.decidedTopics)} note={t.railClosedNote} />
        <FigureTile area="d" mark={5} label={t.railBallots} figure={figure(stats?.ballotsCounted)} note={t.railBallotsNote} />
        <FigureTile
          area="e"
          mark={6}
          label={t.railCitizens}
          figure={figure(stats?.platformUsers)}
          note={t.railCitizensPlatformNote}
        />
        <FigureTile
          area="f"
          mark={7}
          label={t.railActive}
          figure={figure(stats?.activeParticipants)}
          note={t.railActiveNote}
        />
        <FigureTile
          area="tall"
          mark={8}
          kind="spot"
          label={t.railOpen}
          figure={figure(stats?.openTopics)}
          note={t.railOpenNote}
        />
      </Sheet>

      {/* ---- The civic index ---------------------------------------------- */}
      <Sheet composition="ribbon" label={t.indexTitle}>
        <Tile area="head" kind="bare" mark={1} className={styles.head}>
          <Title>{t.indexTitle}</Title>
          <Lede>{t.indexNote}</Lede>
        </Tile>
        <PlateTile area="media" plate={plateOf(locale, 'council')} mark={2} className={styles.ribbonPlate} />
        <Tile area="ctrl" mark={3}>
          <ScoreMeter
            label={t.scoreRepresentation}
            score={stats?.representationScore ?? null}
            evidence={matchedEvidence}
            method={t.methodRepresentation}
            scaleMin={t.scaleMin}
            scaleMax={t.scaleMax}
          />
        </Tile>
        <Tile area="note" mark={4}>
          <ScoreMeter
            label={t.scoreTrust}
            score={stats?.trustScore ?? null}
            evidence={stats === null || stats.trustScore === null ? t.unmeasured : t.reviews.average}
            method={t.methodTrust}
            scaleMin={t.scaleMin}
            scaleMax={t.scaleMax}
          />
        </Tile>
        <Tile area="wide" mark={5} className={styles.context}>
          <Kicker>{t.contextKicker}</Kicker>
          <div className={styles.contextPair}>
            <ScoreMeter
              label={t.scoreEngagement}
              score={stats?.engagementScore ?? null}
              evidence={
                stats === null
                  ? t.unmeasured
                  : t.railCitizensNote(numberFormat(stats.activeParticipants))
              }
              method={t.methodEngagement}
              scaleMin={t.scaleMin}
              scaleMax={t.scaleMax}
            />
            <ScoreMeter
              label={t.scoreAgreement}
              score={stats?.cooperationScore ?? null}
              evidence={
                stats === null
                  ? t.unmeasured
                  : `${numberFormat(stats.openTopics + stats.decidedTopics)} ${t.railOpen.toLowerCase()}`
              }
              method={t.methodAgreement}
              scaleMin={t.scaleMin}
              scaleMax={t.scaleMax}
            />
          </div>
        </Tile>
      </Sheet>

      {/* ---- The chamber against the public ------------------------------- */}
      <Sheet composition="column" label={t.matchedTitle}>
        <Tile area="head" kind="bare" mark={1} className={styles.head}>
          <Title>{t.matchedTitle}</Title>
          <Lede>{t.matchedNote}</Lede>
        </Tile>
        <Tile area="strip" mark={2} className={styles.board}>
          {matched === null ? (
            <p className={styles.empty} role="alert">
              {BENTO_COPY[locale].unreadable}
            </p>
          ) : matched.length > 0 ? (
            <MatchedVoteList votes={matched} locale={locale} t={t} />
          ) : (
            <div className={styles.empty}>
              <Tag>{EM_DASH}</Tag>
              <TitleSm>{t.matchedEmptyTitle}</TitleSm>
              <Lede>{t.matchedEmptyBody}</Lede>
            </div>
          )}
        </Tile>
        <Tile area="foot" mark={3} className={styles.footFigure}>
          <BigFigure className={styles.figureValue}>{figure(stats?.matchedItems)}</BigFigure>
          <div className={styles.footFigureText}>
            <Kicker>{t.matchedCountLabel}</Kicker>
            <Lede>{matchedEvidence}</Lede>
          </div>
        </Tile>
        <PlateTile area="tall" plate={plateOf(locale, 'decision')} mark={4} />
      </Sheet>

      {/* ---- The cabinet -------------------------------------------------- */}
      {cabinet.length > 0 ? (
        <Sheet composition="notch" label={t.cabinetTitle}>
          <Tile area="a" kind="bare" mark={1} className={styles.head}>
            <Title>{t.cabinetTitle}</Title>
            <Lede>{t.cabinetNote}</Lede>
          </Tile>
          <Tile area="slab" mark={2} className={styles.board}>
            <ul className={styles.cabinet}>
              {cabinet.map((member) => (
                <li key={member.slug}>
                  <a className={styles.member} href={memberHref(member.slug)}>
                    <span className={styles.memberHead}>
                      <span className={styles.memberName}>{member.fullName}</span>
                      <b
                        className={styles.memberScore}
                        data-band={scoreBand(member.scores.overallScore)}
                      >
                        {formatScore(member.scores.overallScore)}
                      </b>
                    </span>
                    <span className={styles.memberLine}>
                      {officeLineOf(member, t.officeNames)}
                    </span>
                    <span className={styles.memberFaction}>
                      {member.factionName ?? EM_DASH}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </Tile>
          <PlateTile area="b" plate={plateOf(locale, 'knesset')} mark={3} />
          <FigureTile
            area="c"
            mark={4}
            label={t.cabinetCountLabel}
            figure={<Figure value={cabinet.length} locale={locale} withheld={t.unmeasured} />}
          >
            <Cta href="#roster" tone="secondary">
              {t.membersCta}
            </Cta>
          </FigureTile>
        </Sheet>
      ) : null}

      {/* ---- The roster, and the ask -------------------------------------- */}
      <Sheet
        composition={cabinet.length > 0 ? 'column' : 'notch'}
        label={t.rosterTitle}
        id="roster"
      >
        <Tile area={rosterAreas.title} kind="bare" mark={1} className={styles.head}>
          <Title>{t.rosterTitle}</Title>
          <Lede>{t.rosterNote}</Lede>
        </Tile>
        <Tile area={rosterAreas.board} mark={2} className={styles.board}>
          {entries.length > 0 ? (
            <RosterBoard members={entries} copy={t.roster} />
          ) : (
            <div className={styles.empty}>
              <TitleSm>{t.rosterEmptyTitle}</TitleSm>
              <Lede>{t.rosterEmptyBody}</Lede>
            </div>
          )}
        </Tile>
        <Tile area={rosterAreas.closing} kind="ink" mark={3} className={styles.closing}>
          <Title>{t.closingTitle}</Title>
          <Lede>{t.closingBody}</Lede>
          <Cta href={navHref(locale, 'knesset')} tone="secondary" onward>
            {t.deskCta}
          </Cta>
        </Tile>
        <PlateTile area={rosterAreas.plate} plate={plateOf(locale, 'square')} mark={4} />
      </Sheet>
    </BentoMain>
  );
}
