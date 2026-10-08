import type { Metadata } from 'next';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CIVIC_TIME_ZONE } from '@sync/shared';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Figure } from '@/components/press/bento/parts';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { GOV_COPY } from '@/components/press/government/copy';
import { FigureTile, ScoreTrack } from '@/components/press/government/GovTiles';
import { plateOf } from '@/components/press/government/plates';
import { MatchedVoteList } from '@/components/press/government/MatchedVoteList';
import { ReviewPanel } from '@/components/press/government/ReviewPanel';
import { ScoreMeter } from '@/components/press/government/ScoreMeter';
import styles from '@/components/press/government/Government.module.css';
import { formatScore } from '@/lib/civic/score';
import { localePrefix, navHref, type Locale } from '@/lib/i18n';
import { getSessionFromCookies } from '@/services/auth/session';
import { ReadFailedDesk } from '@/components/press/ReadFailedDesk';
import {
  knessetMemberBySlug,
  memberMatchedVotes,
  memberReviews,
} from '@/server/read/government';
import { subjectOf } from '@/server/read/subject';

// Same window as the house's own page: a member's score moves when a roll
// call lands or a citizen rates them, neither of which is per-request live.
export const revalidate = 300;

interface PageProps {
  params: Promise<{ locale: Locale; slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = GOV_COPY[locale];
  // A roster that could not be read names no one: the page itself answers
  // that failure (`subjectOf`), and the metadata claims nothing it did not read.
  return (await knessetMemberBySlug(decodeURIComponent(slug))).match(
    (member): Metadata => ({
      title: t.memberMetaTitle(member.fullName),
      description: t.memberMetaDescription(member.fullName),
    }),
    (error): Metadata => (error.kind === 'NOT_FOUND' ? { title: t.memberNotFound } : {})
  );
}

/**
 * One elected member (docs/SITE_BENTO.md §5, Civic): their name over the
 * Knesset plate with the overall score beside it, then the three axes and
 * the figures they rest on, the evidence item by item, and what citizens say.
 */
export default async function KnessetMemberPage({ params }: PageProps) {
  const { locale, slug } = await params;
  const t = GOV_COPY[locale];

  // Not found only when the roster was read and names no one by this slug.
  const member = subjectOf(await knessetMemberBySlug(decodeURIComponent(slug)));
  if (member === null) return <ReadFailedDesk />;

  /* The session decides one thing only: whether the review panel opens with a
     form or with an invitation to sign in, and which row is marked as the
     reader's own. Everything else on this page is public. */
  const session = await getSessionFromCookies();

  // The evidence and the reviews are panels of the page: a failed read prints
  // as one in its panel (`null`), never as no evidence or no reviews.
  const [votesRead, reviewsRead] = await Promise.all([
    memberMatchedVotes(member.personId),
    memberReviews(member.personId, session?.userId ?? null),
  ]);
  const votes = votesRead.unwrapOr(null);
  const reviews = reviewsRead.unwrapOr(null);

  const { scores } = member;
  const rosterHref = `${localePrefix(locale)}/government`;

  const dateFormat = new Intl.DateTimeFormat(t.dateLocale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: CIVIC_TIME_ZONE,
  });

  const count = (value: number | null) => (
    <Figure value={value} locale={locale} withheld={t.unmeasured} />
  );

  return (
    <BentoMain page="government-member">
      {/* ---- Opening: the name over the plate, the score beside it --------- */}
      <Sheet composition="notch" height="opening" label={member.fullName}>
        <PlateTile area="slab" plate={plateOf(locale, 'knesset')} mark={1}>
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{t.memberKicker}</Tag>
            <Display className={styles.memberDisplay}>{member.fullName}</Display>
          </Notch>
        </PlateTile>

        <Tile area="a" kind="ink" mark={3} className={styles.plate} labelledBy="member-plate">
          <Kicker id="member-plate">{t.plateLabel}</Kicker>
          <div className={styles.plateBody}>
            <BigFigure className={styles.plateValue}>
              {scores.overallScore === null ? count(null) : formatScore(scores.overallScore)}
            </BigFigure>
            <ScoreTrack score={scores.overallScore} scaleMin={t.scaleMin} scaleMax={t.scaleMax} />
            <Lede>
              {scores.overallScore === null
                ? t.plateUnmeasured
                : t.memberEvidenceAlignment(scores.matchedVotes)}
            </Lede>
          </div>
        </Tile>

        <Tile area="b" mark={4} className={styles.offices}>
          {/* Offices, highest standing first. The top one prints in ink: a
              minister who is also on three committees is a minister first. */}
          <ul className={styles.officeList}>
            {member.factionName ? (
              <li>
                <Tag dot>{member.factionName}</Tag>
              </li>
            ) : null}
            {member.positions.map((position, index) => (
              <li
                key={`${position.office}-${position.title}-${position.portfolio ?? index}`}
                className={styles.office}
                data-top={index === 0 ? '' : undefined}
              >
                {t.officeNames[position.office]}
                {position.portfolio ? (
                  <span className={styles.officePortfolio}>{position.portfolio}</span>
                ) : null}
              </li>
            ))}
          </ul>
          <Lede>{t.memberStandfirst(member.fullName)}</Lede>
        </Tile>

        <Tile area="c" mark={5} className={styles.source}>
          <nav className={styles.crumbs} aria-label={t.crumbGovernment}>
            <a href={localePrefix(locale) || '/'}>{t.crumbHome}</a>
            <span aria-hidden>/</span>
            <a href={rosterHref}>{t.crumbGovernment}</a>
            <span aria-hidden>/</span>
            <span aria-current="page">{member.fullName}</span>
          </nav>
          <p className={styles.sourceLine}>
            {t.sourceLine(member.source.name, dateFormat.format(new Date(member.source.asOf)))}
          </p>
          <Cta href={rosterHref} tone="secondary">
            {t.backToRoster}
          </Cta>
        </Tile>
      </Sheet>

      {/* ---- The three axes, and the figures they rest on ------------------ */}
      <Sheet composition="mosaic" label={t.indexTitle}>
        <Tile area="head" kind="bare" mark={1} className={styles.head}>
          <Title>{t.indexTitle}</Title>
          <Lede>{t.indexNote}</Lede>
        </Tile>
        <Tile area="a" mark={2}>
          <ScoreMeter
            label={t.memberScoreAlignment}
            score={scores.alignmentScore}
            evidence={
              scores.matchedVotes === 0
                ? t.unmeasured
                : t.memberEvidenceAlignment(scores.matchedVotes)
            }
            method={t.memberMethodAlignment}
            scaleMin={t.scaleMin}
            scaleMax={t.scaleMax}
          />
        </Tile>
        <Tile area="b" mark={3}>
          <ScoreMeter
            label={t.memberScoreParticipation}
            score={scores.participationScore}
            evidence={
              scores.rollCalls === 0
                ? t.unmeasured
                : t.memberEvidenceParticipation(scores.recordedVotes, scores.rollCalls)
            }
            method={t.memberMethodParticipation}
            scaleMin={t.scaleMin}
            scaleMax={t.scaleMax}
          />
        </Tile>
        <Tile area="c" mark={4}>
          <ScoreMeter
            label={t.memberScoreTrust}
            score={scores.trustScore}
            evidence={
              scores.reviewCount === 0 ? t.unmeasured : t.memberEvidenceTrust(scores.reviewCount)
            }
            method={t.memberMethodTrust}
            scaleMin={t.scaleMin}
            scaleMax={t.scaleMax}
          />
        </Tile>
        <FigureTile
          area="d"
          mark={5}
          label={t.railMatched}
          figure={count(scores.matchedVotes)}
          note={t.railMatchedNote}
        />
        <FigureTile
          area="e"
          mark={6}
          label={t.railRecorded}
          figure={count(scores.recordedVotes)}
          note={t.railRecordedNote}
        />
        <FigureTile
          area="f"
          mark={7}
          label={t.railRating}
          figure={
            scores.ratingAverage === null ? (
              count(null)
            ) : (
              <>
                {count(Math.round(scores.ratingAverage * 10) / 10)}
                <span className={styles.figureUnit}> / 5</span>
              </>
            )
          }
          note={t.railRatingNote(scores.reviewCount)}
        />
        <PlateTile area="tall" plate={plateOf(locale, 'decision')} mark={8}>
          {member.knessetNum !== null ? (
            <Notch corner="top-start" mark={9} label={t.railTermNote}>
              <Tag>{t.term(member.knessetNum)}</Tag>
            </Notch>
          ) : null}
        </PlateTile>
      </Sheet>

      {/* ---- The evidence ------------------------------------------------- */}
      <Sheet composition="column" label={t.memberVotesTitle}>
        <Tile area="head" kind="bare" mark={1} className={styles.head}>
          <Title>{t.memberVotesTitle}</Title>
          <Lede>{t.memberVotesNote}</Lede>
        </Tile>
        <Tile area="strip" mark={2} className={styles.board}>
          {votes === null ? (
            <p className={styles.empty} role="alert">
              {BENTO_COPY[locale].unreadable}
            </p>
          ) : votes.length > 0 ? (
            <MatchedVoteList votes={votes} locale={locale} t={t} withMemberStance />
          ) : (
            <div className={styles.empty}>
              <TitleSm>{t.memberVotesEmptyTitle}</TitleSm>
              <Lede>{t.memberVotesEmptyBody}</Lede>
            </div>
          )}
        </Tile>
        <Tile area="foot" mark={3} className={styles.footAsk}>
          <Lede>{t.closingBody}</Lede>
          <Cta href={navHref(locale, 'knesset')} tone="secondary" onward>
            {t.deskCta}
          </Cta>
        </Tile>
        <PlateTile area="tall" plate={plateOf(locale, 'square')} mark={4} />
      </Sheet>

      {/* ---- Citizen reviews ---------------------------------------------- */}
      <Sheet composition="triptych" label={t.reviews.title}>
        <Tile area="lead" kind="bare" mark={1} className={styles.head}>
          <Title>{t.reviews.title}</Title>
          <Lede>{t.reviews.note}</Lede>
        </Tile>
        <Tile area="hero" mark={2} className={styles.reviews}>
          {reviews === null ? (
            <p className={styles.empty} role="alert">
              {BENTO_COPY[locale].unreadable}
            </p>
          ) : (
            <ReviewPanel
              slug={member.slug}
              initialReviews={reviews.reviews}
              initialCount={reviews.reviewCount}
              initialAverage={reviews.ratingAverage}
              signedIn={session !== null}
              signInHref={`${localePrefix(locale)}/sign-in`}
              dateLocale={t.dateLocale}
              copy={t.reviews}
            />
          )}
        </Tile>
        <Tile area="side" kind="ink" mark={3} className={styles.closing}>
          <Title>{t.closingTitle}</Title>
          <Cta href={rosterHref} tone="secondary" onward>
            {t.backToRoster}
          </Cta>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
