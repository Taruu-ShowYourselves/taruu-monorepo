'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { MUNICIPALITY_GEO } from '@sync/shared';
import { ISRAEL_MAP_PATH } from '@/components/press/CinematicIntro/israel-map';
import { municipalityHref } from '@/components/uikit/municipality-link';
import { getStoredMunicipality, LOCALITY_EVENT } from '@/lib/locality';
import { chime } from '@/lib/feedback/chime';
import type { Locale } from '@/lib/i18n';
import styles from './IsraelMapDesk.module.css';

/** One municipality on the map: place, weight, and its open topics. */
export interface MapPin {
  name: string;
  x: number;
  y: number;
  /** Hottest topic's 0-100 heat - drives the pulse and the default pick. */
  heat: number;
  count: number;
  /** Hottest-first topic headlines with their ballot tallies, capped server-side. */
  topics: { title: string; ballots: number }[];
}

/** Platform-wide aggregates printed as the section's figures. */
export interface MapStats {
  signups: number;
  topics: number;
  towns: number;
  ballots: number;
}

interface MapCopy {
  kicker: string;
  headline: string;
  standfirst: string;
  figSignups: string;
  figTopics: string;
  figTowns: string;
  figBallots: string;
  legendPin: string;
  topicsUnit: (count: number) => string;
  ballotsUnit: (count: string) => string;
  deskLink: string;
  deskGlyph: string;
  empty: string;
  listLabel: string;
  mapAria: string;
  zoomIn: string;
  zoomOut: string;
  zoomReset: string;
}

const COPY: Record<Locale, MapCopy> = {
  he: {
    kicker: 'המפה החיה · THE LIVE MAP',
    headline: 'מה פתוח להצבעה בכל יישוב',
    standfirst:
      'כל נושא פתוח, נעוץ ביישוב שהוא שייך לו. בחרו עיר על המפה - ותראו מה על שולחנה.',
    figSignups: 'אזרחים כבר נרשמו',
    figTopics: 'נושאים פתוחים',
    figTowns: 'יישובים פעילים',
    figBallots: 'קולות נספרו',
    legendPin: 'גודל הסיכה - מספר הנושאים הפתוחים',
    topicsUnit: (count) => (count === 1 ? 'נושא פתוח' : `${count} נושאים פתוחים`),
    ballotsUnit: (count) => `${count} קולות`,
    deskLink: 'לדסק של',
    deskGlyph: '←',
    empty: 'אין כרגע נושאים פתוחים על המפה. ההצבעה הראשונה תדליק אותה.',
    listLabel: 'היישובים הפעילים, לפי חום ציבורי',
    mapAria: 'מפת ישראל עם כל הנושאים הפתוחים לפי יישוב',
    zoomIn: 'התקרבות למפה',
    zoomOut: 'התרחקות מהמפה',
    zoomReset: 'חזרה למפת הארץ',
  },
  en: {
    kicker: 'THE LIVE MAP',
    headline: 'What is open to vote in every town',
    standfirst:
      'Every open topic, pinned to the town it belongs to. Pick a city on the map to see what is on its table.',
    figSignups: 'civilians already signed up',
    figTopics: 'open topics',
    figTowns: 'active towns',
    figBallots: 'ballots counted',
    legendPin: 'Pin size - number of open topics',
    topicsUnit: (count) => (count === 1 ? 'open topic' : `${count} open topics`),
    ballotsUnit: (count) => `${count} ballots`,
    deskLink: 'To the desk of',
    deskGlyph: '→',
    empty: 'No open topics on the map right now. The first ballot lights it up.',
    listLabel: 'Active towns, by public heat',
    mapAria: 'Map of Israel with every open topic by town',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    zoomReset: 'Back to the whole country',
  },
};

/** Pin radius from topic count: legible floor, capped so Tel Aviv cannot eclipse the Galilee. */
const pinRadius = (count: number) => 4.5 + Math.min(6, count * 1.5);

/* ---- Walking into the map -------------------------------------------------
   Gush Dan prints as one knot of overlapping pins at country scale, so the
   country has to open. The reader's view is a translate+scale laid over the
   drawing, held in the map's own coordinates (the viewBox), never in pixels. */

/**
 * The frame the desk prints the country in.
 *
 * The shared MAP_VIEWBOX ('-20 0 360 710') carries wide blank gutters for the
 * intro's staging - the ink only runs x 40-245, so 40% of that frame is empty
 * paper and the country prints as a thin thread down the middle of it. Here
 * the frame is cropped to the coastline plus a hairline of margin, in the
 * drawing's own coordinates, so nothing about the pins moves: the same ink
 * simply fills the box it is given.
 */
const DESK_VIEWBOX = '26 8 234 694';

/** The country's own frame, read off the desk's viewBox. */
const VIEWBOX = (() => {
  const [minX, minY, width, height] = DESK_VIEWBOX.trim()
    .split(/\s+/)
    .map(Number);
  return { minX, minY, width, height };
})();

/** Half the printed width of a pin's name plate, in drawing units. */
const LABEL_HALF = 70;

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

/** translate(x y) scale(k) over the drawing - the whole country at k = 1. */
interface MapView {
  k: number;
  x: number;
  y: number;
}

const WHOLE_COUNTRY: MapView = { k: 1, x: 0, y: 0 };

/**
 * Keep the country filling its frame: zoom is bounded, and the pan can never
 * walk the drawing off into blank paper. Solving "the visible window stays
 * inside the viewBox" for the translate gives one closed interval per axis.
 */
function clampView({ k, x, y }: MapView): MapView {
  const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));
  const hold = (value: number, min: number, size: number) =>
    Math.min((1 - scale) * min, Math.max((1 - scale) * (min + size), value));
  return {
    k: scale,
    x: hold(x, VIEWBOX.minX, VIEWBOX.width),
    y: hold(y, VIEWBOX.minY, VIEWBOX.height),
  };
}

/**
 * A figure that counts itself up the first time the section is seen. A
 * number that lands mid-flight reads as live in a way a static one never
 * does; under reduced motion it simply prints.
 */
function useCountUp(target: number, run: boolean) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    let raf = 0;
    const started = performance.now();
    const DURATION = 900;
    const tick = (now: number) => {
      const p = Math.min(1, (now - started) / DURATION);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run]);
  return value;
}

/** Roster entry for a town, by canonical name or any alias the reader typed. */
const geoOf = (name: string) =>
  MUNICIPALITY_GEO.find(
    (entry) => entry.name === name || entry.aliases.includes(name),
  );

/**
 * The town the map should open on for this reader: their own town when it
 * has open topics, otherwise the active town nearest to home. Squared
 * equirectangular distance - ordering is all that matters at this scale.
 */
function homePick(pins: MapPin[]): string | null {
  const home = getStoredMunicipality();
  if (!home) return null;
  if (pins.some((pin) => pin.name === home)) return home;

  const homeGeo = geoOf(home);
  if (!homeGeo) return null;
  const stretch = Math.cos((homeGeo.lat * Math.PI) / 180);

  let best: string | null = null;
  let bestDistance = Infinity;
  for (const pin of pins) {
    const pinGeo = geoOf(pin.name);
    if (!pinGeo) continue;
    const dLat = pinGeo.lat - homeGeo.lat;
    const dLng = (pinGeo.lng - homeGeo.lng) * stretch;
    const distance = dLat * dLat + dLng * dLng;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = pin.name;
    }
  }
  return best;
}

export function IsraelMapDeskClient({
  locale = 'he',
  pins,
  stats,
}: {
  locale?: Locale;
  pins: MapPin[];
  stats: MapStats;
}) {
  const t = COPY[locale];
  const fmt = new Intl.NumberFormat(locale === 'he' ? 'he-IL' : 'en-GB');
  /* Hottest town pre-renders (the server knows no reader), then the mount
     effect walks it home: the reader's own town if it has open topics,
     otherwise the active town nearest to it. A hand on the map outranks
     both - once the reader picks, the map stops following the locality. */
  const [active, setActive] = useState<string | null>(pins[0]?.name ?? null);
  const userPicked = useRef(false);
  const current = pins.find((p) => p.name === active) ?? pins[0] ?? null;

  /* The section arms after mount and fires once it is properly on screen:
     the reveal stagger and the counting figures wait for a reader. Without
     JS neither attribute lands and everything simply prints. */
  const sectionRef = useRef<HTMLElement | null>(null);
  /* Debounce handle for the reading column's scroll glow (see below). */
  const scrollGlow = useRef<number | null>(null);
  const [armed, setArmed] = useState(false);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    setArmed(true);
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setSeen(true);
      },
      { threshold: 0.25 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const liveSignups = useCountUp(stats.signups, seen);
  const liveTopics = useCountUp(stats.topics, seen);
  const liveTowns = useCountUp(stats.towns, seen);
  const liveBallots = useCountUp(stats.ballots, seen);

  useEffect(() => {
    const follow = () => {
      if (userPicked.current) return;
      const home = homePick(pins);
      if (home) setActive(home);
    };
    follow();
    /* The locality desk sits right above this section: change your town
       there and the map turns to look at it. */
    window.addEventListener(LOCALITY_EVENT, follow);
    return () => window.removeEventListener(LOCALITY_EVENT, follow);
  }, [pins]);

  const pick = (name: string) => {
    if (name === active) return;
    userPicked.current = true;
    chime('tick');
    setActive(name);
  };

  /* ---- The reader's hand on the country ---------------------------------
     Whatever the hand already knows: pinch or drag a finger, roll the wheel
     or drag with a mouse, double click, or the buttons beside the frame.
     The wheel zooms plainly - and hands back to the page at both ends of
     the range, so nobody is trapped scrolling on the map. */
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [view, setView] = useState<MapView>(WHOLE_COUNTRY);
  /* The wheel listener is registered once, outside React's render, so it
     reads the live view here rather than through a stale closure. */
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{
    spread: number;
    k: number;
    cx: number;
    cy: number;
  } | null>(null);
  /* A drag that ends over a pin must not also pick that pin. */
  const dragged = useRef(false);

  /** A screen pixel in the map's own coordinates - the view sits inside. */
  const toLocal = (clientX: number, clientY: number) => {
    const ctm = svgRef.current?.getScreenCTM();
    if (!ctm) return null;
    return new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
  };

  /** Zoom by a factor with one screen point pinned under the reader's hand. */
  const zoomAt = (factor: number, clientX: number, clientY: number) => {
    const at = toLocal(clientX, clientY);
    setView((prev) => {
      const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev.k * factor));
      if (!at) return clampView({ ...prev, k });
      return clampView({
        k,
        x: at.x - (k * (at.x - prev.x)) / prev.k,
        y: at.y - (k * (at.y - prev.y)) / prev.k,
      });
    });
  };

  /** The buttons zoom about the middle of the frame. */
  const zoomBy = (factor: number) => {
    const frame = svgRef.current?.getBoundingClientRect();
    if (!frame) return;
    zoomAt(factor, frame.left + frame.width / 2, frame.top + frame.height / 2);
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    /* Registered by hand: React's onWheel is passive, so it cannot call
       preventDefault and the browser would scroll the page out from under
       the gesture.

       A wheel over the map zooms it, about the point under the cursor -
       that is what every map a reader has ever used does. The escape is
       the range itself: at full country a further scroll out, and at the
       floor of the streets a further scroll in, are left to bubble, and
       the page carries on scrolling. stopPropagation on the ones we do
       take keeps Lenis - listening on the window - out of them.

       Notches vary wildly (a mouse ticks in lines, a trackpad in pixels),
       so the delta is normalised to pixels first and a trackpad pinch,
       which arrives as a ctrl-wheel with tiny deltas, gets its own gain. */
    const onWheel = (event: WheelEvent) => {
      if (!event.deltaY) return;
      const k = viewRef.current.k;
      const inward = event.deltaY < 0;
      if (inward ? k >= MAX_ZOOM : k <= MIN_ZOOM) return;
      event.preventDefault();
      event.stopPropagation();
      const pixels =
        event.deltaY *
        (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
      const gain = event.ctrlKey || event.metaKey ? 0.01 : 0.0022;
      zoomAt(Math.exp(-pixels * gain), event.clientX, event.clientY);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
    // zoomAt reads only refs and the functional setter - stable across renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* A town picked from the list while the map is walked in has to come to
     the middle, or the reader is reading a docket for a pin off-frame. */
  useEffect(() => {
    const pin = pins.find((p) => p.name === active);
    if (!pin) return;
    setView((prev) =>
      prev.k === 1
        ? prev
        : clampView({
            k: prev.k,
            x: VIEWBOX.minX + VIEWBOX.width / 2 - prev.k * pin.x,
            y: VIEWBOX.minY + VIEWBOX.height / 2 - prev.k * pin.y,
          }),
    );
  }, [active, pins]);

  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    dragged.current = false;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const middle = toLocal((a.x + b.x) / 2, (a.y + b.y) / 2);
      pinch.current = {
        spread: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        k: view.k,
        cx: middle ? (middle.x - view.x) / view.k : 0,
        cy: middle ? (middle.y - view.y) / view.k : 0,
      };
    }
    if (view.k > 1 || pointers.current.size === 2) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const was = pointers.current.get(event.pointerId);
    if (!was) return;
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    if (Math.hypot(event.clientX - was.x, event.clientY - was.y) > 2) {
      dragged.current = true;
    }

    /* Two fingers: the spread sets the zoom, and the point between them
       stays under the reader while they open it. */
    const start = pinch.current;
    if (pointers.current.size >= 2 && start) {
      const [a, b] = [...pointers.current.values()];
      const spread = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const middle = toLocal((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (!middle) return;
      const k = Math.min(
        MAX_ZOOM,
        Math.max(MIN_ZOOM, (start.k * spread) / start.spread),
      );
      setView(
        clampView({
          k,
          x: middle.x - k * start.cx,
          y: middle.y - k * start.cy,
        }),
      );
      return;
    }

    /* One finger, once the country is open: plain panning. At full country
       there is nothing to pan to, and the page keeps the gesture. */
    if (pointers.current.size !== 1 || view.k === 1) return;
    const from = toLocal(was.x, was.y);
    const to = toLocal(event.clientX, event.clientY);
    if (!from || !to) return;
    setView((prev) =>
      clampView({
        ...prev,
        x: prev.x + (to.x - from.x),
        y: prev.y + (to.y - from.y),
      }),
    );
  };

  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onDoubleClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (view.k >= MAX_ZOOM) {
      setView(WHOLE_COUNTRY);
      return;
    }
    zoomAt(2, event.clientX, event.clientY);
  };

  return (
    <section
      ref={sectionRef}
      className={styles.section}
      aria-labelledby="israel-map-headline"
      data-armed={armed || undefined}
      data-seen={seen || undefined}
    >
      {/* One spread: the country at full height on the far column, the
          reading matter - head, figures, the chosen town's docket and the
          ranked list - in a single editorial column beside it. */}
      <div className={styles.inner}>
        {/* data-lenis-prevent: the column scrolls inside itself, and the
            page's smooth-scroll otherwise swallows the wheel over it.
            data-scrolling (stamped here, capture phase so the docket's own
            scroll counts too) lights the red rail while the reading moves;
            the stylesheet clears it back to bare paper 700ms after. */}
        <div
          className={styles.column}
          data-lenis-prevent
          onScrollCapture={(event) => {
            const column = event.currentTarget;
            column.setAttribute('data-scrolling', '');
            if (scrollGlow.current) window.clearTimeout(scrollGlow.current);
            scrollGlow.current = window.setTimeout(
              () => column.removeAttribute('data-scrolling'),
              700,
            );
          }}
        >
          <header className={styles.head}>
            <span className={styles.kicker}>
              <span aria-hidden className={styles.kickerTick} />
              {t.kicker}
            </span>
            <h2 id="israel-map-headline" className={styles.headline}>
              {t.headline}
            </h2>
            <p className={styles.standfirst}>{t.standfirst}</p>
          </header>

          {/* One ruled line of ledger figures - the recruitment count the
              reader just became part of leads it, in red. Each counts itself
              up the first time the section is seen. */}
          <dl className={styles.figures}>
            <div className={styles.figure}>
              <dd className={`${styles.figureNum} ${styles.figureNumRed}`}>
                {fmt.format(seen ? liveSignups : stats.signups)}
              </dd>
              <dt className={styles.figureLabel}>{t.figSignups}</dt>
            </div>
            <div className={styles.figure}>
              <dd className={styles.figureNum}>
                {fmt.format(seen ? liveTopics : stats.topics)}
              </dd>
              <dt className={styles.figureLabel}>{t.figTopics}</dt>
            </div>
            <div className={styles.figure}>
              <dd className={styles.figureNum}>
                {fmt.format(seen ? liveTowns : stats.towns)}
              </dd>
              <dt className={styles.figureLabel}>{t.figTowns}</dt>
            </div>
            {/* A bold zero is a countdown that never started - the ballots
                figure earns its place only once someone has voted. */}
            {stats.ballots > 0 ? (
              <div className={styles.figure}>
                <dd className={styles.figureNum}>
                  {fmt.format(seen ? liveBallots : stats.ballots)}
                </dd>
                <dt className={styles.figureLabel}>{t.figBallots}</dt>
              </div>
            ) : null}
          </dl>

          {pins.length === 0 ? (
            <p className={styles.empty}>{t.empty}</p>
          ) : (
            <>
              {/* The chosen town's docket. aria-live so a keyboard reader
                  hears the selection change the panel. */}
              <div className={styles.docket} aria-live="polite">
                {current ? (
                  <>
                    <h3 className={styles.docketTown}>
                      <span key={current.name} className={styles.docketName}>
                        {current.name}
                      </span>
                      <span className={styles.docketCount}>
                        {t.topicsUnit(current.count)}
                      </span>
                    </h3>
                    <ol className={styles.docketList}>
                      {current.topics.map((topic) => (
                        <li key={topic.title} className={styles.docketItem}>
                          <span className={styles.docketTitle}>
                            {topic.title}
                          </span>
                          {topic.ballots > 0 ? (
                            <strong className={styles.docketBallots}>
                              {t.ballotsUnit(fmt.format(topic.ballots))}
                            </strong>
                          ) : null}
                        </li>
                      ))}
                    </ol>
                    <Link
                      className={styles.deskLink}
                      href={municipalityHref(current.name, locale)}
                    >
                      {t.deskLink} {current.name}{' '}
                      <span aria-hidden>{t.deskGlyph}</span>
                    </Link>
                  </>
                ) : null}
              </div>

              <nav className={styles.townList} aria-label={t.listLabel}>
                {pins.map((pin) => (
                  <button
                    key={pin.name}
                    type="button"
                    className={styles.townRow}
                    data-active={pin.name === active || undefined}
                    onClick={() => pick(pin.name)}
                  >
                    <span className={styles.townName}>{pin.name}</span>
                    <span className={styles.townCount}>
                      {t.topicsUnit(pin.count)}
                    </span>
                  </button>
                ))}
              </nav>
            </>
          )}
        </div>

        {/* The country itself, drawn at the full height of the spread. The
            outline prints even with nothing on it - an empty map is the
            honest picture of an empty ledger. It opens under the hand:
            Gush Dan is a knot of pins at country scale and the reader has
            to be able to walk into it. */}
        <div className={styles.mapWrap}>
          <div className={styles.mapStage}>
            <svg
              ref={svgRef}
              className={styles.map}
              viewBox={DESK_VIEWBOX}
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label={t.mapAria}
              data-zoomed={view.k > 1 || undefined}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onDoubleClick={onDoubleClick}
            >
              <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
                <path className={styles.outline} d={ISRAEL_MAP_PATH} />
                {/* Gush Dan is a knot of overlapping discs, and SVG paints in
                    document order: the chosen town and its name plate go last
                    so they sit on top of their neighbours rather than under
                    them, sliced in half. */}
                {[...pins]
                  .sort(
                    (a, b) =>
                      Number(a.name === active) - Number(b.name === active),
                  )
                  .map((pin) => (
                    <g
                      key={pin.name}
                      className={styles.pin}
                      data-active={pin.name === active || undefined}
                      /* Pins hold their printed size at every zoom: opening the
                       country spreads the knot apart, it does not inflate it. */
                      transform={`translate(${pin.x} ${pin.y}) scale(${1 / view.k})`}
                    >
                      <title>{`${pin.name} · ${t.topicsUnit(pin.count)}`}</title>
                      {/* The hit area is a generous invisible disc: the visible
                        pin can be 5px on a phone, a fingertip is not. */}
                      <circle
                        className={styles.pinHit}
                        r={16}
                        onClick={() => {
                          if (dragged.current) return;
                          pick(pin.name);
                        }}
                      />
                      <circle
                        className={styles.pinHalo}
                        r={pinRadius(pin.count) + 4}
                      />
                      <circle
                        className={styles.pinCore}
                        r={pinRadius(pin.count)}
                      />
                      {/* The count printed in the pin, when there is more than
                        one thing to count. */}
                      {pin.count > 1 ? (
                        <text
                          aria-hidden
                          className={styles.pinCount}
                          textAnchor="middle"
                          dominantBaseline="central"
                        >
                          {pin.count}
                        </text>
                      ) : null}
                      {/* The chosen town says its name on the map itself. Set
                        as real HTML inside the drawing, not as SVG <text>:
                        WebKit lays a Hebrew SVG run out letter by letter and
                        prints the name backwards. */}
                      {pin.name === active ? (
                        <foreignObject
                          className={styles.pinLabelBox}
                          /* Centred on the pin, then walked back inside the
                           frame: the crop is tight to the coastline now, and
                           a name plate hung off Nahariya or Eilat would be
                           sliced in half by the edge. */
                          x={Math.min(
                            Math.max(-LABEL_HALF, VIEWBOX.minX + 2 - pin.x),
                            VIEWBOX.minX +
                              VIEWBOX.width -
                              2 -
                              2 * LABEL_HALF -
                              pin.x,
                          )}
                          y={-(pinRadius(pin.count) + 7) - 15}
                          width={2 * LABEL_HALF}
                          height={16}
                        >
                          <span dir="auto" className={styles.pinLabel}>
                            {pin.name}
                          </span>
                        </foreignObject>
                      ) : null}
                    </g>
                  ))}
              </g>
            </svg>
          </div>
          {/* The caption line under the country: what the pins mean at the
              reading end, the zoom at the other. Off the drawing entirely -
              a control panel parked on the Galilee is a control panel in
              the way. The gestures are for hands that know them; these
              buttons are for every other hand, and for the keyboard. */}
          <div className={styles.mapFoot}>
            <p className={styles.legend} aria-hidden>
              <span className={styles.legendDot} /> {t.legendPin}
            </p>
            <div className={styles.zoom}>
              <button
                type="button"
                className={styles.zoomBtn}
                onClick={() => zoomBy(1.6)}
                disabled={view.k >= MAX_ZOOM}
                aria-label={t.zoomIn}
                title={t.zoomIn}
              >
                +
              </button>
              <button
                type="button"
                className={styles.zoomBtn}
                onClick={() => zoomBy(1 / 1.6)}
                disabled={view.k <= MIN_ZOOM}
                aria-label={t.zoomOut}
                title={t.zoomOut}
              >
                −
              </button>
              <button
                type="button"
                className={styles.zoomBtn}
                onClick={() => setView(WHOLE_COUNTRY)}
                disabled={view.k <= MIN_ZOOM}
                aria-label={t.zoomReset}
                title={t.zoomReset}
              >
                ↺
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
