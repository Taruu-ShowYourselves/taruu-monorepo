'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { parkReturn } from '@/lib/auth/postAuthReturn';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { PILOT_RAIL_COPY } from '@sync/civic/press/ActVote.copy';
import { NewsButton } from '@/components/press/NewsButton';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Kicker, Lede, Tag } from '@/components/press/bento/type';
import { srOnlyClass } from '@/components/press/bento/parts';
import { Skeleton } from '@/components/press/act/ActTiles';
import { useAuth } from '@/providers/AuthProvider';
import { setStoredMunicipality } from '@/lib/locality';
import type { Locale } from '@/lib/i18n';
import { municipalityFromCoords } from '@sync/shared';
import act from '@/components/press/act/Act.module.css';
import styles from './PilotArrivalClient.module.css';

type Role = 'participant' | 'observer';
type Step = 'intro' | 'role' | 'consent' | 'confirm' | 'done';

interface PilotMunicipality {
  municipalityId: string;
  rank: number | null;
  votes: { voteId: string; title: string; position: number; participantCount: number }[];
}

interface PilotStatus {
  municipalities: PilotMunicipality[];
}

interface Coords {
  lat: number;
  lng: number;
  accuracyM?: number;
}

/** The flow is Hebrew; its kicker names the sheet. */
const PILOT_KICKER = 'פיילוט הרשויות · 10 המובילות';
/** The order the steps are walked, for the rail's progress list. */
const STEP_ORDER: readonly Step[] = ['intro', 'role', 'consent', 'confirm', 'done'];

const SESSION_KEY = 'taruu.pilot';
const CONSENT_VERSION = 'pilot-gps-v1';

function saveProgress(progress: Record<string, unknown>) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(progress));
  } catch {
    // Storage may be partitioned in Facebook's in-app browser. The flow still works.
  }
}

export function PilotArrivalClient() {
  const router = useRouter();
  const search = useSearchParams();
  const { isAuthenticated } = useAuth();
  // The bento rail reads the locale for its own words; the flow stays Hebrew.
  const { locale: rawLocale } = useParams<{ locale: string }>();
  const locale: Locale = rawLocale === 'en' ? 'en' : 'he';
  const rail = PILOT_RAIL_COPY[locale];
  const plates = BENTO_COPY[locale];
  const [status, setStatus] = useState<PilotStatus | null>(null);
  const [step, setStep] = useState<Step>('intro');
  const [role, setRole] = useState<Role | null>(null);
  const [selectedMuni, setSelectedMuni] = useState<string | null>(search.get('muni') ?? null);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [gpsHint, setGpsHint] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch('/api/pilot/status')
      .then((response) => (response.ok ? response.json() : { municipalities: [] }))
      .then((data) => {
        if (live) setStatus(data as PilotStatus);
      })
      .catch(() => {
        if (live) setStatus({ municipalities: [] });
      });
    return () => {
      live = false;
    };
  }, []);

  // Stable identity: the fallback literal would otherwise be a fresh array on
  // every render and re-run every hook that reads the cohort.
  const municipalities = useMemo(() => status?.municipalities ?? [], [status]);
  const linkedMunicipality = useMemo(
    () => municipalities.find((municipality) => municipality.municipalityId === search.get('muni')) ?? null,
    [municipalities, search]
  );
  const selected = municipalities.find((municipality) => municipality.municipalityId === selectedMuni) ?? null;

  const locate = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsHint('הדפדפן הזה לא מאפשר שיתוף מיקום. אפשר לבחור רשות ידנית.');
      setStep('confirm');
      return;
    }
    setLocating(true);
    setGpsHint(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const next = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracyM: position.coords.accuracy,
        };
        setCoords(next);
        const resolved = municipalityFromCoords(next.lat, next.lng)?.name ?? null;
        if (resolved && municipalities.some((municipality) => municipality.municipalityId === resolved)) {
          setSelectedMuni(resolved);
          setGpsHint(`מצאנו את ${resolved}. אפשר לאשר או לבחור רשות אחרת.`);
        } else {
          setGpsHint('לא הצלחנו לשייך את המיקום לרשות פיילוט. אפשר לבחור רשות ידנית.');
        }
        setLocating(false);
        setStep('confirm');
      },
      () => {
        setLocating(false);
        setGpsHint('לא התקבל מיקום. אפשר להמשיך עם בחירה ידנית.');
        setStep('confirm');
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 0 }
    );
  }, [municipalities]);

  const register = useCallback(async () => {
    if (!role || !selectedMuni) return;
    saveProgress({ role, selectedMuni, step: 'confirm' });
    if (!isAuthenticated) {
      parkReturn(`${window.location.pathname}${window.location.search}`);
      router.push(`/sign-in?redirect=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch('/api/pilot/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          role,
          municipalityId: selectedMuni,
          ...(coords
            ? { coords, locationConsent: true, consentVersion: CONSENT_VERSION }
            : {}),
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.code === 'CONFLICT' ? 'הרישום להשתתפות פתוח רק ברשות פיילוט פעילה.' : 'לא הצלחנו להשלים את הרישום. נסו שוב.');
      }
      setStoredMunicipality(data.resolvedMunicipality);
      saveProgress({ role, selectedMuni: data.resolvedMunicipality, complete: true });
      setStep('done');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'לא הצלחנו להשלים את הרישום.');
    } finally {
      setSubmitting(false);
    }
  }, [coords, isAuthenticated, role, router, selectedMuni]);

  const why = rail.why[step];
  const cohortLoading = status === null;
  const currentIndex = STEP_ORDER.indexOf(step);

  /*
   * The pilot in `notch` (docs/SITE_BENTO.md §5): the step in the slab at its
   * own height; why the step is asked on ink; the councils' plate with the
   * cohort's size; the steps of joining, the current one marked.
   */
  return (
    <BentoMain page="pilot">
      <Sheet composition="notch" label={PILOT_KICKER}>
        <Tile area="slab" kind="paper" mark={1} className={styles.desk}>
          <section className={styles.steps} aria-live="polite" dir="rtl" lang="he">
            <Tag dot>{PILOT_KICKER}</Tag>
            {step === 'intro' && (
              <>
                <h1>הקול של <em>{linkedMunicipality?.municipalityId ?? 'הרשויות המשתתפות'}</em> עולה למבחן.</h1>
                <p className={styles.lead}>
                  עשר רשויות נמדדו כבעלות המעורבות האזרחית הגבוהה בארץ. חמשת הנושאים שנרשמו בכל רשות פתוחים עכשיו לצפייה, ולהצבעה לתושביה בלבד.
                </p>
                {cohortLoading ? (
                  <div role="status" className={styles.pending}>
                    <span className={srOnlyClass}>{rail.loading}</span>
                    <Skeleton lines={3} />
                  </div>
                ) : linkedMunicipality ? (
                  <Topics municipality={linkedMunicipality} />
                ) : (
                  <p className={styles.note}>הגעתם בלי קישור קבוצה? אפשר לבחור רשות פיילוט בשלב הבא.</p>
                )}
                <div className={act.actions}>
                  <NewsButton variant="red" size="lg" onClick={() => setStep('role')} trailing={<span aria-hidden>←</span>}>המשיכו לפיילוט</NewsButton>
                </div>
              </>
            )}
            {step === 'role' && (
              <>
                <h1>אתם כאן כדי <em>להשתתף</em> או לצפות?</h1>
                <div className={styles.roleGrid}>
                  <button type="button" className={styles.roleCard} onClick={() => { setRole('participant'); setStep('consent'); }}>
                    <strong>אני תושב/ת</strong><span>אאשר את הרשות שלי ואוכל להצביע בנושאים הפתוחים בה.</span>
                  </button>
                  <button type="button" className={styles.roleCard} onClick={() => { setRole('observer'); setStep('consent'); }}>
                    <strong>אני צופה</strong><span>אראה את הנושאים והתוצאות, בלי להשתתף בהצבעה.</span>
                  </button>
                </div>
              </>
            )}
            {step === 'consent' && (
              <>
                <h1>שיתוף מיקום: <em>הפעם הוא נשלח אלינו.</em></h1>
                <p className={styles.lead}>המיקום נשלח פעם אחת כדי לאמת את הרשות המשתתפת. הוא נשמר רק לתיעוד הפיילוט, לא משמש לפרסום ולא נחשף למשתתפים אחרים.</p>
                <dl className={styles.consent}><dt>מה נשלח</dt><dd>קואורדינטות GPS ורמת דיוק</dd><dt>למה</dt><dd>אימות שיוך לרשות</dd></dl>
                <div className={act.actions}>
                  <NewsButton variant="red" size="lg" disabled={locating} onClick={locate}>{locating ? 'בודקים מיקום…' : 'אשרו ושתפו מיקום'}</NewsButton>
                  <button type="button" className={styles.textButton} onClick={() => setStep('confirm')}>בלי מיקום, אבחר ידנית</button>
                </div>
              </>
            )}
            {step === 'confirm' && (
              <>
                <h1>אשרו את <em>הרשות שלכם.</em></h1>
                <p className={styles.lead}>{gpsHint ?? 'הבחירה שלכם היא זו שתיקבע את הרשות שמוצגת לכם באתר.'}</p>
                {cohortLoading ? (
                  <div role="status" className={styles.pending}>
                    <span className={srOnlyClass}>{rail.loading}</span>
                    <Skeleton lines={2} />
                  </div>
                ) : municipalities.length === 0 ? (
                  <p className={styles.note}>{rail.empty}</p>
                ) : (
                  <div className={styles.municipalities}>
                    {municipalities.map((municipality) => (
                      <button type="button" key={municipality.municipalityId} className={selectedMuni === municipality.municipalityId ? styles.muniSelected : styles.muni} aria-pressed={selectedMuni === municipality.municipalityId} onClick={() => setSelectedMuni(municipality.municipalityId)}>
                        <span aria-hidden>{selectedMuni === municipality.municipalityId ? '✓' : '○'}</span><strong>{municipality.municipalityId}</strong><small>מקום {municipality.rank ?? '-'} · {municipality.votes.length} נושאים</small>
                      </button>
                    ))}
                  </div>
                )}
                {selected ? <Topics municipality={selected} compact /> : null}
                {error ? <p className={act.alert} role="alert">{error}</p> : null}
                <div className={act.actions}>
                  <NewsButton variant="red" size="lg" disabled={!selectedMuni || submitting} onClick={register}>{submitting ? 'רושמים…' : role === 'observer' ? 'התחילו לצפות' : 'אשרו והצטרפו'}</NewsButton>
                </div>
              </>
            )}
            {step === 'done' && (
              <>
                <h1>הרשות שלכם <em>נרשמה.</em></h1>
                <p className={styles.lead}>{role === 'participant' ? `ברוכים הבאים לפיילוט של ${selectedMuni}. חמשת הנושאים מחכים להצבעה שלכם.` : `אתם צופים עכשיו בפיילוט של ${selectedMuni}.`}</p>
                <div className={act.actions}>
                  <NewsButton variant="red" size="lg" onClick={() => router.push('/votes')}>לנושאים הפעילים</NewsButton>
                </div>
              </>
            )}
          </section>
        </Tile>

        <Tile area="a" kind="ink" mark={2}>
          <Kicker>{why.title}</Kicker>
          <Lede>{why.body}</Lede>
        </Tile>

        <PlateTile area="b" plate={plates.plates[2] ?? plates.slab} mark={3} className={act.plate}>
          {municipalities.length > 0 ? (
            <Notch corner="bottom-start" mark={4}>
              <Tag dot>{rail.cohort.replace('{n}', String(municipalities.length))}</Tag>
            </Notch>
          ) : null}
        </PlateTile>

        <Tile area="c" kind="paper" mark={5}>
          <Kicker>{rail.stepsKicker}</Kicker>
          <ol className={styles.progress}>
            {STEP_ORDER.map((key, index) => (
              <li
                key={key}
                data-state={index < currentIndex ? 'past' : index === currentIndex ? 'current' : 'next'}
                aria-current={index === currentIndex ? 'step' : undefined}
              >
                <i aria-hidden />
                {rail.steps[key]}
              </li>
            ))}
          </ol>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}

function Topics({ municipality, compact = false }: { municipality: PilotMunicipality; compact?: boolean }) {
  return <ol className={compact ? styles.topicsCompact : styles.topics}>{municipality.votes.map((vote) => <li key={vote.voteId}><span>0{vote.position}</span><strong>{vote.title}</strong><small>{vote.participantCount.toLocaleString('he-IL')} קולות</small></li>)}</ol>;
}
