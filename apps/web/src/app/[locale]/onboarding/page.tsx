'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { safeRedirect } from '@/lib/safeRedirect';
import { useAuth } from '@/providers/AuthProvider';
import { useReducedMotion } from '@/hooks';
import { NewsButton } from '@/components/press/NewsButton';
import { PressInput } from '@/components/press/PressInput/PressInput';
import { Stepper } from '@/components/press/Stepper/Stepper';
import { MUNICIPALITIES } from '@sync/shared';
import { chime, primeChime } from '@/lib/feedback/chime';
import { easings } from '@sync/design-tokens/animations';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { ONBOARDING_DESK_COPY } from '@sync/civic/press/ActDesk.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Display, Kicker, Lede, Tag, TitleSm } from '@/components/press/bento/type';
import { FlowLoading } from '@/components/press/act/ActTiles';
import type { Locale } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import styles from './page.module.css';

const STEPS = [
  { label: 'פתיחה' },
  { label: 'הרשות שלכם' },
  { label: 'שביעות רצון' },
];

const RATING_LABELS: Record<number, string> = {
  1: 'גרוע מאוד',
  2: 'גרוע',
  3: 'סביר',
  4: 'טוב',
  5: 'מצוין',
};

export default function OnboardingPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();
  const [step, setStep] = useState(1);
  const [selectedMunicipality, setSelectedMunicipality] = useState<string | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const reduced = useReducedMotion();
  // The flow's own lines are Hebrew; the print's rail is set by the segment.
  const params = useParams<{ locale?: string }>();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  const desk = ONBOARDING_DESK_COPY[locale];

  /* Step-swap choreography: the outgoing sheet lifts away, the incoming one
     settles from below. Under reduced motion the props vanish and, with no
     exit defined, AnimatePresence swaps instantly. */
  const stepMotion = reduced
    ? {}
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -8 },
        transition: { duration: 0.2, ease: easings.press },
      };

  // Redirect if not authenticated
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/sign-up');
    }
  }, [isLoading, isAuthenticated, router]);

  const filteredMunicipalities = MUNICIPALITIES.filter((m) =>
    m.includes(searchQuery)
  );

  const handleComplete = async () => {
    if (!selectedMunicipality) return;

    // Autoplay policy: the audio context may only start inside the gesture -
    // wake it now so the fanfare can fire after the async save resolves.
    primeChime();
    setLoading(true);
    try {
      // Save municipality to backend
      const response = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          municipality: selectedMunicipality,
          ...(rating !== null ? { municipalityRating: rating } : {}),
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save profile');
      }

      // Completion redirects immediately - the fanfare is the whole success
      // state, so it plays only once the profile is actually saved.
      chime('fanfare');

      const postAuth = safeRedirect(
        sessionStorage.getItem('taruu.post_auth_redirect'),
        '/dashboard'
      );
      sessionStorage.removeItem('taruu.post_auth_redirect');
      router.push(postAuth);
    } catch (error) {
      console.error('Error saving profile:', error);
    } finally {
      setLoading(false);
    }
  };

  // Show loading while checking auth
  if (isLoading) {
    return <FlowLoading page="onboarding" label="טוען…" plate={BENTO_COPY[locale].slab} />;
  }

  // The rail follows the stepper: what this step does and why it is asked.
  const rail = desk.steps[Math.min(Math.max(step - 1, 0), STEPS.length - 1)] ?? desk.steps[0];

  return (
    <BentoMain page="onboarding">
      <Sheet composition="notch" label="קליטת חבר · ONBOARDING">
        <Tile area="slab" kind="paper" mark={1} className={styles.desk}>
          <Stepper steps={STEPS} current={step - 1} className={styles.stepper} />

          <AnimatePresence mode="wait" initial={false}>
          {step === 1 && (
            <motion.section key="step-1" className={styles.step} {...stepMotion}>
              <Tag dot>קליטת חבר · ONBOARDING</Tag>
              <Display className={styles.title}>
                ברוכים הבאים, <span className={act.red}>{user?.firstName || 'חבר'}.</span>
              </Display>
              <Lede className={styles.standfirst}>
                הגדרת הפרופיל אורכת שלושה שלבים קצרים. בסופם אפשר להצביע.
              </Lede>

              <ul className={styles.briefs}>
                <li className={styles.brief}>
                  <span className={styles.briefNum}>01</span>
                  <div>
                    <span className={styles.briefKicker}>הצביעו</span>
                    <p className={styles.briefText}>
                      השפיעו על ההחלטות המקומיות בקהילה שלכם.
                    </p>
                  </div>
                </li>
                <li className={styles.brief}>
                  <span className={styles.briefNum}>02</span>
                  <div>
                    <span className={styles.briefKicker}>מאומת</span>
                    <p className={styles.briefText}>
                      כל הצבעה נשמרת ומשויכת לתושב מאומת אחד.
                    </p>
                  </div>
                </li>
                <li className={styles.brief}>
                  <span className={styles.briefNum}>03</span>
                  <div>
                    <span className={styles.briefKicker}>שקוף</span>
                    <p className={styles.briefText}>
                      תמונת מצב ברורה לאורך זמן, פתוחה לכולם.
                    </p>
                  </div>
                </li>
              </ul>

              <div className={act.actions}>
                <NewsButton
                  variant="red"
                  size="lg"
                  className={styles.primaryBtn}
                  onClick={() => {
                    chime('tick');
                    setStep(2);
                  }}
                  trailing={<span aria-hidden>←</span>}
                >
                  לשלב הראשון
                </NewsButton>
              </div>
            </motion.section>
          )}

          {step === 2 && (
            <motion.section key="step-2" className={styles.step} {...stepMotion}>
              <Tag dot>בחירת רשות · LOCALE</Tag>
              <Display className={styles.title}>
                איפה אתם <span className={act.red}>גרים?</span>
              </Display>
              <Lede className={styles.standfirst}>
                בחרו את הרשות המקומית שלכם כדי לראות הצבעות רלוונטיות.
              </Lede>

              <PressInput
                type="text"
                label="הרשות שלכם"
                placeholder="בחרו עיר / מועצה"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={styles.search}
              />

              <ul className={styles.muniList} role="listbox" aria-label="רשות מקומית">
                {filteredMunicipalities.map((municipality) => {
                  const selected = selectedMunicipality === municipality;
                  return (
                    <li key={municipality}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`${styles.muniBtn} ${selected ? styles.selected : ''}`}
                        onClick={() => setSelectedMunicipality(municipality)}
                      >
                        <span className={styles.muniMark} aria-hidden>
                          {selected ? '✓' : '○'}
                        </span>
                        <span className={styles.muniName}>{municipality}</span>
                      </button>
                    </li>
                  );
                })}
                {filteredMunicipalities.length === 0 && (
                  <li className={styles.muniEmpty}>לא נמצאה רשות תואמת.</li>
                )}
              </ul>

              <div className={act.actions}>
                <button
                  type="button"
                  className={styles.backBtn}
                  onClick={() => setStep(1)}
                >
                  → חזרה
                </button>
                <NewsButton
                  variant="red"
                  size="lg"
                  className={styles.primaryBtn}
                  onClick={() => {
                    chime('tick');
                    setStep(3);
                  }}
                  disabled={!selectedMunicipality}
                  trailing={<span aria-hidden>←</span>}
                >
                  המשך
                </NewsButton>
              </div>
            </motion.section>
          )}

          {step === 3 && (
            <motion.section key="step-3" className={styles.step} {...stepMotion}>
              <Tag dot>שביעות רצון · BASELINE</Tag>
              <Display className={styles.title}>
                כמה אתם מרוצים <span className={act.red}>מהרשות שלכם?</span>
              </Display>
              <Lede className={styles.standfirst}>
                דירוג אחד, מ-1 עד 5. זו נקודת הפתיחה למדידת שביעות הרצון של
                התושבים ב{selectedMunicipality} לאורך זמן.
              </Lede>

              <div
                role="radiogroup"
                aria-label="דירוג שביעות רצון מהרשות"
                className={styles.ratingRow}
                dir="ltr"
              >
                {[1, 2, 3, 4, 5].map((value) => {
                  const selected = rating === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-label={`${value} · ${RATING_LABELS[value]}`}
                      onClick={() => setRating(value)}
                      className={styles.ratingBtn}
                    >
                      <span className={styles.ratingValue}>{value}</span>
                      <span className={styles.ratingLabel}>{RATING_LABELS[value]}</span>
                    </button>
                  );
                })}
              </div>

              <div className={act.actions}>
                <button
                  type="button"
                  className={styles.backBtn}
                  onClick={() => setStep(2)}
                >
                  → חזרה
                </button>
                <NewsButton
                  variant="red"
                  size="lg"
                  className={styles.primaryBtn}
                  onClick={handleComplete}
                  disabled={loading}
                  trailing={<span aria-hidden>←</span>}
                >
                  {loading ? 'שומר…' : rating === null ? 'דילוג וסיום' : 'סיום והתחלה'}
                </NewsButton>
              </div>
            </motion.section>
          )}
          </AnimatePresence>
        </Tile>

        <Tile area="a" kind="ink" mark={2} className={styles.rail}>
          <Kicker>{desk.doesKicker}</Kicker>
          <TitleSm>{rail.title}</TitleSm>
          <Lede>{rail.does}</Lede>
        </Tile>

        <PlateTile
          area="b"
          plate={BENTO_COPY[locale].plates[2] ?? BENTO_COPY[locale].slab}
          mark={3}
          className={act.plate}
        >
          <Notch corner="bottom-start" mark={4}>
            <Tag dot>{desk.stepOf(step, STEPS.length)}</Tag>
          </Notch>
        </PlateTile>

        <Tile area="c" kind="paper" mark={5} className={styles.rail}>
          <Kicker>{desk.whyKicker}</Kicker>
          <Lede>{rail.why}</Lede>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
