'use client';

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { MUNICIPALITY_GEO, municipalityFromCoords, municipalityFromText } from '@sync/shared';
import { GEO_GATE_COPY } from '@sync/civic/press/GeoGate.copy';
import { LOCALITY_DESK_COPY } from '@sync/civic/press/LocalityDesk.copy';
import { Arrow, srOnlyClass } from '@/components/press/bento/parts';
import {
  Action,
  Actions,
  ctaClass,
  Kicker,
  Lede,
  pillClass,
  pillsClass,
  searchFieldClass,
  searchRowClass,
  titleClass,
} from '@/components/press/bento/type';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from '@/components/uikit/dialog';
import { useLockPageScroll } from '@/hooks';
import { chime, primeChime } from '@/lib/feedback/chime';
import type { Locale } from '@/lib/i18n';
import {
  LOCALITY_REQUEST_EVENT,
  LOCATE_OPTIONS,
  dismissLocalityPrompt,
  isLocalityAnswered,
  isTown,
  quickPicksFor,
  setStoredMunicipality,
} from '@/lib/locality';
import { useAuth } from '@/providers/AuthProvider';
import styles from './GeoGate.module.css';

/**
 * A page that asks the question in its own flow (LocalityDesk, wherever a
 * running order prints it) asks it better: it shows what the answer changes
 * and stays to be changed again. Where one is mounted, the dialog leaves the
 * request to it.
 */
const PAGE_ASKS = '[data-locality-gate]';

/**
 * GeoGate - the site's locality dialog, mounted once inside the stage. It
 * never opens by itself: a visitor moving into a municipal scope sends
 * `requestLocality()`, and the dialog answers when the town is not known -
 * not stored on the device, not on a signed-in profile - and the session has
 * not said "not now". A profile's town cancels the request; a request that
 * lands while the session is still being read waits for it.
 *
 * Choosing a town stores it (`setStoredMunicipality`, which broadcasts
 * LOCALITY_EVENT to every desk that follows it) and closes. Escape, the
 * overlay and "not now" close it for the session. Focus returns to the
 * control that asked.
 */
export function GeoGate({ locale = 'he' }: { locale?: Locale }) {
  const { user, isLoading } = useAuth();
  const [open, setOpen] = useState(false);
  /** A request that arrived while the session was still being read. */
  const pending = useRef(false);
  /** The control that had focus when the dialog took it. */
  const opener = useRef<HTMLElement | null>(null);
  const profileKnows = isTown(user?.municipality ?? null);
  useLockPageScroll(open);

  useEffect(() => {
    const onRequest = (event: Event) => {
      if (profileKnows) {
        event.preventDefault();
        return;
      }
      if (isLoading) {
        pending.current = true;
        return;
      }
      if (!document.querySelector(PAGE_ASKS)) setOpen(true);
    };
    window.addEventListener(LOCALITY_REQUEST_EVENT, onRequest);
    return () => window.removeEventListener(LOCALITY_REQUEST_EVENT, onRequest);
  }, [isLoading, profileKnows]);

  /* The session resolved after a switch asked: answer it now, unless the
     town arrived some other way in the meantime. */
  useEffect(() => {
    if (isLoading || !pending.current) return;
    pending.current = false;
    if (profileKnows || isLocalityAnswered() || document.querySelector(PAGE_ASKS)) return;
    setOpen(true);
  }, [isLoading, profileKnows]);

  const choose = (name: string) => {
    setStoredMunicipality(name);
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) return;
        dismissLocalityPrompt();
        setOpen(false);
      }}
    >
      <DialogPortal>
        <DialogOverlay data-fit="ask" />
        <DialogContent
          data-fit="ask"
          data-lenis-prevent
          onOpenAutoFocus={() => {
            const active = document.activeElement;
            opener.current = active instanceof HTMLElement ? active : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener.current?.isConnected) opener.current.focus({ preventScroll: true });
            opener.current = null;
          }}
        >
          <LocalityAsk locale={locale} onChoose={choose} />
        </DialogContent>
      </DialogPortal>
    </Dialog>
  );
}

type Face = 'ask' | 'confirm';

/**
 * The dialog's column. Mounted with each opening, so every question starts
 * on the asking face with an empty field. One filled action per face: the
 * locate on the ask, the yes on the confirm.
 */
function LocalityAsk({
  locale,
  onChoose,
}: {
  readonly locale: Locale;
  readonly onChoose: (name: string) => void;
}) {
  const t = GEO_GATE_COPY[locale];
  const desk = LOCALITY_DESK_COPY[locale];
  const ids = useId();
  const [town, setTown] = useState('');
  const [locating, setLocating] = useState(false);
  const [detected, setDetected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const confirmYes = useRef<HTMLButtonElement>(null);
  const face: Face = detected ? 'confirm' : 'ask';

  const textMatch = useMemo(
    () => (town.trim().length >= 2 ? municipalityFromText(town) : null),
    [town]
  );
  const picks = useMemo(() => quickPicksFor(null), []);

  /* A face that swaps takes the focus with it: into the confirm, to its yes;
     back from it, to the field, since the reader said they would type. The
     first face is the dialog's to focus. */
  const shownFace = useRef<Face>('ask');
  useEffect(() => {
    if (face === shownFace.current) return;
    shownFace.current = face;
    (face === 'confirm' ? confirmYes.current : field.current)?.focus();
  }, [face]);

  /* Every commit - a pick, the confirm's yes, the typed town - lands here. */
  const choose = (name: string) => {
    chime('tick');
    onChoose(name);
  };

  const locate = () => {
    if (locating) return;
    if (!navigator.geolocation) {
      setError(desk.errNoGeoSupport);
      return;
    }
    /* The tick lands in the geolocation callback, not in a gesture, so the
       sound is woken on the press. */
    primeChime();
    setError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const muni = municipalityFromCoords(pos.coords.latitude, pos.coords.longitude);
        if (muni) {
          // Never auto-commit a GPS guess - show it and let the reader confirm.
          chime('tick');
          setDetected(muni.name);
        } else {
          setError(desk.errNoMatchNearby);
        }
      },
      () => {
        setLocating(false);
        setError(desk.errNoPermission);
      },
      LOCATE_OPTIONS
    );
  };

  const submitTown = (event: FormEvent) => {
    event.preventDefault();
    if (textMatch) choose(textMatch.name);
    else setError(desk.errNoTextMatch);
  };

  return (
    <div className={styles.ask}>
      <header className={styles.head}>
        <Kicker>{t.kicker}</Kicker>
        <DialogTitle className={titleClass}>{t.title}</DialogTitle>
        <DialogDescription asChild>
          <Lede>{t.why}</Lede>
        </DialogDescription>
      </header>

      {face === 'confirm' && detected ? (
        <div className={styles.confirm}>
          <p id={`${ids}-found`} className={styles.found}>
            {desk.confirmLede} <strong className={styles.town}>{detected}</strong>
            <br />
            {desk.confirmAsk}
          </p>
          <Actions>
            <button
              ref={confirmYes}
              type="button"
              className={ctaClass}
              data-tone="primary"
              aria-describedby={`${ids}-found`}
              onClick={() => choose(detected)}
            >
              {desk.confirmYes}
              <Arrow />
            </button>
            <Action tone="secondary" onClick={() => setDetected(null)}>
              {desk.confirmNo}
            </Action>
          </Actions>
        </div>
      ) : (
        <div className={styles.face}>
          <Action
            className={styles.locate}
            onClick={locate}
            aria-disabled={locating}
            aria-busy={locating}
          >
            {locating ? desk.locating : desk.locateCta}
          </Action>

          <div className={styles.field}>
            <form className={searchRowClass} onSubmit={submitTown}>
              <label className={srOnlyClass} htmlFor={`${ids}-town`}>
                {desk.townLabel}
              </label>
              <input
                ref={field}
                id={`${ids}-town`}
                type="text"
                className={searchFieldClass}
                placeholder={desk.townPlaceholder}
                value={town}
                onChange={(event) => {
                  setTown(event.target.value);
                  setError(null);
                }}
                list={`${ids}-towns`}
                autoComplete="off"
                enterKeyHint="go"
              />
              <datalist id={`${ids}-towns`}>
                {MUNICIPALITY_GEO.map((m) => (
                  <option key={m.name} value={m.name} />
                ))}
              </datalist>
              <Action type="submit" tone="secondary" disabled={!textMatch}>
                {t.choose}
              </Action>
            </form>
            {textMatch && town.trim() !== textMatch.name ? (
              <p className={styles.match}>
                {desk.matchPrefix} {textMatch.name}
              </p>
            ) : null}
            <p className={styles.status} role="status">
              {error}
            </p>
          </div>

          <div className={styles.picks}>
            <Kicker id={`${ids}-picks`}>{t.picksKicker}</Kicker>
            <ul className={pillsClass} aria-labelledby={`${ids}-picks`}>
              {picks.map((m) => (
                <li key={m.name}>
                  <button type="button" className={pillClass} onClick={() => choose(m.name)}>
                    {m.name}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <footer className={styles.foot}>
        <DialogClose className={styles.later}>{t.notNow}</DialogClose>
      </footer>
    </div>
  );
}
