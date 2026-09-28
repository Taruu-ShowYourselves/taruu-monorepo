'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePathname } from 'next/navigation';
import { breakpoints } from '@sync/design-tokens/spacing';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { Locale } from '@/lib/i18n';
import {
  parseRequests,
  parseStyles,
  stylesUrlOf,
  type RequestTerms,
  type RestyleStyle,
} from '@/lib/site-diffusion/frame';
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
    /*
     * The disclosure (R9), said before capture and composed from what the
     * catalogue says of each style: printed on this device (with or without a
     * reduced picture going out for the model's texture), or sent whole to
     * the style service - as every style is on a device that cannot print it.
     */
    printedHere: string;
    printedHereTextured: string;
    servedWhereUnprinted: string;
    servedAll: string;
    neverCaptured: string;
    requestingLocal: string;
    requestingTextured: string;
    status: Record<RestyleStatus, string>;
  }
> = {
  he: {
    toggle: 'עיצוב חי',
    off: 'כבוי',
    label: 'עיצוב חי של האתר',
    printedHere: 'הסגנונות מודפסים במכשיר הזה, ותמונת הדף נשארת בו.',
    printedHereTextured:
      'הסגנונות מודפסים במכשיר הזה, ותמונה מוקטנת של הדף נשלחת לשירות העיצוב בשביל המרקם.',
    servedWhereUnprinted:
      'סגנון שהמכשיר הזה אינו יכול להדפיס שולח את תמונת הדף לשירות העיצוב בכל רגע.',
    servedAll: 'הסגנונות שולחים את תמונת הדף לשירות העיצוב בכל רגע.',
    neverCaptured: 'דפי חשבון, תשלום וזיהוי לעולם אינם נלכדים.',
    requestingLocal: 'ממתין לאישור שיתוף הלשונית… ההדפסה נשארת במכשיר הזה.',
    requestingTextured:
      'ממתין לאישור שיתוף הלשונית… ההדפסה במכשיר הזה, ותמונה מוקטנת של הדף תישלח לשירות העיצוב.',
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
    printedHere: 'Styles print on this device, and the page picture stays on it.',
    printedHereTextured:
      'Styles print on this device, and a reduced picture of the page goes to the style service for their texture.',
    servedWhereUnprinted:
      'A style this device cannot print sends a picture of the page to the style service continuously.',
    servedAll: 'Styles send a picture of the page to the style service continuously.',
    neverCaptured: 'Account, payment and identity pages are never captured.',
    requestingLocal: 'Waiting for tab-share permission… printing stays on this device.',
    requestingTextured:
      'Waiting for tab-share permission… printing stays on this device; a reduced picture of the page goes to the style service.',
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
  // What a restyle request may carry (phase D); null until a service names it.
  const [requests, setRequests] = useState<RequestTerms | null>(null);
  const [style, setStyle] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  const [debug, setDebug] = useState(false);
  // The control folds to one button below the md breakpoint, so it never covers the page.
  const wide = useMediaQuery(`(min-width: ${breakpoints.md}px)`);
  // A reader's fold or unfold holds for the layout it was made in; a new layout starts at its own.
  const [expanded, setExpanded] = useState<{ readonly wide: boolean; readonly open: boolean }>();
  const open = expanded?.wide === wide ? expanded.open : wide;
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const chipsId = useId();
  const disclosureId = useId();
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
          if (cancelled) return;
          setCatalogue(parseStyles(body));
          setRequests(parseRequests(body));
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
  // A printed style (separated or blended) prints on this device when it can (§3a);
  // otherwise the service prints it.
  const printRow = catalogue.find((entry) => entry.id === style)?.print ?? null;
  const [printUnavailable, setPrintUnavailable] = useState(false);
  const local = printRow !== null && !printUnavailable;

  const restyle = useSiteRestyle({
    url,
    rootRef,
    displayRef,
    style,
    reducedMotion,
    local,
    requests,
  });
  const { stop, invalidate: invalidateService } = restyle;
  const showMetrics = useCallback((metrics: PrintMetrics) => {
    const output = debugRef.current;
    if (!output) return;
    // The same numbers, machine-read by the unattended R12 measurement (tests/e2e).
    output.dataset.displayFps = String(metrics.displayFps);
    output.dataset.captureFps = String(metrics.captureFps);
    output.dataset.latencyMs = String(metrics.inputLatencyMs ?? '');
    output.dataset.textureFps = String(metrics.textureFps ?? '');
    output.dataset.textureLagMs = String(metrics.textureLagMs ?? '');
    output.textContent = [
      `display ${metrics.displayFps.toFixed(0)} fps`,
      `capture ${metrics.captureFps.toFixed(0)} fps`,
      `input→print ${metrics.inputLatencyMs === null ? '–' : `${metrics.inputLatencyMs.toFixed(0)} ms`}`,
      metrics.latencySource ? `(${metrics.latencySource} clock)` : '',
      metrics.textureFps === null ? '' : `texture ${metrics.textureFps.toFixed(0)} fps`,
      metrics.textureLagMs === null ? '' : `model round trip ${metrics.textureLagMs.toFixed(0)} ms`,
    ]
      .filter(Boolean)
      .join(' · ');
  }, []);
  const { status: printStatus, invalidate: invalidatePrint } = usePrintClock({
    stream: local ? restyle.stream : null,
    print: printRow,
    url,
    style,
    reducedMotion,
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
    invalidatePrint();
    printRef.current?.removeAttribute('data-fresh');
  }, [invalidateService, invalidatePrint]);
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

  // Folding hides the chip that may hold focus: focus goes back to the fold's own button.
  const fold = () => {
    setExpanded({ wide, open: false });
    toggleRef.current?.focus();
  };

  const choose = (next: string | null) => {
    setStyle(next);
    // Folded, the choice closes the chips so the restyled page is in view.
    if (!wide) fold();
    if (next === null) restyle.stop();
    // Capture needs this click's user activation; ask only when not already sharing.
    else if (!restyle.active) void restyle.start();
  };

  const printing = local && printStatus === 'printing';
  const streaming = restyle.status === 'streaming' || printing;
  const localStatus: RestyleStatus =
    printStatus === 'failed' ? 'unsupported' : printing ? 'streaming' : 'connecting';
  const status = local && restyle.active ? localStatus : restyle.status;
  // What leaves this device, said before capture (R9).
  const printedAny = catalogue.some((entry) => entry.print !== undefined);
  const textured = catalogue.some((entry) => entry.print?.texture !== undefined);
  const statusText =
    status === 'requesting' && printRow !== null && !printUnavailable
      ? printRow.texture
        ? t.requestingTextured
        : t.requestingLocal
      : t.status[status];
  const disclosure = [
    ...(printedAny
      ? [textured ? t.printedHereTextured : t.printedHere, t.servedWhereUnprinted]
      : [t.servedAll]),
    t.neverCaptured,
  ].join(' ');
  const controlShown = supported && allowed && catalogue.length > 0;

  return (
    <SiteRestyleContext.Provider value={restyle.active && style !== null}>
      <PortalContainerContext.Provider value={portalHost}>
        <div
          ref={rootRef}
          className={styles.root}
          data-site-root
          data-control={controlShown || undefined}
        >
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
      {controlShown ? (
        <div
          className={styles.control}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !open) return;
            fold();
          }}
        >
          <button
            ref={toggleRef}
            type="button"
            className={styles.toggle}
            aria-expanded={open}
            aria-controls={chipsId}
            title={disclosure}
            onClick={() => setExpanded({ wide, open: !open })}
          >
            <span className={styles.controlLabel}>{t.toggle}</span>
            <span className={styles.current}>
              {catalogue.find((entry) => entry.id === style)?.label[locale] ?? t.off}
            </span>
          </button>
          <span id={disclosureId} className={styles.disclosure}>
            {disclosure}
          </span>
          <div
            id={chipsId}
            className={styles.chips}
            role="group"
            aria-label={t.label}
            aria-describedby={disclosureId}
            hidden={!open}
          >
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
                data-style-id={entry.id}
                onClick={() => choose(entry.id)}
              >
                {entry.label[locale]}
              </button>
            ))}
          </div>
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
