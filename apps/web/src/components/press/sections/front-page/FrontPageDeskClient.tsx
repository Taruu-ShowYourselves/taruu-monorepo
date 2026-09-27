'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import { LayoutGroup, motion, MotionConfig } from 'framer-motion';
import { CIVIC_TIME_ZONE } from '@sync/shared';
import type { MunicipalityCivicStats } from '@sync/shared/contracts';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { localePrefix, type Locale } from '@/lib/i18n';
import { getStoredMunicipality, LOCALITY_EVENT } from '@/lib/locality';
import { drawSurfaceGuide } from '@/lib/living-consensus/guide';
import { composeFrontPage, type FrontVariant, type Story } from '@/lib/living-consensus/front-page';
import { hoursLeft, rankByPressure } from '@/lib/living-consensus/pressure';
import { DIFFUSION, FRONT, MOTION } from '@/lib/living-consensus/params';
import { easingCss } from '@/lib/living-consensus/motion';
import type { CivicScope, SceneVote } from '@/lib/living-consensus/domain';
import { MunicipalityDock } from '../MunicipalityDock';
import { useCivicLive } from '../living-consensus/useCivicLive';
import { useSceneRefresh } from '../living-consensus/useSceneRefresh';
import { useInPlaceTopic } from '../living-consensus/useInPlaceTopic';
import { useDiffusionStream, type GuideSketch } from '../living-consensus/useDiffusionStream';
import type { DeskEntry } from '../TopicDialog';
import styles from './FrontPage.module.css';

const TopicDialog = dynamic(() => import('../TopicDialog').then((m) => m.TopicDialog), {
  ssr: false,
});

interface FrontCopy {
  edition: string;
  ranked: string;
  openTopics: (n: number) => string;
  heat: string;
  participants: (n: number) => string;
  closesIn: (hours: number | null) => string;
  rank: (n: number) => string;
  blocks: Record<string, string>;
  loading: string;
  unavailable: string;
  empty: string;
  live: Record<'connecting' | 'live' | 'reconnecting', string>;
}

const COPY: Record<Locale, FrontCopy> = {
  he: {
    edition: 'מהדורה חיה',
    ranked: 'מסודר לפי דחיפות: חום וזמן לסגירה',
    openTopics: (n) => `${n} נושאים פתוחים`,
    heat: 'חום',
    participants: (n) => `${n} משתתפים`,
    closesIn: (h) =>
      h === null
        ? ''
        : h < 1
          ? 'נסגר בשעה הקרובה'
          : h < 24
            ? `נסגר בעוד ${Math.ceil(h)} שעות`
            : h < 48
              ? 'נסגר מחר'
              : `נסגר בעוד ${Math.ceil(h / 24)} ימים`,
    rank: (n) => `#${n}`,
    blocks: {
      lead: 'הכותרת',
      features: 'בעמוד הראשון',
      briefs: 'בקצרה',
      index: 'עוד על השולחן',
      today: 'נסגר היום',
      week: 'השבוע',
      later: 'בהמשך',
      collage: 'על השולחן',
    },
    loading: 'טוען את המהדורה…',
    unavailable: 'לא הצלחנו לטעון את הנושאים.',
    empty: 'אין נושאים פתוחים ברשות הזאת כרגע.',
    live: { connecting: 'מתחבר…', live: 'עדכון חי', reconnecting: 'מתחבר מחדש…' },
  },
  en: {
    edition: 'Live edition',
    ranked: 'Ordered by pressure: heat and time to close',
    openTopics: (n) => `${n} open topics`,
    heat: 'heat',
    participants: (n) => `${n} taking part`,
    closesIn: (h) =>
      h === null
        ? ''
        : h < 1
          ? 'closes within the hour'
          : h < 24
            ? `closes in ${Math.ceil(h)}h`
            : h < 48
              ? 'closes tomorrow'
              : `closes in ${Math.ceil(h / 24)} days`,
    rank: (n) => `#${n}`,
    blocks: {
      lead: 'The lead',
      features: 'On the front',
      briefs: 'In brief',
      index: 'Also on the table',
      today: 'Closing today',
      week: 'This week',
      later: 'Later',
      collage: 'On the table',
    },
    loading: 'Loading the edition…',
    unavailable: 'The topics could not be loaded.',
    empty: 'No open topics in this authority right now.',
    live: { connecting: 'Connecting…', live: 'Live', reconnecting: 'Reconnecting…' },
  },
};

export interface FrontPageDeskClientProps {
  locale: Locale;
  variant: FrontVariant;
  scopes: CivicScope[];
  initialScope: string | null;
  initialVotes: SceneVote[];
  stats: MunicipalityCivicStats[];
  live: boolean;
  diffusionUrl: string | null;
  /** The server's clock at render: hydration ranks from the same instant. */
  renderedAt: number;
}

type Status = 'ready' | 'loading' | 'error';

/**
 * The live desk as a newspaper front page: the scope's open topics in order
 * of pressure (`rankByPressure`), set by one of three compositions
 * (`composeFrontPage`). Heat and the clock re-rank the page and every story
 * travels to its new place; live ballot activity pulses a story in place and
 * never moves it (§4). Each story opens in place in the desks' own
 * TopicDialog and stays a real link. Behind it all, the generated frame
 * engraves the page itself: every story frame is in the sketch, hatched by
 * its pressure.
 */
export function FrontPageDeskClient({
  locale,
  variant,
  scopes,
  initialScope,
  initialVotes,
  stats,
  live,
  diffusionUrl,
  renderedAt,
}: FrontPageDeskClientProps) {
  const t = COPY[locale];
  const prefix = localePrefix(locale);
  const [scopeId, setScopeId] = useState(initialScope);
  const [votesByScope, setVotesByScope] = useState<Record<string, SceneVote[]>>(() =>
    initialScope ? { [initialScope]: initialVotes } : {}
  );
  const [status, setStatus] = useState<Status>('ready');
  const [home, setHome] = useState<string | null>(null);
  const [now, setNow] = useState(renderedAt);
  const [watching, setWatching] = useState(false);
  const deskRef = useRef<HTMLDivElement | null>(null);
  const diffusionRef = useRef<HTMLCanvasElement | null>(null);

  const votes = useMemo(
    () => (scopeId ? (votesByScope[scopeId] ?? []) : []),
    [scopeId, votesByScope]
  );

  // Urgency moves with the clock; a minute is the finest "closes in" prints.
  // The first tick is right after hydration, so a cached page catches up.
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), FRONT.clockMs);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const read = () => setHome(getStoredMunicipality());
    read();
    window.addEventListener(LOCALITY_EVENT, read);
    return () => window.removeEventListener(LOCALITY_EVENT, read);
  }, []);

  useEffect(() => {
    const element = deskRef.current;
    if (!element) return;
    let inView = false;
    const sync = () => setWatching(inView && document.visibilityState === 'visible');
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    observer.observe(element);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  const selectScope = useCallback(
    async (next: string) => {
      setScopeId(next);
      if (votesByScope[next]) {
        setStatus('ready');
        return;
      }
      setStatus('loading');
      try {
        const response = await fetch(`/api/civic-scene?municipality=${encodeURIComponent(next)}`);
        if (!response.ok) throw new Error(`civic scene ${response.status}`);
        const body = (await response.json()) as { votes: SceneVote[] };
        setVotesByScope((current) => ({ ...current, [next]: body.votes }));
        setStatus('ready');
      } catch {
        setStatus('error');
      }
    },
    [votesByScope]
  );

  const onVotes = useCallback((scope: string, next: SceneVote[]) => {
    setVotesByScope((current) => ({ ...current, [scope]: next }));
  }, []);
  const refresh = useSceneRefresh({ scopeId, enabled: live && watching, onVotes });

  const voteIds = useMemo(() => votes.map((vote) => vote.id), [votes]);
  const known = useMemo(() => new Set(voteIds), [voteIds]);
  const selfOf = useCallback((voteId: string) => (known.has(voteId) ? voteId : null), [known]);
  const { status: liveStatus, activity } = useCivicLive<string>({
    voteIds,
    regionOf: selfOf,
    requestRefresh: refresh.request,
    enabled: live && watching,
  });

  // Order is pressure alone; live activity only pulses the story it touches.
  const ranked = useMemo(() => rankByPressure(votes, now), [votes, now]);
  const page = useMemo(() => composeFrontPage(variant, ranked, now), [variant, ranked, now]);

  const topicSheet = useInPlaceTopic();
  const [dialogLive, setDialogLive] = useState(false);
  useEffect(() => {
    if (topicSheet.entry) setDialogLive(true);
  }, [topicSheet.entry]);

  // The lead prints its standfirst and art: one desk entry, fetched per lead.
  const leadId = variant === 'broadsheet' ? (ranked[0]?.vote.id ?? null) : null;
  const [leadEntry, setLeadEntry] = useState<DeskEntry | null>(null);
  useEffect(() => {
    if (!leadId) return;
    let cancelled = false;
    fetch(`/api/civic-scene/topic/${leadId}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { entry: DeskEntry } | null) => {
        if (!cancelled) setLeadEntry(body?.entry ?? null);
      })
      .catch(() => {
        if (!cancelled) setLeadEntry(null);
      });
    return () => {
      cancelled = true;
    };
  }, [leadId]);

  const sketch = useCallback<GuideSketch>((context, size, surround) => {
    drawSurfaceGuide(context, size, surround);
    return true;
  }, []);
  const reducedMotion = useReducedMotion();
  const diffusion = useDiffusionStream({
    url: diffusionUrl,
    enabled: watching,
    reducedMotion,
    deskRef,
    displayRef: diffusionRef,
    sketch,
  });

  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'he' ? 'he-IL' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: CIVIC_TIME_ZONE,
      }),
    [locale]
  );

  const renderStory = (story: Story) => {
    const { vote, pressure, rank, weight, step } = story;
    const pulse = activity.get(vote.id) ?? 0;
    const lead = weight === 'lead' && leadEntry?.topic.id === vote.id ? leadEntry : null;
    const hours = hoursLeft(vote.endDate, now);
    return (
      <motion.li
        key={vote.id}
        layout="position"
        layoutId={vote.id}
        className={styles.story}
        data-weight={weight}
        data-step={variant === 'collage' ? step : undefined}
        data-live={pulse > 0 || undefined}
        style={{ '--pulse': String(pulse) } as CSSProperties}
      >
        <a
          className={styles.storyLink}
          href={`${prefix}/votes/${vote.id}`}
          aria-busy={topicSheet.pendingId === vote.id || undefined}
          data-guide-chrome={weight === 'index' ? 'rule' : 'frame'}
          data-guide-pressure={weight === 'index' ? undefined : pressure.toFixed(3)}
          onClick={(event) => void topicSheet.openFromLink(event, vote.id)}
        >
          {weight !== 'index' ? (
            <span className={styles.kicker}>
              <span className={styles.rank}>{t.rank(rank + 1)}</span>
              <span>{t.closesIn(hours)}</span>
            </span>
          ) : null}
          {lead?.topic.artUrl ? (
            // Card art is a remote, already-sized image; next/image adds nothing here.
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.art} src={lead.topic.artUrl} alt="" loading="lazy" />
          ) : null}
          <span className={styles.headline}>{vote.title}</span>
          {lead?.topic.description ? (
            <span className={styles.standfirst}>{lead.topic.description}</span>
          ) : null}
          <span className={styles.meta}>
            <span className={styles.heat}>
              {vote.heat}° {t.heat}
            </span>
            {weight !== 'index' ? <span>{t.participants(vote.participants)}</span> : null}
            <span>{dateFormat.format(new Date(vote.endDate))}</span>
          </span>
        </a>
      </motion.li>
    );
  };

  const scope = scopes.find((entry) => entry.id === scopeId);

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={deskRef}
        className={styles.desk}
        data-variant={variant}
        data-streaming={diffusion.status === 'streaming' || undefined}
        dir={locale === 'he' ? 'rtl' : 'ltr'}
        style={
          {
            '--fp-move-ms': `${MOTION.transitionMs}ms`,
            '--fp-move-ease': easingCss,
            '--fp-ink-over-diffusion': DIFFUSION.proceduralOverlayAlpha,
          } as CSSProperties
        }
      >
        <canvas
          ref={diffusionRef}
          className={styles.diffusion}
          aria-hidden
          data-streaming={diffusion.status === 'streaming' || undefined}
        />

        <header className={styles.masthead} data-guide-chrome="rule">
          <p className={styles.edition}>
            {t.edition}
            {live && liveStatus !== 'off' ? (
              <span className={styles.live} data-status={liveStatus} role="status">
                {t.live[liveStatus]}
              </span>
            ) : null}
          </p>
          <h2 className={styles.scope}>{scopeId}</h2>
          <p className={styles.dek}>
            {t.openTopics(scope?.openCount ?? votes.length)} · {t.ranked}
          </p>
        </header>

        {status === 'error' ? (
          <p className={styles.notice} role="status">
            {t.unavailable}
          </p>
        ) : status === 'loading' ? (
          <p className={styles.notice} role="status">
            {t.loading}
          </p>
        ) : votes.length === 0 ? (
          <p className={styles.notice}>{t.empty}</p>
        ) : (
          <LayoutGroup>
            <div className={styles.page}>
              {page.blocks
                .filter((block) => block.stories.length > 0)
                .map((block) => (
                  <section key={block.key} className={styles.block} data-block={block.key}>
                    <h3 className={styles.blockHead}>{t.blocks[block.key]}</h3>
                    <ol className={styles.stories}>{block.stories.map(renderStory)}</ol>
                  </section>
                ))}
            </div>
          </LayoutGroup>
        )}

        {dialogLive ? (
          <TopicDialog entry={topicSheet.entry} onClose={topicSheet.close} locale={locale} />
        ) : null}

        {scopeId ? (
          <MunicipalityDock
            active={scopeId}
            deskOrder={scopes.map((entry) => entry.id)}
            deskTopicCounts={Object.fromEntries(scopes.map((s) => [s.id, s.openCount]))}
            stats={stats}
            home={home}
            onSelect={(municipality) => void selectScope(municipality)}
            locale={locale}
            guideChrome="frame"
          />
        ) : null}
      </div>
    </MotionConfig>
  );
}
