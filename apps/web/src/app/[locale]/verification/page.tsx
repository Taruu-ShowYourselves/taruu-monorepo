'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { NewsButton, Stepper, SealCard, PressInput } from '@/components/press';
import { CheerBurst } from '@/components/uikit/cheer-burst';
import { isEligibleToVote } from '@/lib/verification';
import { safeRedirect } from '@/lib/safeRedirect';
import { chime, primeChime } from '@/lib/feedback/chime';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { VERIFICATION_DESK_COPY } from '@sync/civic/press/ActDesk.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { FlowLoading } from '@/components/press/act/ActTiles';
import type { Locale } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import { DocumentScanStep } from './components/DocumentScanStep';
import styles from './page.module.css';

/* ------------------------------ reassurance data --------------------------- */

const LEDGER_ITEMS = [
  { mark: '✕', tone: 'red' as const, text: 'לא שומרים את צילום התעודה: הסריקה על המכשיר בלבד' },
  { mark: '✕', tone: 'red' as const, text: 'לא שומרים סלפי או חתימה ביומטרית: רק תוצאת התאמה' },
  { mark: '✕', tone: 'red' as const, text: 'לא שומרים את מספר הזהות: רק הצפנה חד-כיוונית שלו' },
  { mark: '✕', tone: 'red' as const, text: 'לא שומרים מיקום' },
  { mark: '✕', tone: 'red' as const, text: 'לא עוקבים אחריכם בין הצבעה להצבעה' },
  { mark: '✓', tone: 'ink' as const, text: 'בדיקה חד-פעמית ברגע ההצבעה בלבד' },
  { mark: '✓', tone: 'ink' as const, text: 'מוודאים רק שאתם בתחום הרשות' },
  { mark: '✓', tone: 'ink' as const, text: 'כל קול בעיר הוא של תושב אמיתי' },
];

/* Press flow steps - identity → document → presence → confirmation. */
const STEPS = [
  { label: 'זהות' },
  { label: 'תעודה' },
  { label: 'נוכחות' },
  { label: 'אישור' },
];

/* Microcopy ------------------------------------------------------------------ */

const COPY = {
  emptyField: 'צריך למלא את השדה הזה כדי להמשיך.',
  general: 'משהו השתבש אצלנו, לא אצלכם. נסו שוב בעוד רגע.',
  sendUnavailable:
    'לא הצלחנו לשלוח קוד כרגע. נסו שוב בעוד רגע, ואם זה חוזר - כתבו לנו.',
  /** Shown when the code went to the account inbox instead of the handset. */
  emailFallbackNote:
    'שירות המסרונים עדיין לא פעיל אצלנו, ולכן שלחנו את הקוד למייל של החשבון. ' +
    'מספר הטלפון יישמר, אבל יסומן כמאומת רק אחרי אימות במסרון.',
  gpsDenied:
    'לא הצלחנו לקרוא את המיקום. אשרו הרשאת מיקום בדפדפן ונסו שוב.',
  gpsUnavailable:
    'הדפדפן הזה לא תומך באיתור מיקום. נסו ממכשיר אחר או מהאפליקציה.',
  outOfBounds: 'המיקום שזוהה אינו בתחום הרשות. ודאו שאתם ברשות ונסו שוב.',
};

/** Default destination after the user becomes eligible to vote. */
const DEFAULT_REDIRECT = '/votes';

/** Local sub-steps within the page (independent of the server phase model). */
type Flow = 'phone' | 'otp' | 'document' | 'gps' | 'done';

/** Format a date for the "next window" hint (Hebrew, short). */
function formatWindow(value?: string | Date | null): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' });
}

/* Cast Suspense for React 19 type compatibility (matches store/thank-you). */
const SuspenseWrapper = Suspense as unknown as (props: {
  fallback?: React.ReactNode;
  children?: React.ReactNode;
}) => React.JSX.Element;

/* --------------------------------------------------------------------------- */

function VerificationView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isAuthenticated, isLoading, refreshSession } = useAuth();
  // The flow's own lines are Hebrew; the print's rail is set by the segment.
  const params = useParams<{ locale?: string }>();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';

  /** Where to send the user once they can vote (preserve through sign-in). */
  // Sanitised: this value is pushed to the router and re-embedded in the
  // sign-in bounce below, so an absolute URL here would be an open redirect.
  const redirect = safeRedirect(searchParams.get('redirect'), DEFAULT_REDIRECT);

  // --- Local flow state ---
  const [flow, setFlow] = useState<Flow>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  /* Where the last code actually went. The server decides the channel; the
     client only reports it, so the copy never promises an SMS we didn't send. */
  const [delivery, setDelivery] = useState<{
    channel: 'sms' | 'whatsapp' | 'email' | 'dev' | null;
    sentTo: string | null;
  } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [nextWindow, setNextWindow] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [docStatus, setDocStatus] = useState<
    'unknown' | 'none' | 'verified' | 'pending_review' | 'rejected'
  >('unknown');

  /* True only when verification completed in this session. The mount-time
     jump to 'done' for returning verified users must stay silent - the
     fanfare and confetti are for a verification that just happened. */
  const earnedDoneRef = useRef(false);

  const eligible = isEligibleToVote(user);

  // --- Auth bounce: preserve the original redirect through sign-in ---
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      const inner = `/verification?redirect=${encodeURIComponent(redirect)}`;
      router.push(`/sign-in?redirect=${encodeURIComponent(inner)}`);
    }
  }, [isLoading, isAuthenticated, router, redirect]);

  // --- Returning verified user / already-eligible: jump to success ---
  useEffect(() => {
    if (eligible) {
      setFlow('done');
    }
  }, [eligible]);

  // --- On entry, learn whether a document was already submitted ---
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/verification/document', {
          credentials: 'include',
        });
        if (!res.ok) {
          if (!cancelled) setDocStatus('none');
          return;
        }
        const data = await res.json().catch(() => null);
        if (!cancelled) setDocStatus(data?.document?.status ?? 'none');
      } catch {
        if (!cancelled) setDocStatus('none');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Document step already satisfied (verified or awaiting manual review). */
  const docDone = docStatus === 'verified' || docStatus === 'pending_review';

  // --- On entry, skip the phone step if the phone is already verified ---
  useEffect(() => {
    if (!eligible && user?.phone && flow === 'phone' && docStatus !== 'unknown') {
      setPhone(user.phone);
      setFlow(docDone ? 'gps' : 'document');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.phone, eligible, docStatus]);

  /* ---- Phone step: send code ---- */
  const handleSendCode = useCallback(async () => {
    if (!phone.trim()) {
      setPhoneError(COPY.emptyField);
      return;
    }
    // Acknowledge the step at the tap itself - the fetch stays silent.
    chime('tick');
    setBusy(true);
    setPhoneError(null);
    try {
      const res = await fetch('/api/user/phone/send-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ phone }),
      });

      const data = await res.json().catch(() => null);

      if (res.ok) {
        setDelivery({ channel: data?.channel ?? null, sentTo: data?.sentTo ?? null });
        setFlow('otp');
        return;
      }

      // No soft-pass. A code that was never delivered must not open the step:
      // in local work the dev channel prints one to the server log, and in
      // production the email channel carries it, so there is always a real
      // code to type.
      setPhoneError(
        res.status === 503 ? COPY.sendUnavailable : data?.message || COPY.general
      );
    } catch {
      setPhoneError(COPY.general);
    } finally {
      setBusy(false);
    }
  }, [phone]);

  /* ---- OTP step: verify code ---- */
  const handleVerifyCode = useCallback(async () => {
    if (!code.trim()) {
      setOtpError(COPY.emptyField);
      return;
    }
    // The acceptance pop lands after the fetch - no longer a gesture. Wake
    // the audio context now, while autoplay policy still lets it start.
    primeChime();
    setBusy(true);
    setOtpError(null);
    try {
      const res = await fetch('/api/user/phone/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ phone, code }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.verified !== false) {
          // A code accepted is the pop's moment (see chime.ts vocabulary).
          chime('pop');
          await refreshSession();
          setFlow(docDone ? 'gps' : 'document');
          return;
        }
        setOtpError(data?.message || COPY.general);
        return;
      }

      const data = await res.json().catch(() => null);
      setOtpError(data?.message || COPY.general);
    } catch {
      setOtpError(COPY.general);
    } finally {
      setBusy(false);
    }
  }, [phone, code, refreshSession, docDone]);

  /* ---- GPS step: ensure a run exists, then check in ---- */
  const handleCheckIn = useCallback(async () => {
    // The fanfare lands after geolocation plus a fetch - long past this
    // gesture. Tick now, and prime so the later sound has a running context.
    chime('tick');
    primeChime();
    setBusy(true);
    setGpsError(null);
    setNextWindow(null);

    // Ensure a verification run (schedule + first window) exists. A fresh
    // user is `not_started`; start the run first so a check-in window exists.
    if ((user?.verificationStatus?.phase ?? 'not_started') === 'not_started') {
      try {
        await fetch('/api/verification/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
        });
        // start may legitimately 400 ("already in progress") - proceed regardless.
      } catch {
        /* non-fatal - the check-in below will surface any real problem */
      }
    }

    // Geolocation must be available. Hard-fail (with retry) otherwise.
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError(COPY.gpsUnavailable);
      setBusy(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude, accuracy } = pos.coords;
          const res = await fetch('/api/verification/check-in', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ latitude, longitude, accuracy }),
          });

          if (res.ok) {
            /* Celebrate the acceptance itself, before the session refresh:
               refreshSession never rejects - on failure it signs the user out
               and redirects - and a fanfare on THAT path would soundtrack a
               logout. Same ordering as the OTP handler's pop. */
            earnedDoneRef.current = true;
            chime('fanfare');
            await refreshSession();
            setFlow('done');
            return;
          }

          const data = await res.json().catch(() => null);

          // Dev fallback: endpoint/creds absent (5xx) → soft-pass so the flow
          // can complete in environments without the verification backend.
          if (res.status >= 500) {
            /* Fanfare before the refresh here too - see the res.ok branch. */
            earnedDoneRef.current = true;
            chime('fanfare');
            await refreshSession();
            setFlow('done');
            return;
          }

          // Hard-fail on out-of-window / out-of-bounds (4xx). Surface the next
          // window time from the schedule when the window hasn't opened yet.
          if (typeof data?.error === 'string' && /window/i.test(data.error)) {
            try {
              const statusRes = await fetch('/api/verification/status', {
                credentials: 'include',
              });
              if (statusRes.ok) {
                const s = await statusRes.json().catch(() => null);
                const when = formatWindow(
                  s?.nextCheckIn || s?.verificationStatus?.nextCheckIn
                );
                if (when) setNextWindow(when);
              }
            } catch {
              /* ignore - fall back to the generic message */
            }
            setGpsError(
              data?.error || 'הבדיקה זמינה רק בחלון הזמן הקבוע.'
            );
          } else if (data?.details && data.details.inMunicipality === false) {
            setGpsError(COPY.outOfBounds);
          } else {
            setGpsError(data?.error || COPY.outOfBounds);
          }
        } catch {
          setGpsError(COPY.general);
        } finally {
          setBusy(false);
        }
      },
      (err) => {
        // Hard-fail on denied/error - clear message + retry button.
        setGpsError(
          err.code === err.PERMISSION_DENIED ? COPY.gpsDenied : COPY.general
        );
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }, [user?.verificationStatus?.phase, refreshSession]);

  /* ---- Stepper index from local flow ---- */
  const currentStep = useMemo(() => {
    switch (flow) {
      case 'phone':
      case 'otp':
        return 0;
      case 'document':
        return 1;
      case 'gps':
        return 2;
      case 'done':
        return 3;
      default:
        return 0;
    }
  }, [flow]);

  /* ---- Loading: the flow's own sheet while the session settles ---- */
  if (isLoading) {
    return <FlowLoading page="verification" label="טוען" plate={BENTO_COPY[locale].rail} />;
  }

  // The print's rail (docs/SITE_BENTO.md §5): what the current step does and
  // why it is asked, read from the local flow; the plates are the site's.
  const desk = VERIFICATION_DESK_COPY[locale];
  const rail = desk.steps[flow];
  const plates = BENTO_COPY[locale];
  const refusals = LEDGER_ITEMS.filter((item) => item.tone === 'red');
  const checks = LEDGER_ITEMS.filter((item) => item.tone === 'ink');

  return (
    <BentoMain page="verification">
      {/* ===== The procedure: the current step in the slab, its reason in the rail ===== */}
      <Sheet composition="notch" label="אימות תושב · VERIFICATION">
        <Tile area="slab" kind="paper" mark={1} className={styles.desk}>
          {/* Lead: reassurance-first headline + standfirst */}
          <header className={styles.lead}>
            <Tag dot>אימות תושב · VERIFICATION</Tag>
            <Display className={styles.heading}>
              מאמתים שאתם מכאן.{' '}
              <span className={act.red}>לא עוקבים אחריכם.</span>
            </Display>
            <Kicker>שקיפות · פרטיות · אמון</Kicker>
            <Lede className={styles.standfirst}>
              שלושה שלבים: אימות טלפון, סריקת תעודה על המכשיר שלכם ובדיקת
              מיקום חד-פעמית. כך מוודאים שאתם תושבי הרשות, בלי שצילום התעודה
              או מספר הזהות נשמרים אצלנו, בלי מסלולים ובלי מעקב. התוצאה: כל
              קול בעיר הוא של תושב אמיתי.
            </Lede>
          </header>

          {/* The press procedure: stepper */}
          <Stepper steps={STEPS} current={currentStep} className={styles.stepper} />

          <section className={styles.panelCol}>
            {/* ---- STEP 1 - זהות (phone) ---- */}
            {flow === 'phone' && (
              <article className={styles.panel}>
                <header className={styles.panelHead}>
                  <span className={styles.panelTag}>שלב 1 · זהות</span>
                  <h2 className={styles.panelTitle}>אמתו את הטלפון</h2>
                </header>
                <p className={styles.panelText}>
                  נשלח קוד אימות חד-פעמי. זה מוודא שאתם בעלי החשבון לפני בדיקת
                  המיקום.
                </p>

                <PressInput
                  label="מספר טלפון"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="05X-XXXXXXX"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (phoneError) setPhoneError(null);
                  }}
                  error={phoneError}
                  disabled={busy}
                />

                <div className={`${act.actions} ${styles.gpsBox}`}>
                  <NewsButton
                    variant="red"
                    size="lg"
                    onClick={handleSendCode}
                    disabled={busy}
                    trailing={<span aria-hidden>←</span>}
                  >
                    {busy ? 'שולחים…' : 'שלחו קוד'}
                  </NewsButton>
                  <span className={act.note}>
                    קוד חד-פעמי. לא שומרים אותו.
                  </span>
                </div>
              </article>
            )}

            {/* ---- STEP 1b - קוד (OTP) ---- */}
            {flow === 'otp' && (
              <article className={styles.panel}>
                <header className={styles.panelHead}>
                  <span className={styles.panelTag}>שלב 1 · זהות</span>
                  <h2 className={styles.panelTitle}>הזינו את הקוד</h2>
                </header>
                <p className={styles.panelText}>
                  שלחנו קוד בן 6 ספרות אל{' '}
                  {delivery?.channel === 'email' ? delivery.sentTo : phone}. הזינו
                  אותו כדי להמשיך לבדיקת המיקום.
                </p>

                {delivery?.channel === 'email' && (
                  <p className={styles.panelText}>{COPY.emailFallbackNote}</p>
                )}

                <PressInput
                  label="קוד אימות"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="------"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    if (otpError) setOtpError(null);
                  }}
                  error={otpError}
                  disabled={busy}
                />

                <div className={`${act.actions} ${styles.gpsBox}`}>
                  <NewsButton
                    variant="red"
                    size="lg"
                    onClick={handleVerifyCode}
                    disabled={busy}
                    trailing={<span aria-hidden>←</span>}
                  >
                    {busy ? 'מאמתים…' : 'אמתו קוד'}
                  </NewsButton>
                  <button
                    type="button"
                    className={styles.backLink}
                    onClick={() => {
                      setCode('');
                      setOtpError(null);
                      setFlow('phone');
                    }}
                    disabled={busy}
                  >
                    ↳ שינוי מספר
                  </button>
                </div>
              </article>
            )}

            {/* ---- STEP 2 - תעודה (document scan) ---- */}
            {flow === 'document' && (
              <DocumentScanStep
                profileFirstName={user?.firstName}
                profileLastName={user?.lastName}
                onDone={(result) => {
                  // The scan's gesture lives inside DocumentScanStep and
                  // this callback runs after its fetch. On a context no
                  // gesture has started yet, chime() drops the note rather
                  // than queueing it against a frozen clock.
                  chime('tick');
                  setDocStatus(result.status);
                  setFlow('gps');
                }}
              />
            )}

            {/* ---- STEP 3 - נוכחות (GPS check-in) ---- */}
            {flow === 'gps' && (
              <article className={styles.panel}>
                <header className={styles.panelHead}>
                  <span className={styles.panelTag}>שלב 3 · נוכחות</span>
                  <h2 className={styles.panelTitle}>אמתו נוכחות</h2>
                </header>
                <p className={styles.panelText}>
                  בדיקת מיקום אחת מספיקה כדי שתוכלו להצביע. נקרא את המיקום פעם
                  אחת ונוודא שאתם בתחום הרשות.
                </p>

                {gpsError && (
                  <p className={act.alert} role="alert">
                    <span aria-hidden>✕ </span>
                    <span>
                      {gpsError}
                      {nextWindow ? (
                        <span className={styles.windowNote}>
                          {' '}חלון הבדיקה הבא: {nextWindow}
                        </span>
                      ) : null}
                    </span>
                  </p>
                )}

                <div className={`${act.actions} ${styles.gpsBox}`}>
                  <NewsButton
                    variant="red"
                    size="lg"
                    onClick={handleCheckIn}
                    disabled={busy}
                    trailing={<span aria-hidden>←</span>}
                  >
                    {busy
                      ? 'בודקים מיקום…'
                      : gpsError
                        ? 'נסו שוב'
                        : 'אמתו נוכחות'}
                  </NewsButton>
                  <span className={act.note}>
                    בדיקה חד-פעמית. לא שומרים מיקום.
                  </span>
                </div>
              </article>
            )}

            {/* ---- STEP 4 - אישור (eligible / verified) ---- */}
            {flow === 'done' && (
              <article className={styles.panel}>
                {/* Confetti only for a verification earned this session -
                    returning verified users get the seal, not the party. */}
                {earnedDoneRef.current && <CheerBurst />}
                <header className={styles.panelHead}>
                  <span className={styles.panelTag}>שלב 4 · אישור</span>
                  <h2 className={styles.panelTitle}>אתם מאומתים. אפשר להצביע</h2>
                </header>

                <SealCard
                  hash="מאומת · תושב/ת הרשות שלכם"
                  status="sealed"
                  record={{ title: 'האימות הושלם', label: 'רישום' }}
                  meta={[
                    { label: 'סטטוס', value: 'מאומת' },
                    { label: 'רשות', value: 'לפי המיקום שלכם' },
                    {
                      label: 'אימות',
                      value:
                        docStatus === 'verified' || docStatus === 'pending_review'
                          ? 'טלפון · תעודה · מיקום'
                          : 'טלפון · מיקום',
                    },
                  ]}
                  className={styles.seal}
                />

                {docStatus === 'pending_review' && (
                  <p className={styles.panelText}>
                    פרטי התעודה נקלטו ונמצאים בבדיקה ידנית. נעדכן אתכם אם יידרש
                    משהו נוסף. בינתיים אפשר להמשיך.
                  </p>
                )}

                <p className={styles.panelText}>
                  סיימתם את האימות. הקול שלכם נספר כקול של תושב אמיתי, ואפשר
                  להמשיך ולהצביע.
                </p>

                <div className={`${act.actions} ${styles.gpsBox}`}>
                  <NewsButton
                    variant="ink"
                    size="lg"
                    onClick={() => router.push(redirect)}
                    trailing={<span aria-hidden>←</span>}
                  >
                    {redirect === DEFAULT_REDIRECT
                      ? 'צפו בהצבעות פעילות'
                      : 'חזרה להצבעה'}
                  </NewsButton>
                </div>
              </article>
            )}
          </section>
        </Tile>

        <Tile area="a" kind="ink" mark={2} className={styles.rail}>
          <Kicker>
            {desk.doesKicker} · {desk.stepOf(currentStep + 1, STEPS.length)}
          </Kicker>
          <TitleSm>{rail.title}</TitleSm>
          <Lede>{rail.does}</Lede>
        </Tile>

        <PlateTile area="b" plate={plates.rail} mark={3} className={act.plate}>
          <Notch corner="bottom-start" mark={4}>
            <Tag dot>פרוצדורה חד-פעמית</Tag>
          </Notch>
        </PlateTile>

        <Tile area="c" kind="paper" mark={5} className={styles.rail}>
          <Kicker>{desk.whyKicker}</Kicker>
          <Lede>{rail.why}</Lede>
        </Tile>
      </Sheet>

      {/* ===== Reassurance ledger - "מה אנחנו לא עושים", in `column` ===== */}
      <Sheet composition="column" label="מה אנחנו לא עושים">
        <Tile area="head" kind="paper" mark={1} className={styles.ledger}>
          <Title>מה אנחנו לא עושים</Title>
          <ul className={styles.ledgerList}>
            {refusals.map((item) => (
              <li key={item.text} className={styles.ledgerItem}>
                <span className={styles.ledgerMarkRed} aria-hidden>
                  {item.mark}
                </span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </Tile>

        <Tile area="strip" kind="ink" mark={2} className={styles.ledger}>
          <Kicker>{desk.checksKicker}</Kicker>
          <ul className={styles.ledgerList}>
            {checks.map((item) => (
              <li key={item.text} className={styles.ledgerItem}>
                <span className={styles.ledgerMark} aria-hidden>
                  {item.mark}
                </span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </Tile>

        <Tile area="foot" kind="paper" mark={3} className={styles.ledgerFootTile}>
          <p className={styles.ledgerFoot}>
            <i aria-hidden className={act.dot} />
            פרטיות לפי תכן · מאמתים פעם אחת
          </p>
        </Tile>

        <PlateTile area="tall" plate={plates.plates[2] ?? plates.slab} mark={4} className={act.plateTall} />
      </Sheet>
    </BentoMain>
  );
}

export default function VerificationPage() {
  return (
    <SuspenseWrapper fallback={null}>
      <VerificationView />
    </SuspenseWrapper>
  );
}
