'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { CIVIC_TIME_ZONE } from '@sync/shared';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { tallyOf, type TallyOption } from '@sync/civic/living-consensus/tally';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { VOTE_DETAIL_COPY, type VoteDetailCopy } from '@sync/civic/press/ActVote.copy';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { useReducedMotion } from '@/hooks';
import { useHeld } from '@/hooks/useLivePause';
import { useLiveTallies } from '@/hooks/useLiveTallies';
import { useVotePresence } from '@/hooks/useVotePresence';
import { useVoteBreakdown } from '@/hooks/useVoteBreakdown';
import { NewsButton } from '@/components/press/NewsButton';
import { CertificateCard, type Certificate } from '@/components/certificate/CertificateCard';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { TALLY_STILL, TALLY_TRAVEL, TallyBar } from '@/components/press/bento/TallyBar';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Action, BigFigure, Cta, Kicker, Lede, Tag, Title } from '@/components/press/bento/type';
import { FlowLoading } from '@/components/press/act/ActTiles';
import { ParticipationFlow, type FlowOption } from './flow/ParticipationFlow';
import { BreakdownSheet } from './breakdown/BreakdownSheet';
import type { Locale } from '@/lib/i18n';
import { localePrefix } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import styles from './page.module.css';

interface VoteOption {
  id: string;
  text: string;
  votes: number;
  /** When the option was written; the tally's authoring order reads it. */
  createdAt: string;
}

interface KnessetContext {
  knessetNum: number | null;
  sessionNumber: number | null;
  sessionDate: string | null;
  ordinal: number | null;
  itemType: string | null;
  isDiscussion: boolean;
  /** AI summary of the attached official document (bill / proposal text). */
  summary?: string | null;
  /** fs.knesset.gov.il link to the original document. */
  docUrl?: string | null;
  /** Document class, e.g. 'הצעת חוק לקריאה הראשונה'. */
  docGroup?: string | null;
}

interface Vote {
  id: string;
  title: string;
  description: string;
  municipality: string;
  status: 'active' | 'ended' | 'pending';
  options: VoteOption[];
  startDate: string;
  endDate: string;
  participantCount: number;
  creator: {
    name: string;
  };
  /** Present on Knesset-agenda votes - plenum background for the fact sheet. */
  knesset?: KnessetContext;
  /** Duotone plate from the art job; null until the vote has been plated. */
  artUrl?: string | null;
  /** The last reopening after a close (docs/LIVE_TALLY.md §7); null when never reopened. */
  reopenedAt: string | null;
}

const tallyOptionOf = (option: VoteOption): TallyOption => ({
  id: option.id,
  label: option.text,
  votes: option.votes,
  createdAt: option.createdAt,
});

/**
 * Headline length past which the masthead drops a display step.
 *
 * Roughly a full line of Hebrew at the large size in the article column. Set
 * from the copy rather than measured, because measuring means a layout pass
 * after paint, which is a visible reflow of the largest type on the page.
 */
const LONG_TITLE_CHARS = 42;

function formatDate(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('he-IL', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    timeZone: CIVIC_TIME_ZONE,
  }).format(date);
}

function getTimeRemaining(endDate: string, t: VoteDetailCopy, now: number): string {
  const diff = new Date(endDate).getTime() - now;

  if (diff <= 0) return t.timeEnded;

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

  if (days > 0) return `${days} ${t.daysUnit}`;
  return `${hours} ${t.hoursUnit}`;
}

export default function VoteDetailPage() {
  const params = useParams();
  const router = useRouter();
  const reduced = useReducedMotion();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  const t = VOTE_DETAIL_COPY[locale];
  const [vote, setVote] = useState<Vote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [myCert, setMyCert] = useState<Certificate | null>(null);

  const fetchVote = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/votes/${params.id}`);
      if (response.ok) {
        const data = await response.json();
        // Contract shape: { vote: { ..., options: [{label/voteCount + text/votes
        // aliases}], userVote?: optionId } } - normalize defensively so a
        // missing alias can never crash the render again.
        const raw = data.vote ?? data;
        setVote({
          ...raw,
          options: (raw.options ?? []).map(
            (o: {
              id: string;
              text?: string;
              label?: string;
              votes?: number;
              voteCount?: number;
              createdAt?: string;
            }) => ({
              id: o.id,
              text: o.text ?? o.label ?? '',
              votes: o.votes ?? o.voteCount ?? 0,
              createdAt: o.createdAt ?? '',
            })
          ),
          creator: raw.creator ?? { name: '' },
          reopenedAt: raw.reopenedAt ?? null,
        });
        // Check if user already voted (contract: userVote is the option id)
        const priorOption =
          typeof raw.userVote === 'string' ? raw.userVote : raw.userVote?.optionId;
        if (priorOption) {
          setHasVoted(true);
          setSelectedOption(priorOption);
        }
      } else if (response.status === 404) {
        setError(t.notFound);
        setVote(null);
      } else {
        setError(t.loadError);
        setVote(null);
      }
    } catch {
      setError(t.loadErrorNetwork);
      setVote(null);
    } finally {
      setLoading(false);
    }
  }, [params.id, t]);

  useEffect(() => {
    fetchVote();
  }, [fetchVote]);

  // Handle payment success redirect - must be before early returns
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get('payment') === 'success') {
      setHasVoted(true);
      // Clean up URL
      router.replace(`/votes/${params.id}`);
      // Refresh vote data
      fetchVote();
    }
  }, [params.id, router, fetchVote]);

  // Once the vote has ended, surface the signed-in user's certificate for it
  // (auto-issued on resolution; 401/none simply renders nothing).
  useEffect(() => {
    if (!vote || vote.status === 'active') return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/user/nfts');
        if (!res.ok) return;
        const data = await res.json();
        const match = ((data.nfts || []) as Certificate[]).find(
          (n) => n.voteId === vote.id
        );
        if (!cancelled && match) setMyCert(match);
      } catch {
        // No certificate to show.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vote]);

  // The live tally (docs/LIVE_TALLY.md §6): while the vote is open its counts
  // move as ballots land, for every reader, and the pages open on it are
  // counted. A vote whose option set changes is read again.
  const voteId = vote?.id ?? null;
  const open = vote?.status === 'active';
  const liveIds = useMemo(() => (voteId && open ? [voteId] : []), [voteId, open]);
  const live = useLiveTallies(liveIds, { onMembership: fetchVote });
  const viewing = useVotePresence(voteId);
  const tally = useMemo(
    () => tallyOf((vote?.options ?? []).map(tallyOptionOf), live.counts),
    [vote?.options, live.counts]
  );
  // While the reader pauses what is live, the page prints one held frame: the
  // tally, its viewers, the connection's word and the clock, so a re-read that
  // lands after the pause moves nothing either (useLivePause).
  const frame = useHeld(
    { tally, viewing, reconnecting: live.status === 'reconnecting', now: Date.now() },
    voteId
  );
  const lt = LIVE_TALLY_COPY[locale];
  // The breakdown (docs/LIVE_TALLY.md §4.4), over the options as the page
  // read them; a new option set reads it again.
  const breakdownOptions = useMemo(() => (vote?.options ?? []).map(tallyOptionOf), [vote?.options]);
  const breakdown = useVoteBreakdown(voteId, breakdownOptions.map((option) => option.id).join(','));

  if (loading) {
    return <FlowLoading page="votes-id" label={t.loading} plate={BENTO_COPY[locale].slab} />;
  }

  if (!vote || error) {
    return (
      <BentoMain page="votes-id">
        <Sheet composition="split" label={error || t.notFound}>
          <Tile area="slab" kind="paper" mark={1} className={styles.desk}>
            <Tag dot>{t.proposalKicker}</Tag>
            <Title as="h1">{error || t.notFound}</Title>
            <Lede>{t.errorLead}</Lede>
            <div className={act.actions}>
              <NewsButton variant="red" size="lg" onClick={() => router.push(`${localePrefix(locale)}/votes`)}>
                {t.backToVotes}
              </NewsButton>
            </div>
          </Tile>
          <PlateTile area="a" plate={BENTO_COPY[locale].rail} mark={2} className={act.plate} />
          <Tile area="text" kind="paper" mark={3}>
            <Kicker>{t.missingKicker}</Kicker>
            <Lede>{t.missingLead}</Lede>
          </Tile>
          <Tile area="b" kind="ink" mark={4} className={styles.door}>
            <Kicker>{t.archiveKicker}</Kicker>
            <Cta href={`${localePrefix(locale)}/votes/archive`} tone="secondary" onward>
              {t.archiveCta}
            </Cta>
          </Tile>
        </Sheet>
      </BentoMain>
    );
  }

  const totalVotes = frame.tally.total;
  const timeRemaining = getTimeRemaining(vote.endDate, t, frame.now);
  const isActive = vote.status === 'active';
  const flowOptions: FlowOption[] = frame.tally.segments.map((segment) => ({
    id: segment.id,
    text: segment.label,
    votes: segment.votes,
    share: segment.share,
    percent: segment.percent,
  }));
  const showFlow = isActive && !hasVoted;
  const showResults = hasVoted || !isActive;

  const handleShare = async () => {
    if (typeof window === 'undefined' || !vote) return;

    const shareUrl = window.location.href;
    const shareData = {
      title: vote.title,
      text: vote.title,
      url: shareUrl,
    };

    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share(shareData);
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        alert(t.linkCopied);
      }
    } catch (err) {
      // Ignore user-cancelled share dialogs
      if (err instanceof DOMException && err.name === 'AbortError') return;
      console.error('Share error:', err);
    }
  };

  /* Same rule as the ballot's stage: keep the visible end state unconditional,
     or the reduced-motion flip leaves the headline stuck at its hidden
     `initial`. */
  const titleAnim = {
    initial: reduced ? false : { opacity: 0, y: 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduced ? 0 : 0.4 },
  };

  const plate = BENTO_COPY[locale];
  const edition = isActive
    ? `${t.editionActivePrefix}${timeRemaining}${t.editionActiveSuffix}`
    : t.editionEnded;

  /*
   * The vote in bento (docs/SITE_BENTO.md §5): the question and the ballot in
   * the notch's slab, the count, the vote's plate and what it measures in the
   * rail; the proposal in a column; the Knesset background in a split.
   */
  return (
    <BentoMain page="votes-id">
      <Sheet composition="notch" label={vote.title}>
        <Tile area="slab" kind="paper" mark={1} className={styles.desk}>
          <div className={styles.topBar}>
            <button type="button" className={styles.back} onClick={() => router.back()}>
              <span aria-hidden>{t.backGlyph}</span>
              {t.back}
            </button>
            <span className={styles.edition}>
              <span className={styles.editionDot} data-status={vote.status} aria-hidden />
              {edition}
            </span>
          </div>

          <Kicker>
            {isActive ? t.liveKicker : null}
            <MunicipalityLink name={vote.municipality} locale={locale} className={styles.muniLink} />
          </Kicker>

          {/* Long headlines set smaller. Hebrew legal citations run to a
              dozen words, and one display size cannot serve both them and a
              four-word municipal topic. */}
          <motion.h1
            className={`${styles.question} ${vote.title.length > LONG_TITLE_CHARS ? styles.questionLong : ''}`}
            {...titleAnim}
          >
            {vote.title}
          </motion.h1>

          {/* Participation: the flow while the vote is open, results otherwise. */}
          {showFlow && (
            <ParticipationFlow
              voteId={String(params.id)}
              voteTitle={vote.title}
              options={flowOptions}
              initialOptionId={selectedOption}
              onComplete={(optionId: string) => {
                setSelectedOption(optionId);
                setHasVoted(true);
              }}
            />
          )}

          {showResults && (
            <section className={styles.results} aria-label={t.resultsAria}>
              <header className={styles.resultsHead}>
                <Kicker>{t.resultsKicker}</Kicker>
                <span className={styles.place}>
                  {totalVotes.toLocaleString('he-IL')} {t.verifiedVotes}
                </span>
              </header>

              <ul className={styles.options}>
                {frame.tally.segments.map((segment) => {
                  const isMine = hasVoted && selectedOption === segment.id;
                  return (
                    <li key={segment.id}>
                      <div className={`${styles.option} ${isMine ? styles.optionMine : ''}`}>
                        <span className={styles.optionTop}>
                          <span className={styles.mark} aria-hidden>
                            {isMine ? '■' : '□'}
                          </span>
                          <span className={styles.optionLabel}>{segment.label}</span>
                          <span className={styles.pct}>{segment.percent}%</span>
                        </span>
                        <span className={styles.track} aria-hidden>
                          {/* At its share on first paint; it moves only when a ballot
                              lands (docs/LIVE_TALLY.md §3). */}
                          <motion.span
                            className={`${styles.fill} ${isMine ? styles.fillMine : ''}`}
                            initial={false}
                            animate={{ width: `${segment.share * 100}%` }}
                            transition={reduced ? TALLY_STILL : TALLY_TRAVEL}
                          />
                        </span>
                        <span className={styles.optionCount}>
                          {segment.votes.toLocaleString('he-IL')} {t.votesUnit}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {hasVoted && (
                <div className={styles.voted}>
                  <span className={styles.votedGlyph} aria-hidden>✓</span>
                  {t.votedMessage}
                </div>
              )}

              <footer className={styles.resultsMeta}>
                <span>{t.metaVerified}</span>
                <span className={styles.sep} aria-hidden>■</span>
                <span>{t.metaOneVote}</span>
              </footer>

              {myCert && (
                <div className={styles.certBlock}>
                  <Kicker>{t.certKicker}</Kicker>
                  <CertificateCard cert={myCert} locale={locale} />
                </div>
              )}
            </section>
          )}
        </Tile>

        <Tile area="a" kind="ink" mark={2} className={styles.tally}>
          <Kicker>{t.tallyKicker}</Kicker>
          <div className={styles.figure}>
            <BigFigure>{totalVotes.toLocaleString('he-IL')}</BigFigure>
            <span className={styles.figureUnit}>{t.votesStat}</span>
          </div>
          {/* The split, live while the vote is open and final once it closes. */}
          <TallyBar
            tally={frame.tally}
            locale={locale}
            size="page"
            counts={false}
            closed={!isActive && vote.status !== 'pending'}
          />
          {frame.reconnecting ? (
            <p className={styles.liveNote} role="status">
              {lt.reconnecting}
            </p>
          ) : null}
          {frame.viewing ? (
            <p className={styles.liveNote}>{lt.viewing(countOf(frame.viewing, locale))}</p>
          ) : null}
          <dl className={styles.stats}>
            <div>
              <dt>{t.optionsStat}</dt>
              <dd>{vote.options.length}</dd>
            </div>
            <div>
              <dt>{t.remainingStat}</dt>
              <dd>{timeRemaining}</dd>
            </div>
          </dl>
        </Tile>

        {vote.artUrl ? (
          /* The vote's own duotone plate, as the desk tiles print it: a reader
             arriving from a tile should recognise the story. Plain <img> on
             purpose: a pre-optimized WebP out of storage, and next/image
             optimization is unverified on Workers. */
          <Tile area="b" kind="media" mark={3} className={styles.art}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={vote.artUrl} alt="" aria-hidden decoding="async" className={styles.artImg} />
            <Notch corner="bottom-start" mark={4}>
              <Tag dot>{vote.municipality}</Tag>
            </Notch>
          </Tile>
        ) : (
          <PlateTile area="b" plate={plate.slab} mark={3} className={act.plate}>
            <Notch corner="bottom-start" mark={4}>
              <Tag dot>{vote.municipality}</Tag>
            </Notch>
          </PlateTile>
        )}

        <Tile area="c" kind="paper" mark={5} as="section" label={t.contextAria}>
          <Kicker>{t.contextKicker}</Kicker>
          <Lede>{vote.knesset ? t.contextKnessetLead : t.contextLocalLead}</Lede>
        </Tile>
      </Sheet>

      <BreakdownSheet
        voteId={vote.id}
        state={breakdown}
        options={breakdownOptions}
        locale={locale}
      />

      <Sheet composition="column" label={t.proposalKicker}>
        <Tile area="head" kind="paper" mark={1} as="article" className={styles.story}>
          <Kicker>{t.proposalKicker}</Kicker>
          <p className={styles.description}>{vote.description}</p>
          <p className={styles.byline}>
            {vote.creator?.name ? (
              <>
                <span>
                  {t.by} {vote.creator.name}
                </span>
                <span className={styles.sep} aria-hidden>■</span>
              </>
            ) : null}
            <MunicipalityLink name={vote.municipality} locale={locale} className={styles.muniLink} />
          </p>
        </Tile>

        <Tile area="strip" kind="ink" mark={2}>
          <Kicker>{t.rulesKicker}</Kicker>
          <ul className={`${act.rows} ${styles.rules}`}>
            <li>
              <i className={act.dot} aria-hidden />
              {t.contextItem1}
            </li>
            <li>
              <i className={act.dot} aria-hidden />
              {t.contextItem2}
            </li>
            <li>
              <i className={act.dot} aria-hidden />
              {t.contextItem3}
            </li>
          </ul>
        </Tile>

        <Tile area="foot" kind="paper" mark={3} className={styles.dates}>
          <div>
            <Kicker>{t.datesKicker}</Kicker>
            <p className={styles.timeline}>
              <span>
                {t.openedOn} {formatDate(vote.startDate)}
              </span>
              {vote.reopenedAt ? (
                <>
                  <span className={styles.sep} aria-hidden>
                    ■
                  </span>
                  <span>{lt.reopenedOn(formatDate(vote.reopenedAt))}</span>
                </>
              ) : null}
              <span className={styles.sep} aria-hidden>■</span>
              <span>
                {isActive
                  ? `${t.closesOn} ${formatDate(vote.endDate)}`
                  : `${t.closedOn} ${formatDate(vote.endDate)}`}
              </span>
            </p>
          </div>
          <Action tone="secondary" onClick={handleShare}>
            <span aria-hidden>↗</span>
            {t.share}
          </Action>
        </Tile>

        <PlateTile area="tall" plate={plate.rail} mark={4} className={act.plateTall} />
      </Sheet>

      {/* Background: plenum context for Knesset votes. */}
      {vote.knesset ? (
        <Sheet composition="split" label={t.factSheetAria}>
          <Tile
            area="slab"
            kind="paper"
            mark={1}
            as="section"
            label={vote.knesset.summary ? t.docSummaryAria : t.factSheetAria}
            className={styles.story}
          >
            <Kicker>{vote.knesset.summary ? t.docSummaryKicker : t.factSheetKicker}</Kicker>
            {vote.knesset.summary ? (
              <p className={styles.docSummary}>{vote.knesset.summary}</p>
            ) : (
              <Title>{t.factSourceValue}</Title>
            )}
            <dl className={styles.facts}>
              <div className={styles.fact}>
                <dt>{t.factSource}</dt>
                <dd>{t.factSourceValue}</dd>
              </div>
              {vote.knesset.itemType ? (
                <div className={styles.fact}>
                  <dt>{t.factItemType}</dt>
                  <dd>
                    {vote.knesset.itemType}
                    {vote.knesset.isDiscussion ? t.discussionSuffix : ''}
                  </dd>
                </div>
              ) : null}
              {vote.knesset.knessetNum ? (
                <div className={styles.fact}>
                  <dt>{t.factKnesset}</dt>
                  <dd>
                    {t.knessetNumPrefix}
                    {vote.knesset.knessetNum}
                  </dd>
                </div>
              ) : null}
              {vote.knesset.sessionNumber ? (
                <div className={styles.fact}>
                  <dt>{t.factSession}</dt>
                  <dd>
                    {t.sessionNumPrefix}
                    {vote.knesset.sessionNumber}
                    {vote.knesset.sessionDate ? ` · ${formatDate(vote.knesset.sessionDate)}` : ''}
                  </dd>
                </div>
              ) : null}
              {vote.knesset.ordinal ? (
                <div className={styles.fact}>
                  <dt>{t.factOrdinal}</dt>
                  <dd>
                    {t.agendaItemPrefix}
                    {vote.knesset.ordinal}
                  </dd>
                </div>
              ) : null}
              {!vote.knesset.summary && vote.knesset.docUrl ? (
                <div className={styles.fact}>
                  <dt>{t.factDoc}</dt>
                  <dd>
                    <a
                      href={vote.knesset.docUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.factLink}
                    >
                      {vote.knesset.docGroup ?? t.docFallback} ↗
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
          </Tile>

          <PlateTile area="a" plate={plate.plates[0] ?? plate.rail} mark={2} className={act.plate} />

          <Tile area="text" kind="paper" mark={3} className={styles.docFoot}>
            <Kicker>{t.factDoc}</Kicker>
            {vote.knesset.summary ? (
              <>
                <p className={styles.docMeta}>
                  {vote.knesset.docGroup ? <span>{vote.knesset.docGroup}</span> : null}
                  {vote.knesset.docUrl ? (
                    <a
                      href={vote.knesset.docUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.factLink}
                    >
                      {t.docLink}
                    </a>
                  ) : null}
                </p>
                <p className={act.note}>{t.docSummaryNote}</p>
              </>
            ) : (
              <p className={act.note}>{vote.knesset.docGroup ?? t.factSourceValue}</p>
            )}
          </Tile>

          <Tile area="b" kind="ink" mark={4} className={styles.agenda}>
            <Kicker>{t.factSource}</Kicker>
            <p className={styles.agendaSource}>{t.factSourceValue}</p>
            <Link href={`${localePrefix(locale)}/knesset`} className={styles.factLink}>
              {t.agendaLink}
            </Link>
          </Tile>
        </Sheet>
      ) : null}
    </BentoMain>
  );
}
