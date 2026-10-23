'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import type { VotePhase } from '@sync/shared/contracts';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CIVIC_FEED_COPY } from '@sync/civic/press/CivicFeed.copy';
import { CIVIC_VOTES_INDEX_COPY } from '@sync/civic/press/CivicVotesIndex.copy';
import type { RecordState } from '@sync/civic/living-consensus/closed';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { Figure } from '@/components/press/bento/parts';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { RecordCard } from '@/components/press/bento/RecordCard';
import { BigFigure, Cta, ctaClass, Kicker, Lede, Tag } from '@/components/press/bento/type';
import { VoteWidget } from '@/components/press';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import { useLiveTallies } from '@/hooks/useLiveTallies';
import { hasLaunched } from '@/lib/launch';
import type { VoteFilter } from './types';
import { localePrefix, navHref, type Locale } from '@/lib/i18n';
import styles from './VotesList.module.css';

// Votes read per page: the first page, and each "Load more" after it.
const PAGE_SIZE = 6;

interface ListCopy {
  liveKicker: string;
  votesUnit: string;
  statusEnded: string;
  statusPending: string;
  daysUnit: string;
  hoursUnit: string;
  underHour: string;
  recordAwaiting: string;
  viewDetails: string;
  loadError: string;
  loadingAria: string;
  trustNote: string;
  loadMore: string;
  emptyKicker: string;
  emptyTitle: string;
  emptyTitleFor: (municipality: string) => string;
  emptyText: string;
  ctaLabel: string;
}

const COPY: Record<Locale, ListCopy> = {
  he: {
    liveKicker: 'הצבעה חיה',
    votesUnit: 'קולות',
    statusEnded: 'הסתיימה',
    statusPending: 'ממתינה',
    daysUnit: 'ימים',
    hoursUnit: 'שעות',
    underHour: 'פחות משעה',
    recordAwaiting: 'ממתינה לפתיחה',
    viewDetails: 'לפרטים ←',
    loadError: 'לא ניתן לטעון את ההצבעות כרגע. נסו לרענן את העמוד.',
    loadingAria: 'טוען הצבעות',
    trustNote:
      'הקול שלכם נרשם פעם אחת ומשויך לתושב מאומת. אי אפשר לשנות אותו בדיעבד.',
    loadMore: 'טענו עוד הצבעות',
    emptyKicker: 'נפתחים בקרוב בכל הארץ',
    emptyTitle: 'עוד אין הצבעות פתוחות.',
    emptyTitleFor: (municipality) => `עוד אין הצבעות פתוחות ב${municipality}.`,
    emptyText:
      'ההצבעה הראשונה נפתחת 04.08.26, בכל הארץ בבת אחת. הצטרפו לוואטסאפ לעדכון ביום הפתיחה.',
    ctaLabel: 'קבוצת המייסדים',
  },
  en: {
    liveKicker: 'Live vote',
    votesUnit: 'votes',
    statusEnded: 'Ended',
    statusPending: 'Pending',
    daysUnit: 'days',
    hoursUnit: 'hours',
    underHour: 'Under an hour',
    recordAwaiting: 'Awaiting opening',
    viewDetails: 'Details →',
    loadError: 'The votes cannot be loaded right now. Try refreshing the page.',
    loadingAria: 'Loading votes',
    trustNote:
      'Your vote is recorded once and tied to a verified resident. It cannot be changed after the fact.',
    loadMore: 'Load more votes',
    emptyKicker: 'Opening soon nationwide',
    emptyTitle: 'No open votes yet.',
    emptyTitleFor: (municipality) => `No open votes in ${municipality} yet.`,
    emptyText:
      'The first vote opens 04.08.26, nationwide at once. Join the WhatsApp group for an update on opening day.',
    ctaLabel: "Founders' group",
  },
};

// Vote types matching API response
interface VoteOption {
  id: string;
  label: string;
  description?: string;
  voteCount: number;
}

interface Vote {
  id: string;
  title: string;
  description: string;
  municipality: string;
  /** One of the public statuses (`PUBLIC_VOTE_STATUSES`). */
  status: string;
  participantCount: number;
  endDate: string;
  options: VoteOption[];
  /** Its state on the public record; null for a vote not yet on it (scheduled). */
  recordState?: RecordState | null;
}

function getTimeRemaining(endDate: string | Date, t: ListCopy): string {
  const now = new Date();
  const end = typeof endDate === 'string' ? new Date(endDate) : endDate;
  const diff = end.getTime() - now.getTime();

  if (diff < 0) return t.statusEnded;

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

  if (days > 0) return `${days} ${t.daysUnit}`;
  if (hours > 0) return `${hours} ${t.hoursUnit}`;
  return t.underHour;
}

/** Each filter as the phase the API reads (`VOTE_PHASES`); all reads every phase. */
const PHASE_OF: Readonly<Record<VoteFilter, VotePhase | undefined>> = {
  all: undefined,
  active: 'open',
  ended: 'closed',
  pending: 'scheduled',
};

/** One page of the record as the API reads it. */
interface VotesPage {
  readonly votes: Vote[];
  /** Every vote the edition and the filter match, across pages; null when the API sent none. */
  readonly total: number | null;
}

/**
 * One page's URL: the municipal record (Knesset-agenda topics belong on
 * /knesset, never here), the edition's town when one is chosen, the filter's
 * phase, and where the page starts.
 */
function pageUrl(municipality: string | null, filter: VoteFilter, offset: number): string {
  const query = new URLSearchParams({ scope: 'municipal', limit: String(PAGE_SIZE), offset: String(offset) });
  if (municipality) query.set('municipality', municipality);
  const phase = PHASE_OF[filter];
  if (phase) query.set('phase', phase);
  return `/api/votes?${query}`;
}

async function fetchPage(url: string, signal: AbortSignal): Promise<VotesPage> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`votes page: ${response.status}`);
  const data: { votes?: Vote[]; total?: unknown } = await response.json();
  return { votes: data.votes ?? [], total: typeof data.total === 'number' ? data.total : null };
}

/** `shown`, then whichever of `page` it does not already hold: a vote never prints twice. */
const appendUnseen = (shown: readonly Vote[], page: readonly Vote[]): Vote[] => {
  const seen = new Set(shown.map((vote) => vote.id));
  return [...shown, ...page.filter((vote) => !seen.has(vote.id))];
};

/** Maps an API vote's options into the press VoteWidget option shape (with pct). */
function toWidgetOptions(vote: Vote) {
  const options = vote.options ?? [];
  const total = options.reduce((sum, o) => sum + o.voteCount, 0);
  return options.map((o) => ({
    id: o.id,
    label: o.label,
    count: o.voteCount,
    pct: total > 0 ? Math.round((o.voteCount / total) * 100) : 0,
  }));
}

/**
 * A vote approved and waiting for its start: no tally, since nobody can have
 * answered it yet, only where it is, what it asks and how long until it ends.
 */
function ScheduledCard({ vote, locale }: { vote: Vote; locale: Locale }) {
  const t = COPY[locale];
  return (
    <article className={styles.record}>
      <header className={styles.recordHead}>
        <span className={styles.recordKicker}>{t.recordAwaiting}</span>
        <MunicipalityLink name={vote.municipality} locale={locale} className={styles.recordPlace} />
      </header>

      <h3 className={styles.recordTitle}>{vote.title}</h3>
      <p className={styles.recordDesc}>{vote.description}</p>

      <footer className={styles.recordFoot}>
        <span className={styles.recordMeta}>
          {t.statusPending} · {getTimeRemaining(vote.endDate, t)}
        </span>
        <Link href={`${localePrefix(locale)}/votes/${vote.id}`} className={styles.recordLink}>
          {t.viewDetails}
        </Link>
      </footer>
    </article>
  );
}

interface VotesListProps {
  filter: VoteFilter;
  /** Municipality desk to show, or null for the nationwide edition. */
  municipality: string | null;
  locale?: Locale;
}

export function VotesList({ filter, municipality, locale = 'he' }: VotesListProps) {
  const t = COPY[locale];
  const [votes, setVotes] = useState<Vote[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAppending, setIsAppending] = useState(false);
  const [appendFailed, setAppendFailed] = useState(false);
  // The one page being appended; a new edition or filter aborts it, so a page
  // read for another list never lands in this one.
  const appending = useRef<AbortController | null>(null);

  // Live tallies: Supabase Realtime updates on vote_options merge over the
  // fetched snapshot so bars tick without polling.
  const liveVoteIds = useMemo(() => votes.map((v) => v.id), [votes]);
  const { counts: liveTallies } = useLiveTallies(liveVoteIds);
  const liveVotes = useMemo(
    () =>
      votes.map((vote) => ({
        ...vote,
        options: (vote.options ?? []).map((option) => ({
          ...option,
          voteCount: liveTallies.get(option.id) ?? option.voteCount,
        })),
      })),
    [votes, liveTallies]
  );

  const hasMore = total !== null && votes.length < total;

  // The first page of the edition and filter; the count is the API's total
  // across every page, never the length of the page in hand.
  useEffect(() => {
    const controller = new AbortController();

    async function fetchFirstPage() {
      appending.current?.abort();
      appending.current = null;
      setIsAppending(false);
      setAppendFailed(false);
      setIsLoading(true);
      setError(null);
      try {
        const page = await fetchPage(pageUrl(municipality, filter, 0), controller.signal);
        setVotes(page.votes);
        setTotal(page.total);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error('Error fetching votes:', err);
        setVotes([]);
        setTotal(null);
        setError(COPY[locale].loadError);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    fetchFirstPage();
    return () => controller.abort();
  }, [municipality, filter, locale]);

  async function loadMore() {
    if (appending.current) return;
    const controller = new AbortController();
    appending.current = controller;
    setIsAppending(true);
    setAppendFailed(false);
    try {
      const page = await fetchPage(pageUrl(municipality, filter, votes.length), controller.signal);
      setVotes((shown) => appendUnseen(shown, page.votes));
      setTotal(page.total);
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error('Error fetching more votes:', err);
      setAppendFailed(true);
    } finally {
      if (appending.current === controller) {
        appending.current = null;
        setIsAppending(false);
      }
    }
  }

  const c = CIVIC_VOTES_INDEX_COPY[locale];
  const plate = BENTO_COPY[locale].plates.find((p) => p.src.includes('route-local')) ?? BENTO_COPY[locale].slab;
  const filterLabel = {
    all: c.hero.filterAll,
    active: c.hero.filterActive,
    ended: c.hero.filterEnded,
    pending: c.hero.filterPending,
  }[filter];
  const empty = !isLoading && !error && votes.length === 0;
  const record = RECORD_COPY[locale].archive;
  // The closed record, narrowed to the edition's town when one is chosen.
  const archiveHref = navHref(
    locale,
    municipality ? `${record.href}?${new URLSearchParams({ town: municipality })}` : record.href
  );
  // The slab's surface follows its state: the empty edition is an ask on ink,
  // an error a note on paper, the list itself bare cards on the sheet.
  const slabKind = empty ? 'ink' : error && !isLoading ? 'paper' : 'bare';

  return (
    <Sheet composition="notch" label={c.votes.listLabel}>
      <Tile area="slab" kind={slabKind} mark={1} className={styles.slab}>
        {isLoading ? (
          <div className={styles.grid} aria-busy="true" aria-label={t.loadingAria}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className={styles.skeletonCard}>
                <div className={styles.skeletonRow}>
                  <span className={`${styles.shimmer} ${styles.skBadge}`} />
                  <span className={`${styles.shimmer} ${styles.skMeta}`} />
                </div>
                <span className={`${styles.shimmer} ${styles.skTitle}`} />
                <span className={`${styles.shimmer} ${styles.skLine}`} />
                <span className={`${styles.shimmer} ${styles.skLineShort}`} />
                <span className={`${styles.shimmer} ${styles.skBar}`} />
                <div className={styles.skeletonFooter}>
                  <span className={`${styles.shimmer} ${styles.skMeta}`} />
                  <span className={`${styles.shimmer} ${styles.skPill}`} />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className={styles.errorBanner} role="alert">
            <span aria-hidden className={styles.bannerTick} />
            <span>{error}</span>
          </div>
        ) : empty ? (
          <EmptyState municipality={municipality} filter={filter} locale={locale} />
        ) : (
          <div className={styles.grid}>
            {liveVotes.map((vote) =>
              vote.status === 'active' ? (
                <div key={vote.id} className={styles.ballot}>
                  <VoteWidget
                    locale={locale}
                    kicker={t.liveKicker}
                    place={<MunicipalityLink name={vote.municipality} locale={locale} />}
                    question={vote.title}
                    options={toWidgetOptions(vote)}
                    totalLabel={`${vote.participantCount.toLocaleString('he-IL')} ${t.votesUnit}`}
                    href={`${localePrefix(locale)}/votes/${vote.id}`}
                  />
                </div>
              ) : vote.recordState ? (
                /* On the record: stamped with what became of it, and no tally
                   when nobody answered (docs/SITE_BENTO_LIVE.md §2). */
                <RecordCard
                  key={vote.id}
                  entry={{
                    id: vote.id,
                    title: vote.title,
                    town: vote.municipality,
                    closedAt: vote.endDate ?? null,
                    participants: vote.participantCount,
                    state: vote.recordState,
                  }}
                  locale={locale}
                />
              ) : (
                <ScheduledCard key={vote.id} vote={vote} locale={locale} />
              )
            )}
          </div>
        )}

        {!isLoading && !error && (hasMore || (filter === 'ended' && votes.length > 0)) ? (
          <div className={styles.loadMore}>
            {hasMore ? (
              <button
                type="button"
                className={ctaClass}
                data-tone="secondary"
                aria-busy={isAppending}
                disabled={isAppending}
                onClick={loadMore}
              >
                {t.loadMore}
              </button>
            ) : null}
            {/* The closed list is the record's newest page; the archive holds the rest of it. */}
            {filter === 'ended' ? (
              <Cta href={archiveHref} tone="secondary" onward>
                {record.label}
              </Cta>
            ) : null}
            {appendFailed ? (
              <p className={styles.appendError} role="alert">
                {t.loadError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Tile>

      <Tile area="a" kind="spot" mark={2} labelledBy="votes-count">
        <Tag dot>
          <span id="votes-count">
            {filterLabel} · {municipality ?? c.hero.nationwide}
          </span>
        </Tag>
        <BigFigure>
          <Figure
            value={isLoading || error ? null : total}
            locale={locale}
            withheld={isLoading ? c.votes.loading : c.votes.notLoaded}
          />
        </BigFigure>
        <Lede>{c.votes.countLabel}</Lede>
      </Tile>

      <Tile area="b" kind="media" mark={3} className={styles.plate}>
        <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} />
      </Tile>

      <Tile area="c" kind="paper" mark={4}>
        <Kicker>{c.votes.trustKicker}</Kicker>
        <Lede>{t.trustNote}</Lede>
        <div className={styles.actions}>
          <Cta href={archiveHref} tone="secondary" onward>
            {c.votes.archiveCta}
          </Cta>
        </div>
      </Tile>
    </Sheet>
  );
}

/**
 * The empty edition, as the slab's ink ask. Before the national opening it
 * names the date and the founders' group; once voting is open it says the
 * edition is empty and offers to raise a topic.
 */
function EmptyState({
  municipality,
  filter,
  locale,
}: {
  municipality: string | null;
  filter: VoteFilter;
  locale: Locale;
}) {
  const t = COPY[locale];
  const c = CIVIC_VOTES_INDEX_COPY[locale].votes;
  const launched = hasLaunched(Date.now());
  const title =
    filter === 'ended'
      ? c.emptyEnded
      : filter === 'pending'
        ? c.emptyPending
        : municipality
          ? t.emptyTitleFor(municipality)
          : t.emptyTitle;

  return (
    <div className={styles.emptyState}>
      <div className={styles.emptyHead}>
        <Tag dot>{launched ? c.emptyKickerLive : t.emptyKicker}</Tag>
        {launched ? null : <span className={styles.emptyDate}>04.08.26</span>}
      </div>

      <h2 className={styles.emptyTitle}>{title}</h2>

      <Lede className={styles.emptyText}>{launched ? c.emptyTextLive : t.emptyText}</Lede>

      <div className={styles.actions}>
        {launched ? (
          <Cta href={navHref(locale, 'votes/create')} tone="secondary" onward>
            {CIVIC_FEED_COPY[locale].reader.emptyCta}
          </Cta>
        ) : (
          <Cta href={WHATSAPP_FOUNDERS_LINK} tone="secondary" external onward>
            {t.ctaLabel}
          </Cta>
        )}
      </div>
    </div>
  );
}
