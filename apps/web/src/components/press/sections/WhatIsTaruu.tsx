'use client';

import { useParallaxBackdrop } from '@/hooks';
import type { Locale } from '@/lib/i18n';
import styles from './WhatIsTaruu.module.css';
import { CASE_COPY as COPY } from '@sync/civic/press/WhatIsTaruu.copy';

interface WhatIsTaruuProps {
  locale?: Locale;
}

/**
 * One run of the lede. A paragraph set entirely in red is a paragraph with no
 * emphasis left to give, so the charge is spent on three phrases and the rest
 * is printed in ink.
 *
 * `mark` is the diagnosis - what is wrong, in red. `strong` is the mechanism
 * behind it: ink, but underscored in red so the eye still catches it on the
 * way past. Everything else is plain body text.
 */

/**
 * The editorial bridge between local proof and the national Knesset desk.
 * Taruu is deliberately separated from the three branches: it is a civic
 * feedback layer, not a fourth governing authority.
 */
export function WhatIsTaruu({ locale = 'he' }: WhatIsTaruuProps) {
  const t = COPY[locale];
  // A full-viewport section gives the layers room, so the separation between
  // the ruled grid and the ghost numeral can be wider than on the reminder.
  const sectionRef = useParallaxBackdrop<HTMLElement>({ back: -0.06, fore: 0.14 });

  return (
    <section
      ref={sectionRef}
      id="what-is-taruu"
      className={styles.section}
      aria-labelledby="what-is-taruu-headline"
    >
      <div className={styles.inner}>
        <header className={styles.header}>
          <div className={styles.editionLine}>
            <span>{t.editionLine}</span>
            <span aria-hidden>{t.editionEcho}</span>
          </div>

          <h2 id="what-is-taruu-headline" className={styles.headline}>
            {t.headline}
          </h2>
        </header>

        <div className={styles.system}>
          <ol className={styles.authorities} aria-label={t.authoritiesLabel}>
            {t.authorities.map((authority) => (
              <li key={authority.number} className={styles.authority}>
                <span className={styles.number}>{authority.number}</span>
                <div>
                  <h3>{authority.title}</h3>
                  <p>{authority.role}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className={styles.explainer}>
          <div className={styles.copy}>
            <p className={styles.lede}>
              {t.lede.map((run, i) => {
                if (run.tone === 'mark') {
                  return (
                    <mark key={i} className={styles.ledeMark}>
                      {run.text}
                    </mark>
                  );
                }
                if (run.tone === 'strong') {
                  return (
                    <strong key={i} className={styles.ledeStrong}>
                      {run.text}
                    </strong>
                  );
                }
                return <span key={i}>{run.text}</span>;
              })}
            </p>
          </div>

          <ol className={styles.mechanism} aria-label={t.mechanismLabel}>
            {t.mechanism.map((step) => (
              <li key={step.number}>
                <span className={styles.stepNo}>{step.number}</span>
                <p>
                  <strong>{step.title}</strong>
                  <span> - {step.body}</span>
                </p>
              </li>
            ))}
          </ol>
        </div>

      </div>
    </section>
  );
}
