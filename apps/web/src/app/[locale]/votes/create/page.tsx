'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CREATE_RAIL_COPY } from '@sync/civic/press/ActVote.copy';
import {
  NewsButton,
  PressInput,
  Segmented,
  Stepper,
  Receipt,
} from '@/components/press';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { FlowLoading } from '@/components/press/act/ActTiles';
import { PROPOSAL_STATUS_LABELS_HE } from '@/components/space-admin/proposalStatusLabels';
import { useAuth } from '@/providers/AuthProvider';
import type { Locale } from '@/lib/i18n';
import { requestLocality } from '@/lib/locality';
import { easings } from '@sync/design-tokens/animations';
import act from '@/components/press/act/Act.module.css';
import styles from './page.module.css';

// ---------------------------------------------------------------------------
// Microcopy (locked press system)
// ---------------------------------------------------------------------------
const MSG_REQUIRED = 'צריך למלא את השדה הזה כדי להמשיך.';
const MSG_GENERAL = 'משהו השתבש אצלנו, לא אצלכם. נסו שוב בעוד רגע.';

// Press wizard is 4 editorial steps; the underlying validation stays 3-staged
// (details → options → submission) - duration lives on the final plate.
const STEP_LABELS = [
  { label: 'נושא' },
  { label: 'אפשרויות' },
  { label: 'משך' },
  { label: 'הגשה' },
];

const DURATIONS = [
  { value: '3', label: '3 ימים' },
  { value: '7', label: '7 ימים' },
  { value: '14', label: '14 יום' },
  { value: '30', label: '30 יום' },
];

/* Where the proposal is addressed. A municipal issue is raised for the
   creator's own town; a national one goes to the Knesset's desk, and every
   resident in the country can support or oppose it. */
const SCOPES = [
  { value: 'municipal', label: 'היישוב שלי' },
  { value: 'knesset', label: 'כנסת ישראל' },
];

const SCOPE_LABELS: Record<string, string> = {
  municipal: 'היישוב שלי',
  knesset: 'כנסת ישראל',
};

const STEP_COUNT = STEP_LABELS.length;

export default function CreateVotePage() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { isAuthenticated, isLoading, user } = useAuth();
  // The flow is Hebrew; its bento rail reads the locale for its own words.
  const { locale: rawLocale } = useParams<{ locale: string }>();
  const locale: Locale = rawLocale === 'en' ? 'en' : 'he';
  const rail = CREATE_RAIL_COPY[locale];
  const plates = BENTO_COPY[locale];

  // 1-based step index preserved (1..4)
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Per-field validation errors (press inputs render their own ✕ rule)
  const [titleError, setTitleError] = useState('');
  const [descriptionError, setDescriptionError] = useState('');
  const [optionsError, setOptionsError] = useState('');

  // Success surface - gated on the id the server returned for the proposal.
  const [submittedVoteId, setSubmittedVoteId] = useState<string | null>(null);

  // Form state - unchanged
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [duration, setDuration] = useState(7); // days
  const [scope, setScope] = useState<'municipal' | 'knesset'>('municipal');

  /* Switching to the Knesset pre-sets the classic national ballot - for,
     against, abstain - but only over untouched options: typed answers are
     the proposer's, not the form's. Switching back to the town asks for it
     where it is not known yet. */
  const pickScope = (next: 'municipal' | 'knesset') => {
    setScope(next);
    if (next === 'knesset' && options.every((option) => !option.trim())) {
      setOptions(['בעד', 'נגד', 'נמנע']);
    }
    if (next === 'municipal' && scope !== 'municipal') requestLocality();
  };

  const filledOptions = options.filter((o) => o.trim());
  // The arena's plate: the Knesset's for a national proposal, the council's for a local one.
  const scopePlate = (scope === 'knesset' ? plates.plates[0] : plates.plates[2]) ?? plates.slab;

  const addOption = () => {
    if (options.length < 5) {
      setOptions([...options, '']);
    }
  };

  const removeOption = (index: number) => {
    if (options.length > 2) {
      setOptions(options.filter((_, i) => i !== index));
    }
  };

  const updateOption = (index: number, value: string) => {
    const newOptions = [...options];
    newOptions[index] = value;
    setOptions(newOptions);
    if (optionsError) setOptionsError('');
  };

  const validateStep1 = () => {
    let ok = true;
    if (!title.trim()) {
      setTitleError(MSG_REQUIRED);
      ok = false;
    } else if (title.length < 10) {
      setTitleError('הכותרת חייבת להכיל לפחות 10 תווים.');
      ok = false;
    } else {
      setTitleError('');
    }

    if (!description.trim()) {
      setDescriptionError(MSG_REQUIRED);
      ok = false;
    } else if (description.length < 30) {
      setDescriptionError('התיאור חייב להכיל לפחות 30 תווים.');
      ok = false;
    } else {
      setDescriptionError('');
    }

    return ok;
  };

  const validateStep2 = () => {
    if (filledOptions.length < 2) {
      setOptionsError('צריך לפחות 2 אפשרויות כדי להמשיך.');
      return false;
    }
    setOptionsError('');
    return true;
  };

  const handleNext = () => {
    setError('');
    if (step === 1 && validateStep1()) {
      setStep(2);
    } else if (step === 2 && validateStep2()) {
      setStep(3);
    } else if (step === 3) {
      // Duration always has a value - straight through to payment.
      setStep(4);
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep(step - 1);
      setError('');
    }
  };

  const handleSubmit = async () => {
    if (!isAuthenticated) {
      router.push('/sign-in?redirect=/votes/create');
      return;
    }

    // Only a fully verified resident may raise a vote for their municipality.
    if (user?.verificationStatus?.phase !== 'completed') {
      router.push('/verification?redirect=/votes/create');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      // Submission is free and posts the proposal directly. There is no
      // checkout here and no draft stashed anywhere: the row exists the moment
      // the server answers, and the ₪50 obligation is created only if a space
      // admin approves it (issue #75). Nothing is retried - there is no
      // webhook to wait for.
      const now = new Date();
      const end = new Date(now.getTime() + duration * 24 * 60 * 60 * 1000);
      const res = await fetch('/api/votes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          scope,
          options: filledOptions.map((label) => ({ label })),
          startDate: now.toISOString(),
          endDate: end.toISOString(),
        }),
      });

      if (!res.ok) {
        setError(MSG_GENERAL);
        setSubmitting(false);
        return;
      }

      const data = await res.json();
      setSubmittedVoteId(String(data.vote?.id ?? ''));
      setSubmitting(false);
    } catch (err: unknown) {
      console.error('Proposal submission failed:', err);
      setError(MSG_GENERAL);
      setSubmitting(false);
    }
  };

  // ----- Loading -----------------------------------------------------------
  if (isLoading) {
    return <FlowLoading page="votes-create" label={rail.loading} plate={plates.slab} />;
  }

  // ----- Submitted surface ------------------------------------------------
  // Gated on the id the server returned, not on a hash: at submission nothing
  // has been signed and no chain record exists, so there is no seal to render.
  if (submittedVoteId !== null) {
    return (
      <BentoMain page="votes-create">
        <Sheet composition="column" label="ההצעה נשלחה לבדיקה">
          <Tile area="head" kind="paper" mark={1} className={styles.desk}>
            {/* The flow is printed in Hebrew on both editions. */}
            <div className={styles.hebrew} dir="rtl" lang="he">
              <Tag dot>הוגש</Tag>
              <Title as="h1">
                ההצעה שלכם <span className={act.red}>נשלחה לבדיקה.</span>
              </Title>
              <Lede className={styles.standfirst}>
                מנהל/ת המרחב יבדקו את ההצעה. ההגשה לא חויבה. דמי יצירה של ₪50
                ייווצרו רק אם ההצעה תאושר ותתפרסם.
              </Lede>

              <Receipt
                kicker="קבלה"
                title={title}
                rows={[
                  { label: 'זירה', value: SCOPE_LABELS[scope] },
                  { label: 'משך הצבעה', value: `${duration} ימים` },
                  { label: 'אפשרויות', value: String(filledOptions.length) },
                  {
                    label: 'סטטוס',
                    value: PROPOSAL_STATUS_LABELS_HE.in_review,
                    strong: true,
                  },
                ]}
                footer="תַּרְאוּ · כל הארץ · המהדורה הקהילתית"
              />

              <div className={act.actions}>
                <NewsButton
                  variant="red"
                  size="lg"
                  onClick={() => router.push('/votes')}
                  trailing={<span aria-hidden>←</span>}
                >
                  לכל ההצבעות
                </NewsButton>
              </div>
            </div>
          </Tile>

          <Tile area="strip" kind="paper" mark={2}>
            <Kicker>{rail.nextKicker}</Kicker>
            <ol className={act.rows}>
              {rail.next.map((line) => (
                <li key={line}>
                  <i className={act.dot} aria-hidden />
                  {line}
                </li>
              ))}
            </ol>
          </Tile>

          <Tile area="foot" kind="ink" mark={3}>
            <Kicker>{rail.scopeKicker}</Kicker>
            <Lede>{rail.scopeNote[scope]}</Lede>
          </Tile>

          <PlateTile area="tall" plate={scopePlate} mark={4} className={act.plateTall}>
            <Notch corner="bottom-start" mark={5}>
              <Tag dot>{SCOPE_LABELS[scope]}</Tag>
            </Notch>
          </PlateTile>
        </Sheet>
      </BentoMain>
    );
  }

  const stepTransition = reduceMotion
    ? { duration: 0 }
    : { duration: 0.16, ease: easings.press };

  const primaryLabel = submitting
    ? 'שולחים את ההצעה…'
    : step < STEP_COUNT
      ? 'המשך'
      : 'שלחו את ההצעה לבדיקה';

  const stepRail = rail.steps[step - 1] ?? rail.steps[0];

  /*
   * The proposal form in `notch` (docs/SITE_BENTO.md §5): the step in the
   * slab at its own height; beside it, what the step does on ink, the plate
   * of the arena the proposal goes to, and the rules it is submitted under.
   * The rail's rows follow their content, so a long step never stretches an
   * empty row under it.
   */
  return (
    <BentoMain page="votes-create">
      <Sheet composition="notch" label="טור הקוראים · יצירת הצבעה">
        <Tile area="slab" kind="paper" mark={1} className={styles.desk}>
          {/* The flow is printed in Hebrew on both editions. */}
          <div className={styles.hebrew} dir="rtl" lang="he">
            <Tag dot>טור הקוראים · יצירת הצבעה</Tag>
            <Title as="h1">
              כתבו את הכותרת <span className={act.red}>של המחר.</span>
            </Title>
            <Lede className={styles.standfirst}>
              הציעו נושא, נסחו את האפשרויות, וקבעו את משך ההצבעה. ההגשה ללא
              תשלום: ההצעה עוברת לבדיקה, ורק אחרי אישור היא מתפרסמת.
            </Lede>

            {/* Press stepper */}
            <Stepper steps={STEP_LABELS} current={step - 1} className={styles.stepper} />

            {/* Step body */}
            <motion.div
              className={styles.plate}
              key={step}
              initial={reduceMotion ? false : { opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={stepTransition}
            >
              {step === 1 && (
                <div className={styles.plateBody}>
                  <span className={styles.plateKicker}>FIG. 1 · הצעת נושא</span>
                  <Segmented
                    aria-label="לאן ההצעה מופנית"
                    variant="red"
                    segments={SCOPES}
                    value={scope}
                    onChange={(v) => pickScope(v as 'municipal' | 'knesset')}
                  />
                  <p className={styles.plateNote}>
                    {scope === 'knesset'
                      ? 'הצעה לאומית: עולה לשולחן הכנסת, וכל תושב בארץ יכול לתמוך או להתנגד.'
                      : 'הצעה מקומית: עולה לתושבי היישוב שלכם בלבד.'}
                  </p>
                  <PressInput
                    label="כותרת ההצבעה"
                    placeholder="למשל: הקמת גן שעשועים חדש"
                    value={title}
                    maxLength={100}
                    error={titleError || null}
                    hint={`${title.length}/100`}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (titleError) setTitleError('');
                    }}
                  />
                  <PressInput
                    multiline
                    label="תיאור"
                    placeholder="תארו את הנושא בפירוט…"
                    value={description}
                    maxLength={500}
                    rows={5}
                    error={descriptionError || null}
                    hint={`${description.length}/500`}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (descriptionError) setDescriptionError('');
                    }}
                  />
                </div>
              )}

              {step === 2 && (
                <div className={styles.plateBody}>
                  <span className={styles.plateKicker}>FIG. 2 · אפשרויות</span>
                  <p className={styles.plateNote}>
                    הוסיפו 2–5 אפשרויות שהמצביעים יבחרו ביניהן.
                  </p>

                  <div className={styles.optionsList}>
                    {options.map((option, index) => (
                      <div key={index} className={styles.optionRow}>
                        <span className={styles.optionNum} aria-hidden>
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <PressInput
                          className={styles.optionInput}
                          placeholder={`אפשרות ${index + 1}`}
                          value={option}
                          maxLength={100}
                          aria-label={`אפשרות ${index + 1}`}
                          onChange={(e) => updateOption(index, e.target.value)}
                        />
                        {options.length > 2 && (
                          <button
                            className={styles.removeButton}
                            onClick={() => removeOption(index)}
                            type="button"
                            aria-label={`הסרת אפשרות ${index + 1}`}
                          >
                            <span aria-hidden>✕</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {optionsError && (
                    <p className={act.alert} role="alert">
                      <span aria-hidden>✕</span>
                      {optionsError}
                    </p>
                  )}

                  {options.length < 5 && (
                    <button className={styles.addButton} onClick={addOption} type="button">
                      <span aria-hidden>＋</span> הוספת אפשרות
                    </button>
                  )}
                </div>
              )}

              {step === 3 && (
                <div className={styles.plateBody}>
                  <span className={styles.plateKicker}>FIG. 3 · משך ההצבעה</span>
                  <p className={styles.plateNote}>
                    כמה זמן הקלפי תישאר פתוחה?
                  </p>
                  <Segmented
                    aria-label="משך ההצבעה"
                    variant="red"
                    segments={DURATIONS}
                    value={String(duration)}
                    onChange={(v) => setDuration(Number(v))}
                    className={styles.durationSeg}
                  />

                  <div className={styles.preview}>
                    <span className={styles.previewK}>תצוגה מקדימה</span>
                    <h2 className={styles.previewTitle}>{title || 'כותרת ההצבעה'}</h2>
                    <ul className={styles.previewList}>
                      {(filledOptions.length ? filledOptions : ['אפשרות 1', 'אפשרות 2']).map(
                        (o, i) => (
                          <li key={i} className={styles.previewItem}>
                            <span className={styles.previewBullet} aria-hidden>■</span>
                            {o}
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className={styles.plateBody}>
                  <span className={styles.plateKicker}>FIG. 4 · הגשה</span>
                  <Receipt
                    kicker="סיכום"
                    title={title || 'הצבעה חדשה'}
                    rows={[
                      { label: 'זירה', value: SCOPE_LABELS[scope] },
                      { label: 'משך הצבעה', value: `${duration} ימים` },
                      { label: 'אפשרויות', value: String(filledOptions.length) },
                      { label: 'עלות הגשה', value: 'ללא תשלום', strong: true },
                      { label: 'דמי יצירה', value: '₪50, רק אם ההצעה תאושר' },
                    ]}
                    footer="ההגשה עוברת לבדיקת מנהל/ת המרחב לפני פרסום."
                  />
                </div>
              )}

              {/* General error (non-field) */}
              {error && (
                <p className={act.alert} role="alert">
                  <span aria-hidden>✕</span>
                  {error}
                </p>
              )}
            </motion.div>

            {/* Action bar */}
            <div className={`${act.actions} ${styles.actionBar}`}>
              {step > 1 && (
                <NewsButton variant="outline" size="lg" onClick={handleBack} disabled={submitting}>
                  חזרה
                </NewsButton>
              )}
              <NewsButton
                variant="red"
                size="lg"
                className={styles.primaryAction}
                onClick={step < STEP_COUNT ? handleNext : handleSubmit}
                disabled={submitting}
                trailing={step < STEP_COUNT ? <span aria-hidden>←</span> : undefined}
              >
                {primaryLabel}
              </NewsButton>
            </div>
          </div>
        </Tile>

        <Tile area="a" kind="ink" mark={2} className={styles.stepRail}>
          <Kicker>
            {rail.stepOf.replace('{n}', String(step)).replace('{total}', String(STEP_COUNT))}
          </Kicker>
          <TitleSm as="h2" className={styles.stepTitle}>
            {stepRail?.title}
          </TitleSm>
          <Lede>{stepRail?.body}</Lede>
        </Tile>

        <PlateTile area="b" plate={scopePlate} mark={3} className={act.plate}>
          <Notch corner="bottom-start" mark={4}>
            <Tag dot>{SCOPE_LABELS[scope]}</Tag>
          </Notch>
        </PlateTile>

        <Tile area="c" kind="paper" mark={5}>
          <Kicker>{rail.rulesKicker}</Kicker>
          <ul className={act.rows}>
            {rail.rules.map((rule) => (
              <li key={rule}>
                <i className={act.dot} aria-hidden />
                {rule}
              </li>
            ))}
          </ul>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
