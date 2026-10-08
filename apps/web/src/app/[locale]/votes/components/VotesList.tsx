'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { KNESSET_SCOPE, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CIVIC_FEED_COPY } from '@sync/civic/press/CivicFeed.copy';
import { CIVIC_VOTES_INDEX_COPY } from '@sync/civic/press/CivicVotesIndex.copy';
import { CLOSED_STATUSES, type RecordState } from '@sync/civic/living-consensus/closed';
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

// Number of votes revealed per "Load More" click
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

function isVoteEnded(status: string): boolean {
  return (CLOSED_STATUSES as readonly string[]).includes(status);
}

function matchesFilter(status: string, filter: VoteFilter): boolean {
  switch (filter) {
    case 'active':
      return status === 'active';
    case 'ended':
      return isVoteEnded(status);
    case 'pending':
      return status === 'pending';
    case 'all':
    default:
      return true;
  }
}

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
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Live tallies: Supabase Realtime updates on vote_options merge over the
  // fetched snapshot so bars tick without polling.
  const liveVoteIds = useMemo(() => votes.map((v) => v.id), [votes]);
  const liveTallies = useLiveTallies(liveVoteIds);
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

  const filteredVotes = useMemo(
    () => liveVotes.filter((vote) => matchesFilter(vote.status, filter)),
    [liveVotes, filter]
  );

  const visibleVotes = filteredVotes.slice(0, visibleCount);
  const hasMore = visibleCount < filteredVotes.length;

  // Reset pagination when the filter changes or votes reload
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [filter, votes]);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchVotes() {
      try {
        setIsLoading(true);
        setError(null);

        const url = municipality
          ? `/api/votes?municipality=${encodeURIComponent(municipality)}`
          : '/api/votes';
        const response = await fetch(url, { signal: controller.signal });

        if (!response.ok) {
          throw new Error('Failed to fetch votes');
        }

        const data = await response.json();
        // This is the municipal section: Knesset-agenda topics carry the
        // national pseudo-municipality and belong on /knesset, never here.
        const municipalVotes: Vote[] = (data.votes ?? []).filter(
          (vote: Vote) => vote.municipality !== KNESSET_SCOPE
        );
        setVotes(municipalVotes);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error('Error fetching votes:', err);
        setVotes([]);
        setError(COPY[locale].loadError);
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    fetchVotes();
    return () => controller.abort();
  }, [municipality, locale]);

  const c = CIVIC_VOTES_INDEX_COPY[locale];
  const plate = BENTO_COPY[locale].plates.find((p) => p.src.includes('route-local')) ?? BENTO_COPY[locale].slab;
  const filterLabel = {
    all: c.hero.filterAll,
    active: c.hero.filterActive,
    ended: c.hero.filterEnded,
    pending: c.hero.filterPending,
  }[filter];
  const empty = !isLoading && !error && filteredVotes.length === 0;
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
            {visibleVotes.map((vote) =>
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

        {hasMore && !isLoading ? (
          <div className={styles.loadMore}>
            <button
              type="button"
              className={ctaClass}
              data-tone="secondary"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            >
              {t.loadMore}
            </button>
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
            value={isLoading || error ? null : filteredVotes.length}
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
          <Cta href={navHref(locale, 'votes/archive')} tone="secondary" onward>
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
