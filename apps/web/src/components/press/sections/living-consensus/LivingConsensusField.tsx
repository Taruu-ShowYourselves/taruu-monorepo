'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import dynamic from 'next/dynamic';
import { CIVIC_CATEGORY_LABELS, CIVIC_TIME_ZONE } from '@sync/shared';
import type { MunicipalityCivicStats } from '@sync/shared/contracts';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { getStoredMunicipality, LOCALITY_EVENT } from '@/lib/locality';
import { localeDirections, localePrefix } from '@/lib/i18n/config';
import type { Locale } from '@/lib/i18n';
import { buildScene } from '@/lib/living-consensus/build-scene';
import { explainLayout } from '@/lib/living-consensus/explain';
import { layoutScene, type RegionKey } from '@/lib/living-consensus/layout';
import { debugMetricsLine } from '@/lib/living-consensus/debug';
import { easingCss, shouldAnimate } from '@/lib/living-consensus/motion';
import { DIFFUSION, MOTION, SCENE } from '@/lib/living-consensus/params';
import {
  historyModeFor,
  openedLayer,
  readFieldState,
  writeFieldState,
  EMPTY_FIELD_STATE,
  type OpenedLayer,
  type FieldUrlState,
} from '@/lib/living-consensus/url-state';
import type {
  CivicCluster,
  CivicScope,
  SceneLayout,
  SceneVote,
  Viewport,
} from '@/lib/living-consensus/domain';
import { MunicipalityDock } from '../MunicipalityDock';
import { useDeskPanelActive } from '../deskPanelActive';
import { ProceduralRenderer } from './procedural-renderer';
import { useCivicLive, type LiveStatus } from './useCivicLive';
import { useDiffusionStream, type GuideSketch } from './useDiffusionStream';
import { useInPlaceTopic } from './useInPlaceTopic';
import { useSceneRefresh } from './useSceneRefresh';
import styles from './LivingConsensus.module.css';

/* The desks' own dialog, loaded on first open like DeskStream loads it: the
   participation flow has no business in the field's initial bundle. */
const TopicDialog = dynamic(() => import('../TopicDialog').then((m) => m.TopicDialog), {
  ssr: false,
});

interface FieldCopy {
  fieldLabel: string;
  regionsLabel: string;
  openTopics: (n: number) => string;
  uncategorised: string;
  overflow: string;
  loading: string;
  unavailable: string;
  retry: string;
  empty: string;
  close: string;
  heat: string;
  participants: (n: number) => string;
  closes: (date: string) => string;
  live: Record<LiveStatus, string>;
}

const COPY: Record<Locale, FieldCopy> = {
  he: {
    fieldLabel: 'מפת הנושאים הפתוחים',
    regionsLabel: 'קבוצות נושאים',
    openTopics: (n) => (n === 1 ? 'נושא פתוח אחד' : `${n} נושאים פתוחים`),
    uncategorised: 'ללא סיווג',
    overflow: 'נושאים נוספים',
    loading: 'טוען את הרשות…',
    unavailable: 'לא הצלחנו לטעון את הנושאים כרגע.',
    retry: 'לנסות שוב',
    empty: 'אין כרגע נושאים פתוחים ברשות הזאת.',
    close: 'סגירה',
    heat: 'חום',
    participants: (n) => (n === 1 ? 'משתתף אחד' : `${n} משתתפים`),
    closes: (date) => `נסגר ב-${date}`,
    live: {
      off: '',
      connecting: 'מתחבר לעדכון חי…',
      live: 'עדכון חי',
      reconnecting: 'מתחבר מחדש · מוצג המצב האחרון',
    },
  },
  en: {
    fieldLabel: 'Map of open topics',
    regionsLabel: 'Topic groups',
    openTopics: (n) => (n === 1 ? '1 open topic' : `${n} open topics`),
    uncategorised: 'Unclassified',
    overflow: 'More topics',
    loading: 'Loading the municipality…',
    unavailable: 'We could not load the topics right now.',
    retry: 'Try again',
    empty: 'No topics are open in this municipality right now.',
    close: 'Close',
    heat: 'heat',
    participants: (n) => (n === 1 ? '1 participant' : `${n} participants`),
    closes: (date) => `Closes ${date}`,
    live: {
      off: '',
      connecting: 'Connecting live updates…',
      live: 'Live',
      reconnecting: 'Reconnecting · showing last known state',
    },
  },
};

type ScopeStatus = 'ready' | 'loading' | 'error';

interface LivingConsensusFieldProps {
  locale: Locale;
  /** Every municipality with open topics, most open first. */
  scopes: CivicScope[];
  /** The scope the server rendered, and its topics. */
  initialScope: string | null;
  initialVotes: SceneVote[];
  stats: MunicipalityCivicStats[];
  /** The server read failed: say so instead of drawing an empty field. */
  unavailable?: boolean;
  /** The live layer's rollout gate (recent activity and scene refresh). */
  live?: boolean;
  /** The diffusion layer's frame service; null keeps the field procedural. */
  diffusionUrl?: string | null;
}

function toViewport(rect: { width: number; height: number }): Viewport {
  return { width: Math.round(rect.width), height: Math.round(rect.height) };
}

export function LivingConsensusField({
  locale,
  scopes,
  initialScope,
  initialVotes,
  stats,
  unavailable = false,
  live = false,
  diffusionUrl = null,
}: LivingConsensusFieldProps) {
  const t = COPY[locale];
  const direction = localeDirections[locale];
  const panelId = useId();
  const reducedMotion = useReducedMotion();
  const panelActive = useDeskPanelActive();

  const [scopeId, setScopeId] = useState<string | null>(initialScope);
  const [votesByScope, setVotesByScope] = useState<Record<string, SceneVote[]>>(() =>
    initialScope ? { [initialScope]: initialVotes } : {}
  );
  const [status, setStatus] = useState<ScopeStatus>(unavailable ? 'error' : 'ready');
  const [home, setHome] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<RegionKey | null>(null);
  const [hoverKey, setHoverKey] = useState<RegionKey | null>(null);
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [rendererFailed, setRendererFailed] = useState(false);
  const [debug, setDebug] = useState(false);
  /** Someone can see the field: in view, tab visible, panel active. */
  const [watching, setWatching] = useState(false);

  const fieldRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffusionRef = useRef<HTMLCanvasElement | null>(null);
  const deskRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<ProceduralRenderer | null>(null);
  const previousLayout = useRef<SceneLayout | undefined>(undefined);
  const inView = useRef(true);
  const interacted = useRef(false);
  const topicSheet = useInPlaceTopic();
  const { open: openTopic, close: closeTopic } = topicSheet;
  const [dialogLive, setDialogLive] = useState(false);
  useEffect(() => {
    if (topicSheet.entry) setDialogLive(true);
  }, [topicSheet.entry]);
  const written = useRef<FieldUrlState>(EMPTY_FIELD_STATE);
  /** Layers this page pushed onto history, innermost last. */
  const pushed = useRef<OpenedLayer[]>([]);
  /** A popstate this page caused itself, already accounted for. */
  const selfBack = useRef(false);
  const opener = useRef<HTMLButtonElement | null>(null);
  const panelTitleRef = useRef<HTMLHeadingElement | null>(null);
  const regionListRef = useRef<HTMLUListElement | null>(null);

  const labelOf = useCallback(
    (key: RegionKey) =>
      key === 'overflow'
        ? t.overflow
        : key === 'uncategorised'
          ? t.uncategorised
          : CIVIC_CATEGORY_LABELS[key][locale],
    [locale, t]
  );

  /* A scope's topics: cached after the first read, fetched from the edge-cached
     scene endpoint otherwise. A failed read keeps the field honest - it says
     the topics could not be loaded rather than drawing nothing. */
  const selectScope = useCallback(
    async (next: string) => {
      setScopeId(next);
      setOpenKey(null);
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

  const chooseTopic = useCallback((key: RegionKey | null) => {
    interacted.current = true;
    if (key === null) {
      opener.current?.focus({ preventScroll: true });
      opener.current = null;
    }
    setOpenKey(key);
  }, []);

  // Arrow keys walk the regions in prominence order, Home and End jump to the
  // ends; Tab still leaves the list as usual.
  const onRegionKeyDown = useCallback((event: React.KeyboardEvent<HTMLUListElement>) => {
    const step = {
      ArrowDown: 1,
      ArrowUp: -1,
      Home: -Infinity,
      End: Infinity,
    }[event.key];
    if (step === undefined) return;
    const buttons = [...(regionListRef.current?.querySelectorAll('button') ?? [])];
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (current < 0 || buttons.length === 0) return;
    event.preventDefault();
    const target = Number.isFinite(step)
      ? (current + step + buttons.length) % buttons.length
      : step < 0
        ? 0
        : buttons.length - 1;
    buttons[target]?.focus();
  }, []);

  // A shared link leads, then the reader's own authority - both restored on the
  // client so the page stays statically cached.
  useEffect(() => {
    const knownScopes = scopes.map((scope) => scope.id);
    const linked = readFieldState(window.location.search, knownScopes);
    const apply = (fromLink: boolean) => {
      const stored = getStoredMunicipality();
      setHome(stored);
      if (fromLink && linked.scope) {
        void selectScope(linked.scope);
        setOpenKey(linked.topic);
        if (linked.vote) void openTopic(linked.vote);
        return;
      }
      if (stored && stored !== scopeId && knownScopes.includes(stored)) {
        void selectScope(stored);
      }
    };
    apply(true);
    const onLocality = () => apply(false);
    window.addEventListener(LOCALITY_EVENT, onLocality);
    return () => window.removeEventListener(LOCALITY_EVENT, onLocality);
    // Applied on mount and on locality change only; re-running on every scope
    // change would pull the reader back home after they chose elsewhere.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mirror the reader's choices into the URL so the view can be shared. Only
  // after they act - an untouched homepage keeps a clean address.
  const openVote = topicSheet.entry?.topic.id ?? null;
  const currentVote = useRef<string | null>(null);
  currentVote.current = openVote;
  useEffect(() => {
    const next: FieldUrlState = {
      scope: scopeId,
      topic: openKey,
      vote: openVote,
    };
    const previous = written.current;
    if (!interacted.current) {
      written.current = next;
      return;
    }
    if (
      next.scope === previous.scope &&
      next.topic === previous.topic &&
      next.vote === previous.vote
    ) {
      return;
    }
    written.current = next;
    const mode = historyModeFor(previous, next, pushed.current.at(-1) ?? null);
    if (mode === 'back') {
      pushed.current.pop();
      selfBack.current = true;
      window.history.back();
      return;
    }
    const search = writeFieldState(window.location.search, next);
    const { pathname, hash } = window.location;
    const url = `${pathname}${search}${hash}`;
    if (mode === 'push') {
      pushed.current.push(openedLayer(previous, next));
      window.history.pushState(window.history.state, '', url);
    } else {
      window.history.replaceState(window.history.state, '', url);
    }
  }, [scopeId, openKey, openVote]);

  // Back and forward walk the reader's own steps through the field.
  useEffect(() => {
    const knownScopes = scopes.map((scope) => scope.id);
    const onPop = () => {
      const state = readFieldState(window.location.search, knownScopes);
      written.current = state;
      // A step the reader took with the browser leaves the push record
      // unknowable; closing then rewrites rather than guessing.
      if (!selfBack.current) pushed.current = [];
      selfBack.current = false;
      opener.current = null;
      if (state.scope && state.scope !== scopeId) void selectScope(state.scope);
      setOpenKey(state.topic);
      if (state.vote !== currentVote.current) {
        if (state.vote) void openTopic(state.vote);
        else closeTopic();
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [scopes, scopeId, selectScope, openTopic, closeTopic]);

  // The overlay's readouts are sampled, not pushed: once a second, and only
  // while the overlay is open.
  const [debugNow, setDebugNow] = useState(0);
  useEffect(() => {
    if (!debug) return;
    setDebugNow(Date.now());
    const tick = setInterval(() => setDebugNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [debug]);

  useEffect(() => {
    setDebug(
      process.env.NODE_ENV !== 'production' &&
        new URLSearchParams(window.location.search).get('canvasDebug') === '1'
    );
  }, []);

  // Measure the field: once now, then on every resize. The synchronous read
  // matters - ResizeObserver only reports during a rendering step, which a tab
  // opened in the background does not take, and the field must not sit in its
  // fallback until the reader happens to look at it.
  useEffect(() => {
    const element = fieldRef.current;
    if (!element) return;
    const measure = (rect: { width: number; height: number }) =>
      setViewport((current) => {
        const next = toViewport(rect);
        return current && current.width === next.width && current.height === next.height
          ? current
          : next;
      });
    measure(element.getBoundingClientRect());
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const votes = scopeId ? votesByScope[scopeId] : undefined;
  // A phone reads fewer, larger regions; the rest stay one tap away in overflow.
  const compact = viewport !== null && viewport.width < SCENE.compactWidth;
  const scene = useMemo(
    () =>
      scopeId && votes
        ? buildScene(scopeId, votes, {
            maxRegions: compact ? SCENE.maxRegionsCompact : SCENE.maxRegions,
          })
        : null,
    [scopeId, votes, compact]
  );
  const layout = useMemo(
    () =>
      scene && viewport
        ? layoutScene(scene, viewport, {
            direction,
            labelOf,
            previous: previousLayout.current,
            hub: {
              name: scene.scope.id,
              count: t.openTopics(scene.scope.openCount),
            },
          })
        : null,
    [scene, viewport, direction, labelOf, t]
  );
  useEffect(() => {
    previousLayout.current = layout ?? undefined;
  }, [layout]);

  // The labels move with the canvas, on its curve and duration, and only when
  // it moves: the same decision, made from the same layouts.
  const shownView = useRef<{ scopeId: string; layout: SceneLayout } | undefined>(undefined);
  const moving =
    scopeId !== null &&
    layout !== null &&
    shouldAnimate(shownView.current, { scopeId, layout }, reducedMotion);
  useEffect(() => {
    shownView.current = scopeId && layout ? { scopeId, layout } : undefined;
  }, [scopeId, layout]);

  // The live layer: the scene kept current, and recent activity pulsed onto
  // the region it happened in. Both run only while the field is watched.
  const regionByVote = useMemo(() => {
    const byVote = new Map<string, RegionKey>();
    scene?.clusters.forEach((cluster) =>
      cluster.votes.forEach((vote) => byVote.set(vote.id, cluster.key))
    );
    scene?.overflow.forEach((cluster) =>
      cluster.votes.forEach((vote) => byVote.set(vote.id, 'overflow'))
    );
    return byVote;
  }, [scene]);
  const regionOf = useCallback(
    (voteId: string) => regionByVote.get(voteId) ?? null,
    [regionByVote]
  );
  const voteIds = useMemo(() => [...regionByVote.keys()], [regionByVote]);
  const { request: requestRefresh, metrics: refreshMetrics } = useSceneRefresh({
    scopeId,
    enabled: live && watching,
    onVotes: useCallback(
      (scope: string, fresh: SceneVote[]) =>
        setVotesByScope((current) => ({ ...current, [scope]: fresh })),
      []
    ),
  });
  const guideSketch = useCallback<GuideSketch>(
    (context, size, surround) => rendererRef.current?.guide(context, size, surround) ?? false,
    []
  );
  // The generated layer under the ink (spec §15): streams while watched.
  const diffusion = useDiffusionStream({
    url: diffusionUrl,
    enabled: watching && !rendererFailed,
    reducedMotion,
    deskRef,
    fieldRef,
    displayRef: diffusionRef,
    sketch: guideSketch,
  });

  const {
    status: liveStatus,
    activity,
    metrics: liveMetrics,
  } = useCivicLive({
    voteIds,
    regionOf,
    requestRefresh,
    enabled: live && watching,
  });

  // Renderer lifecycle: mount once, release on unmount. Any failure drops to
  // the plain list - every topic stays reachable without the canvas.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new ProceduralRenderer();
    try {
      renderer.mount(canvas);
      rendererRef.current = renderer;
    } catch {
      setRendererFailed(true);
    }
    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (viewport) rendererRef.current?.resize(viewport);
  }, [viewport]);

  useEffect(() => {
    if (!scene || !layout) return;
    try {
      rendererRef.current?.render(scene, layout, {
        selectedKey: openKey,
        hoveredKey: hoverKey,
        reducedMotion,
        activity,
      });
    } catch {
      setRendererFailed(true);
    }
  }, [scene, layout, openKey, hoverKey, reducedMotion, activity]);

  // Ambient motion only while someone can see it.
  useEffect(() => {
    const element = fieldRef.current;
    const sync = () => {
      const seen = panelActive && inView.current && document.visibilityState === 'visible';
      rendererRef.current?.setActive(seen);
      setWatching(seen);
    };
    const observer = element
      ? new IntersectionObserver(([entry]) => {
          inView.current = entry.isIntersecting;
          sync();
        })
      : null;
    if (element) observer?.observe(element);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [panelActive]);

  // On a phone the open group's list sits below the field, out of sight:
  // bring it into view. Wide screens dock it beside the field instead.
  const panelRef = useRef<HTMLElement | null>(null);
  // A group the reader opened takes focus at its heading, so the topics are
  // the next thing a keyboard or screen-reader user meets; one restored from a
  // link or history does not steal focus on arrival.
  useEffect(() => {
    if (!openKey || !opener.current) return;
    panelTitleRef.current?.focus({ preventScroll: !compact });
    if (compact) {
      panelRef.current?.scrollIntoView({
        block: 'start',
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    }
  }, [openKey, compact, reducedMotion]);

  // Escape closes the open group.
  useEffect(() => {
    if (!openKey) return;
    const onKey = (event: KeyboardEvent) => {
      // Escape inside the topic dialog belongs to the dialog alone. Heard in
      // the capture phase - before the dialog's own handler removes it - so
      // where the key landed can still be told.
      const inDialog = event.target instanceof Element && event.target.closest('[role="dialog"]');
      if (event.key === 'Escape' && !inDialog) chooseTopic(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [openKey, chooseTopic]);

  const openGroups: CivicCluster[] = useMemo(() => {
    if (!scene || !openKey) return [];
    if (openKey === 'overflow') return [...scene.overflow];
    const cluster = scene.clusters.find((c) => c.key === openKey);
    return cluster ? [cluster] : [];
  }, [scene, openKey]);

  const counts = useMemo(
    () => Object.fromEntries(scopes.map((scope) => [scope.id, scope.openCount])),
    [scopes]
  );

  const prefix = localePrefix(locale);
  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'he' ? 'he-IL' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: CIVIC_TIME_ZONE,
      }),
    [locale]
  );
  const openCountOf = (key: RegionKey) =>
    key === 'overflow'
      ? (scene?.overflow.reduce((n, c) => n + c.openCount, 0) ?? 0)
      : (scene?.clusters.find((c) => c.key === key)?.openCount ?? 0);

  const voteList = (cluster: CivicCluster) => (
    <ol className={styles.voteList}>
      {cluster.votes.map((vote) => (
        <li key={vote.id}>
          <a
            className={styles.voteLink}
            data-guide-chrome="rule"
            href={`${prefix}/votes/${vote.id}`}
            aria-busy={topicSheet.pendingId === vote.id || undefined}
            onClick={(event) => {
              interacted.current = true;
              void topicSheet.openFromLink(event, vote.id);
            }}
          >
            <span className={styles.voteTitle}>{vote.title}</span>
            <span className={styles.voteMeta}>
              <span>
                {vote.heat}° {t.heat}
              </span>
              <span>{t.participants(vote.participants)}</span>
              <span>{t.closes(dateFormat.format(new Date(vote.endDate)))}</span>
            </span>
          </a>
        </li>
      ))}
    </ol>
  );

  const listFallback = scene ? (
    <div className={styles.fallback}>
      {[...scene.clusters, ...scene.overflow].map((cluster) => (
        <section key={cluster.key} className={styles.fallbackGroup}>
          <h3 className={styles.panelTitle}>
            {labelOf(cluster.key)} · {t.openTopics(cluster.openCount)}
          </h3>
          {voteList(cluster)}
        </section>
      ))}
    </div>
  ) : null;

  const showField = !rendererFailed && layout !== null;

  return (
    <div
      ref={deskRef}
      className={styles.desk}
      dir={direction}
      data-streaming={diffusion.status === 'streaming' || undefined}
    >
      {/* The generated frame covers the whole desk - field, panel and dock -
          under everything; each surface above lets it through while it
          streams. */}
      <canvas
        ref={diffusionRef}
        className={styles.diffusion}
        aria-hidden
        hidden={!showField}
        data-streaming={diffusion.status === 'streaming' || undefined}
      />
      <div
        ref={fieldRef}
        className={styles.field}
        aria-busy={status === 'loading'}
        style={
          {
            '--lc-move-ms': `${MOTION.transitionMs}ms`,
            '--lc-move-ease': easingCss,
            '--lc-ink-over-diffusion': DIFFUSION.proceduralOverlayAlpha,
          } as CSSProperties
        }
      >
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          aria-hidden
          hidden={!showField}
          data-over-diffusion={diffusion.status === 'streaming' || undefined}
        />

        {status === 'error' ? (
          <div className={styles.notice} role="status">
            <p>{t.unavailable}</p>
            {scopeId ? (
              <button
                type="button"
                className={styles.retry}
                onClick={() => void selectScope(scopeId)}
              >
                {t.retry}
              </button>
            ) : null}
          </div>
        ) : status === 'loading' && !votes ? (
          <p className={styles.notice} role="status">
            {t.loading}
          </p>
        ) : scene && scene.clusters.length === 0 ? (
          <p className={styles.notice}>{t.empty}</p>
        ) : showField && layout ? (
          <>
            {/* The hub the spokes meet at answers "where am I" first. */}
            <p className={styles.hub} aria-hidden data-guide-chrome="frame">
              <span className={styles.hubName}>{scopeId}</span>
              <span className={styles.hubCount}>{t.openTopics(scene?.scope.openCount ?? 0)}</span>
            </p>
            {live && liveStatus !== 'off' ? (
              <p className={styles.live} data-status={liveStatus} role="status">
                {t.live[liveStatus]}
              </p>
            ) : null}
            <nav
              className={styles.regions}
              data-moving={moving || undefined}
              aria-label={`${t.regionsLabel} · ${scopeId ?? ''}`}
            >
              <ul ref={regionListRef} onKeyDown={onRegionKeyDown}>
                {layout.clusters.map((region) => {
                  const open = openKey === region.key;
                  return (
                    <li
                      key={region.key}
                      className={styles.region}
                      style={{
                        left: region.bounds.left,
                        top: region.bounds.top,
                        width: region.bounds.right - region.bounds.left,
                        height: region.bounds.bottom - region.bounds.top,
                      }}
                    >
                      <button
                        type="button"
                        className={styles.regionButton}
                        aria-expanded={open}
                        aria-controls={panelId}
                        data-open={open || undefined}
                        onClick={(event) => {
                          if (!open) opener.current = event.currentTarget;
                          chooseTopic(open ? null : region.key);
                        }}
                        onPointerEnter={() => setHoverKey(region.key)}
                        onPointerLeave={() => setHoverKey(null)}
                        onFocus={() => setHoverKey(region.key)}
                        onBlur={() => setHoverKey(null)}
                      >
                        <span className={styles.regionLabel} data-guide-chrome="rule">
                          {labelOf(region.key)}
                        </span>
                        <span className={styles.regionCount}>
                          {t.openTopics(openCountOf(region.key))}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </>
        ) : (
          listFallback
        )}

        {debug && scene && layout ? (
          <pre className={styles.debug}>
            {`scope ${scene.scope.id} · topology ${scene.topology} · ${layout.fallback ? 'grid' : 'field'} ${layout.viewport.width}×${layout.viewport.height}\n` +
              debugMetricsLine(
                debugNow,
                rendererRef.current?.metrics(),
                live ? { status: liveStatus, ...liveMetrics() } : null,
                live ? refreshMetrics() : null
              ) +
              (diffusionUrl
                ? `\ndiffusion ${diffusion.status} · ${diffusion.metrics().fps.toFixed(1)} fps · ${Math.round(diffusion.metrics().lastLatencyMs)}ms render`
                : '\ndiffusion off') +
              '\n' +
              explainLayout(scene, layout)
                .map(
                  (e) => `${e.key}\n  ${e.sizeReason}\n  ${e.orderReason}\n  ${e.positionReason}`
                )
                .join('\n') +
              '\nNo ballot or stance field is an input.'}
          </pre>
        ) : null}
      </div>

      <aside
        ref={panelRef}
        id={panelId}
        className={styles.panel}
        data-guide-chrome="frame"
        hidden={openGroups.length === 0}
        aria-label={openKey ? labelOf(openKey) : undefined}
      >
        {openKey ? (
          <>
            <header className={styles.panelHeader}>
              <h3 ref={panelTitleRef} tabIndex={-1} className={styles.panelTitle}>
                {labelOf(openKey)} · {t.openTopics(openCountOf(openKey))}
              </h3>
              <button type="button" className={styles.close} onClick={() => chooseTopic(null)}>
                {t.close}
              </button>
            </header>
            {openGroups.map((cluster) =>
              openKey === 'overflow' ? (
                <section key={cluster.key}>
                  <h4 className={styles.subTitle}>
                    {labelOf(cluster.key)} · {t.openTopics(cluster.openCount)}
                  </h4>
                  {voteList(cluster)}
                </section>
              ) : (
                <div key={cluster.key}>{voteList(cluster)}</div>
              )
            )}
          </>
        ) : null}
      </aside>

      {dialogLive ? (
        <TopicDialog
          entry={topicSheet.entry}
          onClose={() => {
            interacted.current = true;
            closeTopic();
          }}
          locale={locale}
        />
      ) : null}

      {scopeId ? (
        <MunicipalityDock
          active={scopeId}
          deskOrder={scopes.map((scope) => scope.id)}
          deskTopicCounts={counts}
          stats={stats}
          home={home}
          onSelect={(municipality) => {
            interacted.current = true;
            void selectScope(municipality);
          }}
          locale={locale}
          guideChrome="frame"
        />
      ) : null}
    </div>
  );
}
