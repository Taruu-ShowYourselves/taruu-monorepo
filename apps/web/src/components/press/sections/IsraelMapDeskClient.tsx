'use client';

import { useEffect, useRef, useState } from 'react';
import {
  DESK_FRAME,
  DESK_VIEWBOX,
  ISRAEL_MAP_PATH,
  LABEL_HALF,
} from '@/components/press/CinematicIntro/israel-map';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { MAP_COPY as COPY } from '@sync/civic/press/IsraelMap.copy';
import { homePick, pinRadius, type MapPin, type MapReadings } from '@sync/civic/press/map-pins';
import { CountUp } from '@/components/press/bento/CountUp';
import { PlanList } from '@/components/press/bento/PlanList';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { stageTileClass } from '@/components/press/bento/parts';
import {
  Actions,
  Cta,
  Kicker,
  Lede,
  pillClass,
  pillCountClass,
  pillsClass,
  Title,
  TitleSm,
} from '@/components/press/bento/type';
import { municipalityHref } from '@/components/uikit/municipality-link';
import { getStoredMunicipality, LOCALITY_EVENT } from '@/lib/locality';
import { chime } from '@/lib/feedback/chime';
import { navHref, type Locale } from '@/lib/i18n';
import { docketRows, mapFigures } from '@/components/press/home/map-sheet';
import styles from './IsraelMapDesk.module.css';

export type { MapPin, MapStats } from '@sync/civic/press/map-pins';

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

/** The country's own frame, read off the desk's viewBox. */
const VIEWBOX = DESK_FRAME;

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;

/** translate(x y) scale(k) over the drawing - the whole country at k = 1. */
interface MapView {
  k: number;
  x: number;
  y: number;
}

const WHOLE_COUNTRY: MapView = { k: 1, x: 0, y: 0 };

/** No ledger, no pins: one stable empty list, so the follow effect does not refire. */
const NO_PINS: readonly MapPin[] = [];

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
 * The live map (docs/HOME_SHEETS.md §3.5), a `notch` sheet: the country
 * with each open topic pinned at its town, its zoom and its title cut into
 * the slab's corners and taken into its flow, so neither covers a pin;
 * beside it the ledger's figures, the chosen town's docket and the towns
 * as pills. The town follows the reader's locality until their hand picks
 * one. A ledger that could not be read is said in each tile, never drawn
 * as an empty country.
 */
export function IsraelMapDeskClient({
  locale = 'he',
  readings,
}: {
  locale?: Locale;
  /** The request's map read; null when the ledger could not be read. */
  readings: MapReadings | null;
}) {
  const t = COPY[locale];
  const b = BENTO_COPY[locale];
  const pins: readonly MapPin[] = readings?.pins ?? NO_PINS;
  const fmt = new Intl.NumberFormat(locale === 'he' ? 'he-IL' : 'en-GB');
  const numberLocale = locale === 'he' ? 'he-IL' : 'en-GB';
  /* Hottest town pre-renders (the server knows no reader), then the mount
     effect walks it home: the reader's own town if it has open topics,
     otherwise the active town nearest to it. A hand on the map outranks
     both - once the reader picks, the map stops following the locality. */
  const [active, setActive] = useState<string | null>(pins[0]?.name ?? null);
  const userPicked = useRef(false);
  const current = pins.find((p) => p.name === active) ?? pins[0] ?? null;

  useEffect(() => {
    const follow = () => {
      if (userPicked.current) return;
      const home = homePick(pins, getStoredMunicipality());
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
      const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1);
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
          })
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
      const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, (start.k * spread) / start.spread));
      setView(
        clampView({
          k,
          x: middle.x - k * start.cx,
          y: middle.y - k * start.cy,
        })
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
      })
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
    <Sheet composition="notch" label={t.headline} data-section={homeSectionAttr('map-desk')}>
      <Tile area="slab" kind="media" mark={1} className={stageTileClass}>
        {/* The zoom: for every hand that does not pinch, and for the keyboard.
            Cut into the corner, outside the drawing that takes the gestures. */}
        <Notch corner="top-end" mark={2}>
          <button
            type="button"
            className={styles.zoomBtn}
            onClick={() => zoomBy(1.6)}
            disabled={readings === null || view.k >= MAX_ZOOM}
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
        </Notch>

        {/* The country itself. The outline prints even with nothing on it:
            an empty map is the honest picture of an empty ledger. It opens
            under the hand - Gush Dan is a knot of pins at country scale and
            the reader has to be able to walk into it. */}
        <div className={styles.mapStage}>
          {readings === null ? (
            <Lede>{b.unreadable}</Lede>
          ) : (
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
                  .sort((a, b) => Number(a.name === active) - Number(b.name === active))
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
                      <circle className={styles.pinHalo} r={pinRadius(pin.count) + 4} />
                      <circle className={styles.pinCore} r={pinRadius(pin.count)} />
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
                            VIEWBOX.minX + VIEWBOX.width - 2 - 2 * LABEL_HALF - pin.x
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
          )}
        </div>

        <Notch corner="bottom-start" mark={3}>
          <Kicker>{t.kicker}</Kicker>
          <Title id="israel-map-headline" className={styles.headline}>
            {t.headline}
          </Title>
        </Notch>
      </Tile>

      <Tile area="a" kind="spot" mark={4} labelledBy="israel-map-headline">
        {readings === null ? (
          <Lede>{b.unreadable}</Lede>
        ) : (
          <dl className={styles.figures}>
            {mapFigures(readings.stats, t).map((figure) => (
              <div key={figure.key} className={styles.figure}>
                <dt className={styles.figureLabel}>{figure.label}</dt>
                <dd className={styles.figureNum}>
                  <CountUp value={figure.value} locale={numberLocale} withheld={b.withheld} />
                </dd>
              </div>
            ))}
          </dl>
        )}
      </Tile>

      {/* The chosen town's docket. aria-live so a keyboard reader hears the
          selection change the panel. */}
      <Tile area="b" mark={5}>
        <div className={styles.docket} aria-live="polite">
          {readings === null ? (
            <Lede>{b.unreadable}</Lede>
          ) : current === null ? (
            <Lede>{t.empty}</Lede>
          ) : (
            <>
              <TitleSm className={styles.docketTown}>
                <span key={current.name} className={styles.docketName}>
                  {current.name}
                </span>
                <span className={styles.docketCount}>{t.topicsUnit(current.count)}</span>
              </TitleSm>
              <PlanList rows={docketRows(current, t, (n) => fmt.format(n))} />
            </>
          )}
        </div>
        {readings === null ? null : (
          <Actions>
            {current === null ? (
              <Cta href={navHref(locale, t.emptyCta.href)} tone="primary" onward>
                {t.emptyCta.label}
              </Cta>
            ) : (
              <Cta href={municipalityHref(current.name, locale)} tone="secondary" onward>
                {t.deskLink} {current.name}
              </Cta>
            )}
          </Actions>
        )}
      </Tile>

      <Tile area="c" mark={6}>
        <Lede>{t.standfirst}</Lede>
        {pins.length > 0 ? (
          <ul className={pillsClass} aria-label={t.listLabel}>
            {pins.map((pin) => (
              <li key={pin.name}>
                <button
                  type="button"
                  className={pillClass}
                  aria-pressed={pin.name === active}
                  onClick={() => pick(pin.name)}
                >
                  {pin.name}
                  <span className={pillCountClass}>{fmt.format(pin.count)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p className={styles.legend} aria-hidden>
          <span className={styles.legendDot} /> {t.legendPin}
        </p>
      </Tile>
    </Sheet>
  );
}
