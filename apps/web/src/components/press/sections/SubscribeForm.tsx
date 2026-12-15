'use client';

import { useEffect, useRef, useState } from 'react';
import { animate, stagger } from 'animejs';
import { NewsButton } from '@/components/press/NewsButton';
import { pressShake } from '@/components/press/PressForm/PressForm';
import type { Locale } from '@/lib/i18n';
import styles from './SubscribeForm.module.css';
/* The footer's on-ink hover override lives with the footer that needs it. */
import colophonStyles from './Colophon.module.css';
import { SUBSCRIBE_FORM_COPY } from '@sync/civic/press/SubscribeForm.copy';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* Reserved example addresses (RFC 2606): the typing hint never shows an
   address that could belong to a real person. */
const PLACEHOLDER_EMAILS = ['noa@example.com', 'amit@example.org', 'shira@example.net'];

const TYPE_TICK_MS = 65;
const HOLD_TICKS = 26;
const GAP_TICKS = 7;

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface SubscribeFormProps {
  locale?: Locale;
  /**
   * `slab`: the colophon's ask, with its field mast and the press button.
   * `compact`: one line at the control height (the quiet footer); the submit
   * takes the caller's class, so it is the chrome's own control.
   */
  variant?: 'slab' | 'compact';
  submitClassName?: string;
}

/**
 * Colophon subscribe form. Placeholder types itself through real-looking
 * addresses, fields rise in on first view, rejection shakes, success lands
 * as a rotated press stamp.
 */
export function SubscribeForm({
  locale = 'he',
  variant = 'slab',
  submitClassName,
}: SubscribeFormProps) {
  const t = SUBSCRIBE_FORM_COPY[locale];
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'loading' | 'ok' | 'err'>('idle');
  const [msg, setMsg] = useState('');
  const [ph, setPh] = useState(PLACEHOLDER_EMAILS[0]);

  const rootRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const stampRef = useRef<HTMLParagraphElement>(null);
  const pausedRef = useRef(false);

  /* Entrance: rise-in stagger on first view. */
  useEffect(() => {
    const root = rootRef.current;
    if (!root || prefersReducedMotion()) return;
    const targets = Array.from(root.querySelectorAll<HTMLElement>('[data-rise]'));
    if (targets.length === 0) return;

    let played = false;
    const play = () => {
      if (played) return;
      played = true;
      animate(targets, {
        translateY: [16, 0],
        opacity: [0, 1],
        delay: stagger(90),
        duration: 620,
        ease: 'outExpo',
      });
    };

    if (typeof IntersectionObserver === 'undefined') {
      play();
      return;
    }
    targets.forEach((t) => {
      t.style.opacity = '0';
    });
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          play();
        }
      },
      { threshold: 0.3 }
    );
    io.observe(root);
    return () => io.disconnect();
  }, []);

  /* Typewriter placeholder; pauses while the field is focused or filled. */
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let i = 0;
    let pos = PLACEHOLDER_EMAILS[0].length;
    let dir: 1 | -1 = -1;
    let hold = HOLD_TICKS;

    const id = window.setInterval(() => {
      if (pausedRef.current) return;
      if (hold > 0) {
        hold -= 1;
        return;
      }
      pos += dir;
      if (pos >= PLACEHOLDER_EMAILS[i].length) {
        pos = PLACEHOLDER_EMAILS[i].length;
        dir = -1;
        hold = HOLD_TICKS;
      } else if (pos <= 0 && dir === -1) {
        pos = 0;
        dir = 1;
        i = (i + 1) % PLACEHOLDER_EMAILS.length;
        hold = GAP_TICKS;
      }
      setPh(PLACEHOLDER_EMAILS[i].slice(0, pos));
    }, TYPE_TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  /* Success: stamp slams in, then a single sheen sweep. */
  useEffect(() => {
    const stamp = stampRef.current;
    if (state !== 'ok' || !stamp || prefersReducedMotion()) return;
    animate(stamp, {
      scale: [1.5, 1],
      rotate: ['-7deg', '-2deg'],
      opacity: [0, 1],
      duration: 460,
      ease: 'outBack',
    });
    const sheen = stamp.querySelector<HTMLElement>('[data-sheen]');
    if (sheen) {
      animate(sheen, {
        translateX: ['-160%', '340%'],
        duration: 900,
        delay: 300,
        ease: 'inOutQuad',
      });
    }
  }, [state]);

  const fail = (text: string) => {
    setState('err');
    setMsg(text);
    pressShake(formRef.current);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = email.trim();
    if (!EMAIL_RE.test(v)) {
      fail(t.invalidEmail);
      return;
    }
    setState('loading');
    try {
      const r = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: v, source: 'homepage_cta', locale }),
      });
      const d = await r.json();
      if (d.success) {
        setState('ok');
        setMsg(d.message || t.successFallback);
        setEmail('');
      } else {
        fail(d.message || t.failFallback);
      }
    } catch {
      fail(t.networkFail);
    }
  };

  const valid = EMAIL_RE.test(email.trim());

  return (
    <div ref={rootRef} className={styles.wrap} data-variant={variant}>
      {state === 'ok' ? (
        <p ref={stampRef} className={styles.stamp} role="status">
          <span aria-hidden data-sheen className={styles.sheen} />
          <span className={styles.stampMark} aria-hidden>
            ✓
          </span>
          {msg}
        </p>
      ) : (
        <form ref={formRef} className={styles.form} onSubmit={submit} noValidate>
          {variant === 'slab' ? (
            <div className={styles.fieldMast} data-rise>
              <span className={styles.fieldKicker}>
                <span aria-hidden className={styles.cursor} />
                {t.fieldKicker}
              </span>
              <span
                className={styles.validity}
                data-show={email.length > 0 || undefined}
                data-on={valid || undefined}
                aria-hidden
              >
                OK
              </span>
            </div>
          ) : null}
          <div className={styles.slab} data-rise>
            <div className={styles.inputFrame}>
              <input
                className={styles.input}
                type="email"
                dir="ltr"
                placeholder={ph}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  pausedRef.current = e.target.value.length > 0;
                  if (state === 'err') setState('idle');
                }}
                onFocus={() => {
                  pausedRef.current = true;
                }}
                onBlur={() => {
                  pausedRef.current = email.length > 0;
                }}
                disabled={state === 'loading'}
                aria-label={t.emailLabel}
              />
              <span aria-hidden className={styles.bar} />
            </div>
            {variant === 'compact' && submitClassName ? (
              <button type="submit" className={submitClassName} disabled={state === 'loading'}>
                {state === 'loading' ? t.sending : t.submit}
              </button>
            ) : (
              <NewsButton
                type="submit"
                variant="red"
                size="lg"
                className={colophonStyles.btnOnInk}
                disabled={state === 'loading'}
              >
                {state === 'loading' ? (
                  <span className={styles.sending}>{t.sending}</span>
                ) : (
                  t.submit
                )}
              </NewsButton>
            )}
          </div>
        </form>
      )}
      {state === 'err' && (
        <p className={styles.err} role="alert">
          {msg}
        </p>
      )}
    </div>
  );
}
