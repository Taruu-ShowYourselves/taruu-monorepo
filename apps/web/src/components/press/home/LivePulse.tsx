'use client';

import { useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { press } from '@sync/design-tokens/press';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { LIVE_PULSE_COPY } from '@sync/civic/press/LivePulse.copy';
import { countOf, formatCivicClock } from '@sync/civic/living-consensus/civic-format';
import { LEDGER } from '@sync/civic/living-consensus/params';
import type { Locale } from '@/lib/i18n';
import { useMotionAllowed } from '@/components/press/bento/motion';
import kit from '@/components/press/bento/Bento.module.css';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from '@/components/uikit/dialog';
import {
  LedgerDispatch,
  LedgerLegend,
  LedgerMap,
  LedgerReadout,
  LedgerStamp,
  LiveLedger,
} from './LiveLedger';
import styles from './LivePulse.module.css';

/** The hash that opens the live pulse from any page, the legacy masthead's door. */
export const LIVE_PULSE_HASH = '#live-dashboard';

const onHashChange = (change: () => void): (() => void) => {
  window.addEventListener('hashchange', change);
  return () => window.removeEventListener('hashchange', change);
};
const hashOpen = (): boolean => window.location.hash === LIVE_PULSE_HASH;
const serverClosed = (): boolean => false;

/** Closing drops the hash in place, so the address names the page again, and tells the store. */
function closeByHash(): void {
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, '', `${pathname}${search}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

const onSecond = (tick: () => void): (() => void) => {
  const id = setInterval(tick, 1000);
  return () => clearInterval(id);
};
/** The current second, so the snapshot holds still between ticks. */
const thisSecond = (): number => Math.floor(Date.now() / 1000) * 1000;
const noClock = (): null => null;

/** Israel time to the second; the server and the first paint print no time rather than a wrong one. */
function CivicClock({ locale }: { readonly locale: Locale }) {
  const now = useSyncExternalStore(onSecond, thisSecond, noClock);
  return (
    <time className={styles.clock} dateTime={now === null ? undefined : new Date(now).toISOString()}>
      {now === null ? BENTO_COPY[locale].withheld : formatCivicClock(now, locale)}
    </time>
  );
}

/**
 * The live pulse (docs/SITE_BENTO_LIVE.md §7): the events dashboard the bar
 * opens from any page through `#live-dashboard`, as one dialog over the
 * stage. It mounts its own live ledger only while open, read at once and
 * then every `LEDGER.pollSeconds`, and prints it with the home's own parts,
 * the readout, the map and its legend, and the dispatch, so the two can
 * never disagree. Its presence is motion's; with the motion
 * gate closed it appears and leaves at once.
 */
export function LivePulse({ locale }: { readonly locale: Locale }) {
  const open = useSyncExternalStore(onHashChange, hashOpen, serverClosed);
  const allowed = useMotionAllowed();
  const t = LIVE_PULSE_COPY[locale];
  const ledger = LEDGER_COPY[locale];
  const enter = allowed
    ? { duration: press.motion.durationRevealMs / 1000, ease: press.motion.ease }
    : { duration: 0 };

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : closeByHash())}>
      <AnimatePresence>
        {open ? (
          <DialogPortal forceMount>
            <DialogOverlay asChild forceMount>
              <motion.div
                initial={allowed ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: enter }}
                transition={enter}
              />
            </DialogOverlay>
            <DialogContent asChild forceMount>
              <motion.section
                initial={allowed ? { opacity: 0, y: '1.5rem' } : false}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: allowed ? '1.5rem' : 0, transition: enter }}
                transition={enter}
              >
                <header className={styles.head}>
                  <div className={styles.titling}>
                    <p className={kit.kicker}>{t.kicker}</p>
                    <DialogTitle className={`${kit.title} ${styles.title}`}>
                      {t.titleLead} <em className={styles.em}>{t.titleEm}</em>
                    </DialogTitle>
                    <DialogDescription className={`${kit.lede} ${styles.description}`}>
                      {t.description}
                    </DialogDescription>
                  </div>
                  <div className={styles.timing}>
                    <CivicClock locale={locale} />
                    <span className={styles.caption}>
                      {t.clockCaption(countOf(LEDGER.pollSeconds, locale))}
                    </span>
                  </div>
                  <DialogClose className={kit.cta} data-tone="secondary">
                    {t.close}
                  </DialogClose>
                </header>

                <LiveLedger initial={null}>
                  <div className={styles.body}>
                    <section className={styles.readout} aria-label={ledger.readoutLabel}>
                      <p className={kit.kicker}>{ledger.readoutLabel}</p>
                      <LedgerReadout locale={locale} />
                    </section>
                    <section className={styles.map} aria-label={ledger.mapKicker}>
                      <div className={styles.mapHead}>
                        <p className={kit.kicker}>{ledger.mapKicker}</p>
                        <LedgerStamp locale={locale} />
                      </div>
                      <div className={styles.mapField}>
                        <LedgerMap locale={locale} />
                      </div>
                      <LedgerLegend locale={locale} />
                    </section>
                    <section className={styles.dispatch} aria-label={ledger.dispatchKicker}>
                      <p className={kit.kicker}>{ledger.dispatchKicker}</p>
                      <p className={styles.note}>{ledger.dispatchNote}</p>
                      <LedgerDispatch locale={locale} />
                    </section>
                  </div>
                </LiveLedger>
              </motion.section>
            </DialogContent>
          </DialogPortal>
        ) : null}
      </AnimatePresence>
    </Dialog>
  );
}
