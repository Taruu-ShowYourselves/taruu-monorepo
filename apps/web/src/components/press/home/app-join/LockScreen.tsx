'use client';

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type RefObject,
} from 'react';
import Image from 'next/image';
import type { AppJoinCopy } from '@sync/civic/press/AppJoin.copy';
import { ScoreText } from '@/components/uikit/score-text';
import type { Locale } from '@/lib/i18n';
import type { JoinNote, NotePart } from './app-join';
import {
  arrivalAfter,
  lockDayOf,
  lockTimeOf,
  minuteOf,
  PHONE,
  phoneStyle,
  untilNextMinute,
  type Arrival,
} from './lock-screen';
import { LOGO } from '@/components/press/bento/LogoMark';
import styles from './AppJoin.module.css';

/**
 * When the phone counts as seen: once its top has risen past the foot of
 * the screen by 30% of the screen's height (the root's foot drawn in), at
 * any height of the phone - a share of the phone itself could never show
 * once a reader's larger text makes it taller than the screen.
 */
const SEEN_AT = '0px 0px -30% 0px';

const PHONE_STYLE = phoneStyle(PHONE);

/** The reader's clock, turning each minute; nothing on the server, so the print never disagrees. */
const subscribeMinute = (onTurn: () => void): (() => void) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    timer = setTimeout(() => {
      onTurn();
      arm();
    }, untilNextMinute(Date.now()));
  };
  arm();
  return () => clearTimeout(timer);
};
const readMinute = (): number => minuteOf(Date.now());
const noMinute = (): null => null;

function useMinute(): number | null {
  return useSyncExternalStore(subscribeMinute, readMinute, noMinute);
}

/**
 * The notifications' arrival (docs/HOME_CANVAS_BUILD.md §4.9): once, when
 * the phone comes into view - on a phone it stands under the words - through
 * an IntersectionObserver and a CSS transition on the tokens. Reduced
 * motion, or no observer, keeps them still and all present, as the server
 * prints them.
 */
function useArrival(target: RefObject<Element | null>): Arrival {
  const [arrival, setArrival] = useState<Arrival>('still');

  useEffect(() => {
    const element = target.current;
    if (!element || typeof IntersectionObserver === 'undefined') return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let held: Arrival = 'still';
    let first = true;
    const observer = new IntersectionObserver(
      (entries) => {
        const next = arrivalAfter(
          held,
          entries.some((entry) => entry.isIntersecting),
          first
        );
        first = false;
        if (next !== held) {
          held = next;
          setArrival(next);
        }
        // Seen at first sight, or come in: nothing more to wait for.
        if (next !== 'waiting') observer.disconnect();
      },
      { rootMargin: SEEN_AT }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [target]);

  return arrival;
}

function Part({ part }: { readonly part: NotePart }) {
  return part.kind === 'score' ? <ScoreText score={part.score} /> : <>{part.text}</>;
}

/** Each notification's place in the arrival, read by its transition's delay. */
const noteAt = (index: number): CSSProperties => ({ ['--note-at' as string]: index });

interface LockScreenProps {
  readonly locale: Locale;
  readonly copy: AppJoinCopy['phone'];
  readonly notes: readonly JoinNote[];
}

/**
 * The app's lock screen (docs/HOME_CANVAS_BUILD.md §4.6): the reader's own
 * day and time, then the app's notifications. A drawing of a phone, in a
 * night region; its footprint is the phone's own, whatever it holds, so a
 * session or a clock arriving never moves the page.
 */
export function LockScreen({ locale, copy, notes }: LockScreenProps) {
  const device = useRef<HTMLDivElement>(null);
  const minute = useMinute();
  const arrival = useArrival(device);
  const at = minute === null ? undefined : new Date(minute).toISOString();

  return (
    <div className={styles.stage}>
      <div ref={device} className={styles.device} style={PHONE_STYLE}>
        <figure className={styles.phone} aria-label={copy.label} data-theme="dark">
          <div className={styles.screen}>
            <span className={styles.island} aria-hidden="true" />
            <p className={styles.time}>
              <time className={styles.day} dateTime={at}>
                {minute === null ? null : lockDayOf(minute, locale)}
              </time>
              <time className={styles.clock} dateTime={at}>
                {minute === null ? null : lockTimeOf(minute, locale)}
              </time>
            </p>
            <ol className={styles.notes} aria-label={copy.notes} data-arrival={arrival}>
              {notes.map((note, index) => (
                <li key={note.kind} className={styles.note} style={noteAt(index)}>
                  <Image
                    src={LOGO.src}
                    width={LOGO.size}
                    height={LOGO.size}
                    sizes="2.5rem"
                    alt=""
                    className={styles.icon}
                  />
                  <p className={styles.noteHead}>
                    <b className={styles.noteTitle}>{note.title}</b>
                    {note.when === null ? null : (
                      <span className={styles.noteWhen}>{note.when}</span>
                    )}
                  </p>
                  <p className={styles.noteBody}>
                    {note.body.map((part, index) => (
                      <Part key={index} part={part} />
                    ))}
                  </p>
                </li>
              ))}
            </ol>
            <span className={styles.homeBar} aria-hidden="true" />
          </div>
        </figure>
      </div>
    </div>
  );
}
