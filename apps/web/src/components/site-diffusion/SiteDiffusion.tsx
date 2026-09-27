'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { Locale } from '@/lib/i18n';
import { parseStyles, stylesUrlOf, type RestyleStyle } from '@/lib/site-diffusion/frame';
import type { PrintMetrics } from '@/lib/site-diffusion/print-metrics';
import { reconnectDelayMs } from '@/lib/living-consensus/live';
import { readPalette } from '@/lib/site-diffusion/palette';
import { SITE_DIFFUSION } from '@/lib/site-diffusion/params';
import { isRestylePath } from '@/lib/site-diffusion/policy';
import { CursorInk } from './CursorInk';
import { usePrintClock } from './usePrintClock';
import { PortalContainerContext, SiteRestyleContext } from './SiteDiffusionContext';
import { isRestyleSupported, useSiteRestyle, type RestyleStatus } from './useSiteRestyle';
import styles from './SiteDiffusion.module.css';

const COPY: Record<
  Locale,
  {
    toggle: string;
    off: string;
    label: string;
    disclosure: string;
    requestingLocal: string;
    status: Record<RestyleStatus, string>;
  }
> = {
  he: {
    toggle: 'עיצוב חי',
    off: 'כבוי',
    label: 'עיצוב חי של האתר',
    disclosure:
      'דפוס ריסו מודפס במכשיר הזה ותמונת הדף אינה יוצאת ממנו. בסגנונות האחרים תמונת הדף נשלחת לשירות העיצוב בכל רגע. דפי חשבון, תשלום וזיהוי לעולם אינם נלכדים.',
    requestingLocal: 'ממתין לאישור שיתוף הלשונית… ההדפסה נשארת במכשיר הזה.',
    status: {
      off: '',
      requesting: 'ממתין לאישור שיתוף הלשונית… תמונת הדף תישלח לשירות העיצוב.',
      connecting: 'מתחבר…',
      streaming: 'חי',
      reconnecting: 'מתחבר מחדש…',
      unsupported: 'לא נתמך בדפדפן הזה',
      denied: 'השיתוף לא אושר',
    },
  },
  en: {
    toggle: 'Live style',
    off: 'Off',
    label: 'Live site style',
    disclosure:
      'Riso prints on this device: the page picture never leaves it. The other styles send a picture of the page to the style service continuously. Account, payment and identity pages are never captured.',
    requestingLocal: 'Waiting for tab-share permission… printing stays on this device.',
    status: {
      off: '',
      requesting:
        'Waiting for tab-share permission… the page picture will go to the style service.',
      connecting: 'Connecting…',
      streaming: 'Live',
      reconnecting: 'Reconnecting…',
      unsupported: 'Not supported in this browser',
      denied: 'Sharing was not allowed',
    },
  },
};

interface SiteDiffusionProps {
  url: string;
  locale: Locale;
  children: ReactNode;
}

/**
 * Site Diffusion (docs/SITE_DIFFUSION.md): the whole site, shown live through
 * the chosen style. The page renders inside the site root - the only pixels
 * ever captured; the restyled frame is drawn over it, and the style control
 * sits outside both, so neither is ever captured back (R7). The page itself
 * never changes: every click, scroll and screen-reader path goes to it.
 */
export function SiteDiffusion({ url, locale, children }: SiteDiffusionProps) {
  const t = COPY[locale];
  const rootRef = useRef<HTMLDivElement | null>(null);
  const displayRef = useRef<HTMLCanvasElement | null>(null);
  const printRef = useRef<HTMLCanvasElement | null>(null);
  const debugRef = useRef<HTMLOutputElement | null>(null);
  const reducedMotion = useReducedMotion();
  const [catalogue, setCatalogue] = useState<RestyleStyle[]>([]);
  const [style, setStyle] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  const [debug, setDebug] = useState(false);
  // Dialogs and menus portal here, inside the captured root (R2a).
  const [portalHost, setPortalHost] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    setSupported(isRestyleSupported());
    setDebug(new URLSearchParams(window.location.search).has(SITE_DIFFUSION.printDebugParam));
  }, []);

  // The catalogue is what the service can render; a service still starting is asked again.
  useEffect(() => {
    const endpoint = stylesUrlOf(url);
    if (!endpoint) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const load = (attempt: number) => {
      fetch(endpoint)
        .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
        .then((body: unknown) => {
          if (!cancelled) setCatalogue(parseStyles(body));
        })
        .catch(() => {
          if (cancelled) return;
          retry = setTimeout(
            () => load(attempt + 1),
            reconnectDelayMs(attempt, {
              baseMs: SITE_DIFFUSION.reconnectBaseMs,
              maxMs: SITE_DIFFUSION.reconnectMaxMs,
            })
          );
        });
    };
    load(0);
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
    };
  }, [url]);

  const palette = useMemo(
    () =>
      supported
        ? readPalette((token) => getComputedStyle(document.documentElement).getPropertyValue(token))
        : null,
    [supported]
  );
  // A separated style prints on this device when it can (§3a); otherwise the service prints it.
  const printRow = catalogue.find((entry) => entry.id === style)?.print ?? null;
  const [printUnavailable, setPrintUnavailable] = useState(false);
  const local = printRow !== null && !printUnavailable;

  const restyle = useSiteRestyle({ url, rootRef, displayRef, style, reducedMotion, local });
  const { stop, invalidate: invalidateService } = restyle;
  const showMetrics = useCallback((metrics: PrintMetrics) => {
    const output = debugRef.current;
    if (!output) return;
    output.textContent = [
      `display ${metrics.displayFps.toFixed(0)} fps`,
      `capture ${metrics.captureFps.toFixed(0)} fps`,
      `input→print ${metrics.inputLatencyMs === null ? '–' : `${metrics.inputLatencyMs.toFixed(0)} ms`}`,
      metrics.latencySource ? `(${metrics.latencySource} clock)` : '',
    ].join(' · ');
  }, []);
  const printStatus = usePrintClock({
    stream: local ? restyle.stream : null,
    print: printRow,
    palette,
    rootRef,
    canvasRef: printRef,
    onMetrics: debug ? showMetrics : undefined,
  });
  useEffect(() => {
    if (printStatus === 'unavailable') setPrintUnavailable(true);
  }, [printStatus]);
  // A new route: nothing on either display belongs to it until a frame of it lands.
  const invalidate = useCallback(() => {
    invalidateService();
    printRef.current?.removeAttribute('data-fresh');
  }, [invalidateService]);
  const pathname = usePathname();
  const allowed = isRestylePath(pathname);

  // Before the new route paints: a private page ends the capture, any other
  // hides the overlay until a frame of the new page lands.
  useLayoutEffect(() => {
    if (allowed) {
      invalidate();
    } else {
      stop();
      setStyle(null);
    }
  }, [pathname, allowed, stop, invalidate]);

  const choose = (next: string | null) => {
    setStyle(next);
    if (next === null) restyle.stop();
    // Capture needs this click's user activation; ask only when not already sharing.
    else if (!restyle.active) void restyle.start();
  };

  const printing = local && printStatus === 'printing';
  const streaming = restyle.status === 'streaming' || printing;
  const localStatus: RestyleStatus =
    printStatus === 'failed' ? 'unsupported' : printing ? 'streaming' : 'connecting';
  const status = local && restyle.active ? localStatus : restyle.status;
  const statusText =
    status === 'requesting' && printRow !== null && !printUnavailable
      ? t.requestingLocal
      : t.status[status];

  return (
    <SiteRestyleContext.Provider value={restyle.active && style !== null}>
      <PortalContainerContext.Provider value={portalHost}>
        <div ref={rootRef} className={styles.root} data-site-root>
          {children}
          <div ref={setPortalHost} data-portal-host />
        </div>
      </PortalContainerContext.Provider>
      <canvas
        ref={displayRef}
        className={styles.display}
        aria-hidden
        data-streaming={restyle.status === 'streaming' || undefined}
      />
      <canvas
        ref={printRef}
        className={styles.print}
        aria-hidden
        data-streaming={printing || undefined}
      />
      {debug ? <output ref={debugRef} className={styles.printDebug} aria-hidden /> : null}
      <CursorInk
        rootRef={rootRef}
        palette={palette}
        active={streaming}
        reducedMotion={reducedMotion}
      />
      {supported && allowed && catalogue.length > 0 ? (
        <div
          className={styles.control}
          role="group"
          aria-label={t.label}
          aria-describedby="site-diffusion-disclosure"
        >
          <span className={styles.controlLabel} title={t.disclosure}>
            {t.toggle}
          </span>
          <span id="site-diffusion-disclosure" className={styles.disclosure}>
            {t.disclosure}
          </span>
          <button
            type="button"
            className={styles.chip}
            aria-pressed={style === null}
            onClick={() => choose(null)}
          >
            {t.off}
          </button>
          {catalogue.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={styles.chip}
              aria-pressed={style === entry.id}
              onClick={() => choose(entry.id)}
            >
              {entry.label[locale]}
            </button>
          ))}
          {statusText ? (
            <span className={styles.status} role="status" data-status={status}>
              {statusText}
            </span>
          ) : null}
        </div>
      ) : null}
    </SiteRestyleContext.Provider>
  );
}
