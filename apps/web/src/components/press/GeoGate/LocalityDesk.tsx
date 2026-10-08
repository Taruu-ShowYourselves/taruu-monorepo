'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MUNICIPALITY_GEO, municipalityFromCoords, municipalityFromText } from '@sync/shared';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { navRevealAttr } from '@sync/civic/press/nav-reveal';
import { easings } from '@sync/design-tokens/animations';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Arrow, srOnlyClass } from '@/components/press/bento/parts';
import {
  Action,
  Actions,
  Cta,
  Kicker,
  Lede,
  pillClass,
  pillsClass,
  searchFieldClass,
  searchRowClass,
  Title,
} from '@/components/press/bento/type';
import { plateOf } from '@/components/press/government/plates';
import { municipalityHref } from '@/components/uikit/municipality-link';
import { chime, primeChime } from '@/lib/feedback/chime';
import type { Locale } from '@/lib/i18n';
import {
  LOCALITY_EVENT,
  clearStoredMunicipality,
  getStoredMunicipality,
  LOCATE_OPTIONS,
  quickPicksFor,
  setStoredMunicipality,
} from '@/lib/locality';
import { LOCALITY_DESK_COPY } from './LocalityDesk.copy';
import styles from './LocalityDesk.module.css';

/**
 * The locality desk (docs/HOME_SHEETS.md §3.2) - where the reader says
 * which town's board they want - as a `split` sheet: the ask, the local
 * plate with the town field cut into it, the face's own action, and the
 * largest towns as picks.
 *
 * One state machine drives every tile. The ask face carries the field and
 * the locate; the confirm face, its yes and no; the settled face, the
 * board and the change. The picks stand in every face as the direct way to
 * name a town, and a busy locate disables them with the field. The first
 * render is the asking face; the stored town applies in an effect.
 *
 * It sits where its effect is visible: the municipal river above it
 * re-orders the moment a town is chosen (both desks listen for
 * LOCALITY_EVENT), and the map below turns to look at it.
 */

type Mode = 'settled' | 'choosing' | 'locating' | 'confirm';

/** The dock's own easing constant, as framer-motion spells it. */
const NP_EASE = easings.press;

export function LocalityDesk({ locale = 'he' }: { locale?: Locale }) {
  const t = LOCALITY_DESK_COPY[locale];
  const reduceMotion = useReducedMotion();
  /* The stored choice can only be read after mount, so the section renders its
     asking state on the server and settles once it knows. */
  const [home, setHome] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('choosing');
  const [town, setTown] = useState('');
  const [detected, setDetected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const apply = () => {
      const stored = getStoredMunicipality();
      setHome(stored);
      setMode(stored ? 'settled' : 'choosing');
    };
    apply();
    window.addEventListener(LOCALITY_EVENT, apply);
    return () => window.removeEventListener(LOCALITY_EVENT, apply);
  }, []);

  const textMatch = useMemo(
    () => (town.trim().length >= 2 ? municipalityFromText(town) : null),
    [town]
  );

  /* The blank's live reveal gets one pop per NEW match, not one per
     keystroke while the same match holds. */
  const lastMatch = useRef<string | null>(null);
  useEffect(() => {
    const name = textMatch?.name ?? null;
    if (name && name !== lastMatch.current) chime('pop');
    lastMatch.current = name;
  }, [textMatch]);

  /* Every commit path - chip, confirm-yes, typed submit - funnels here, so
     the tick lives in exactly one place. */
  const choose = (name: string) => {
    chime('tick');
    setStoredMunicipality(name);
    setTown('');
    setDetected(null);
    setError(null);
  };

  const locate = () => {
    if (!navigator.geolocation) {
      setError(t.errNoGeoSupport);
      return;
    }
    /* The confirm tick lands in the geolocation callback - an async
       continuation, not a gesture - so the context is woken on the click. */
    primeChime();
    setError(null);
    setMode('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const muni = municipalityFromCoords(pos.coords.latitude, pos.coords.longitude);
        if (muni) {
          // Never auto-commit a GPS guess - show it and let the reader confirm.
          chime('tick');
          setDetected(muni.name);
          setMode('confirm');
        } else {
          setMode('choosing');
          setError(t.errNoMatchNearby);
        }
      },
      () => {
        setMode('choosing');
        setError(t.errNoPermission);
      },
      LOCATE_OPTIONS
    );
  };

  const submitTown = (event: React.FormEvent) => {
    event.preventDefault();
    if (textMatch) choose(textMatch.name);
    else setError(t.errNoTextMatch);
  };

  const busy = mode === 'locating';
  /* One face per composition, coarser than `mode`: choosing and locating
     share a face, so the panel does not cross-fade against itself while the
     radar sweeps. */
  const face =
    mode === 'confirm' && detected ? 'confirm' : mode === 'settled' && home ? 'settled' : 'ask';

  const quickPicks = useMemo(() => quickPicksFor(home), [home]);

  /* The quiet way out of the face: back to the standing choice while
     changing it, or the whole country. Confirming has none - yes or no. */
  const quiet =
    face === 'confirm'
      ? null
      : face === 'ask' && home
        ? { label: t.cancel, run: () => setMode('settled') }
        : { label: t.readAll, run: () => clearStoredMunicipality() };

  const faceMotion = {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -6 },
    transition: { duration: reduceMotion ? 0 : 0.2, ease: NP_EASE },
  } as const;

  const radar = (
    <span className={styles.radar} data-sweeping={busy || undefined} aria-hidden>
      <span className={styles.radarRing} />
      <span className={styles.radarRing} />
      <span className={styles.radarDot} />
    </span>
  );

  return (
    <Sheet
      composition="split"
      label={t.askHeadline}
      data-section={homeSectionAttr('locality-desk')}
      data-locality-gate
      /* "hold": the pinned dock stands over this sheet while it is on
         screen and tucks away elsewhere - see Masthead's sentinel logic. */
      data-nav-reveal={navRevealAttr('locality-desk')}
    >
      {/* The ask. Never carries a control. */}
      <Tile area="text" kind="bare" mark={1}>
        <div className={styles.face} aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={face} className={styles.face} {...faceMotion}>
              <Kicker>{face === 'settled' ? t.settledKicker : t.kicker}</Kicker>
              {face === 'settled' && home ? (
                <>
                  <Title id="locality-desk-headline">
                    {t.settledLede}{' '}
                    {/* Keyed by value: the stamp plays once per new town,
                        not on every re-render of a standing choice. */}
                    <span key={home} className={styles.town}>
                      {home}
                    </span>
                  </Title>
                  <Lede>{t.settledNote}</Lede>
                </>
              ) : face === 'confirm' && detected ? (
                <>
                  <Title id="locality-desk-headline">
                    {t.confirmLede} <span className={styles.townRise}>{detected}</span>
                  </Title>
                  <Lede>{t.confirmAsk}</Lede>
                </>
              ) : (
                <>
                  <Title id="locality-desk-headline">{t.askHeadline}</Title>
                  <Lede>{t.askLede}</Lede>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </Tile>

      {/* The local plate, and on the ask face the town field cut into it:
          the native datalist, so no menu of its own overflows the plate. */}
      <PlateTile area="slab" plate={plateOf(locale, 'council')} mark={2}>
        {face === 'ask' ? (
          <Notch corner="top-center" mark={3}>
            <div className={styles.search}>
              <form className={searchRowClass} onSubmit={submitTown}>
                <label className={srOnlyClass} htmlFor="locality-town">
                  {t.townLabel}
                </label>
                <input
                  id="locality-town"
                  type="text"
                  className={searchFieldClass}
                  placeholder={t.townPlaceholder}
                  value={town}
                  disabled={busy}
                  onChange={(event) => {
                    setTown(event.target.value);
                    setError(null);
                  }}
                  list="locality-towns"
                  autoComplete="off"
                />
                <datalist id="locality-towns">
                  {MUNICIPALITY_GEO.map((m) => (
                    <option key={m.name} value={m.name} />
                  ))}
                </datalist>
                <Action type="submit" disabled={!textMatch || busy}>
                  {t.openBoard}
                </Action>
              </form>
              {textMatch && town.trim() !== textMatch.name ? (
                <p className={styles.match}>
                  {t.matchPrefix} {textMatch.name}
                </p>
              ) : null}
            </div>
          </Notch>
        ) : null}
      </PlateTile>

      {/* The face's own action. The live wrapper persists so assistive tech
          keeps its registration while the faces swap inside it. */}
      <Tile area="a" kind="spot" mark={4}>
        <div className={styles.face} aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={face} className={styles.face} {...faceMotion}>
              {face === 'settled' && home ? (
                <Actions>
                  <Cta href={municipalityHref(home, locale)} onward>
                    {t.openBoard}
                  </Cta>
                  <Action
                    tone="secondary"
                    onClick={() => {
                      setMode('choosing');
                      setError(null);
                    }}
                  >
                    {t.change}
                  </Action>
                </Actions>
              ) : face === 'confirm' && detected ? (
                <Actions>
                  <Action onClick={() => choose(detected)}>
                    {t.confirmYes}
                    <Arrow />
                  </Action>
                  <Action
                    tone="secondary"
                    onClick={() => {
                      setDetected(null);
                      setMode('choosing');
                    }}
                  >
                    {t.confirmNo}
                  </Action>
                </Actions>
              ) : (
                <>
                  <Actions>
                    <Action onClick={locate} disabled={busy} aria-busy={busy}>
                      {busy ? t.locating : t.locateCta}
                      {radar}
                    </Action>
                  </Actions>
                  <Lede>{t.privacy}</Lede>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        {error ? (
          <p className={styles.error} role="status">
            {error}
          </p>
        ) : null}
      </Tile>

      {/* The largest towns, one press away in every face. */}
      <Tile area="b" mark={5}>
        <Kicker>{t.or}</Kicker>
        <ul className={pillsClass} aria-label={t.quickPicksLabel}>
          {quickPicks.map((m) => (
            <li key={m.name}>
              <button
                type="button"
                className={pillClass}
                disabled={busy}
                onClick={() => choose(m.name)}
              >
                {m.name}
              </button>
            </li>
          ))}
        </ul>
        {quiet ? (
          <Actions>
            <Action tone="secondary" onClick={quiet.run}>
              {quiet.label}
            </Action>
          </Actions>
        ) : null}
      </Tile>
    </Sheet>
  );
}
