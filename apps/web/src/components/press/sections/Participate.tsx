'use client';

import { useState } from 'react';
import { NewsButton } from '@/components/press/NewsButton';
import { LiveVoteWidget } from '@/components/press/VoteWidget';
import type { Locale } from '@/lib/i18n';
import styles from './Participate.module.css';
import { PARTICIPATE_COPY as COPY } from '@sync/civic/press/WhatIsTaruu.copy';

interface ParticipateProps {
  locale?: Locale;
}

/**
 * Participate - the control-surfaces showcase. The brand idea, made literal:
 * you don't just read the paper, you participate inside it. The participation
 * control surfaces are laid out as styled press furniture (a technical spec
 * page), each captioned like a figure plate. Surfaces are interactive/styled,
 * not a full working flow.
 */
export function Participate({ locale = 'he' }: ParticipateProps) {
  const [topic, setTopic] = useState('');
  const t = COPY[locale];

  return (
    <section id="participate" className={styles.participate}>
      <div className={styles.inner}>
        {/* Section header - kicker, headline, standfirst */}
        <header className={styles.header}>
          <span className={styles.kicker}>
            <span aria-hidden className={styles.kickerTick} />
            {t.kicker}
          </span>

          <h2 className={styles.headline}>
            {t.headline} <span className={styles.red}>{t.headlineRed}</span>
          </h2>

          <p className={styles.standfirst}>{t.standfirst}</p>
        </header>

        <div className={styles.ruleHeavy} aria-hidden />

        {/* Spec-sheet gallery of control surfaces */}
        <div className={styles.specSheet}>
          {/* FIG. 1 - הצבעה חיה (live ballot) */}
          <figure className={`${styles.fig} ${styles.figBallot}`}>
            <figcaption className={styles.figHead}>
              <span className={styles.figNo}>FIG. 1</span>
              <span className={styles.figTitle}>{t.fig1Title}</span>
            </figcaption>
            <div className={styles.figBody}>
              <LiveVoteWidget issueNo="04" locale={locale} />
            </div>
            <p className={styles.figNote}>{t.fig1Note}</p>
          </figure>

          {/* FIG. 2 - כפתורי פעולה (action surfaces) */}
          <figure className={`${styles.fig} ${styles.figButtons}`}>
            <figcaption className={styles.figHead}>
              <span className={styles.figNo}>FIG. 2</span>
              <span className={styles.figTitle}>{t.fig2Title}</span>
            </figcaption>
            <div className={styles.figBody}>
              <div className={styles.buttonRack}>
                <div className={styles.buttonCell}>
                  <span className={styles.cellLabel}>VARIANT · RED</span>
                  <NewsButton variant="red" size="md" trailing={<span aria-hidden>{t.arrow}</span>}>
                    {t.voteBtn}
                  </NewsButton>
                </div>
                <div className={styles.buttonCell}>
                  <span className={styles.cellLabel}>VARIANT · INK</span>
                  <NewsButton variant="ink" size="md" trailing={<span aria-hidden>{t.arrow}</span>}>
                    {t.joinBtn}
                  </NewsButton>
                </div>
                <div className={styles.buttonCell}>
                  <span className={styles.cellLabel}>VARIANT · OUTLINE</span>
                  <NewsButton variant="outline" size="md">
                    {t.readMoreBtn}
                  </NewsButton>
                </div>
              </div>
            </div>
            <p className={styles.figNote}>{t.fig2Note}</p>
          </figure>

          {/* FIG. 3 - מד תמיכה (consensus meter) */}
          <figure className={`${styles.fig} ${styles.figMeter}`}>
            <figcaption className={styles.figHead}>
              <span className={styles.figNo}>FIG. 3</span>
              <span className={styles.figTitle}>{t.fig3Title}</span>
            </figcaption>
            <div className={styles.figBody}>
              <ul className={styles.meterList}>
                {t.bars.map((bar) => (
                  <li key={bar.label} className={styles.meterRow}>
                    <span className={styles.meterLabel}>{bar.label}</span>
                    <span className={styles.meterTrack}>
                      <span
                        className={styles.meterFill}
                        style={{ inlineSize: `${bar.pct}%` }}
                        aria-hidden
                      />
                    </span>
                    <span className={styles.meterPct}>{bar.pct}%</span>
                  </li>
                ))}
              </ul>
            </div>
            <p className={styles.figNote}>{t.fig3Note}</p>
          </figure>

          {/* FIG. 4 - הצעת נושא (readers' column input) */}
          <figure className={`${styles.fig} ${styles.figInput}`}>
            <figcaption className={styles.figHead}>
              <span className={styles.figNo}>FIG. 4</span>
              <span className={styles.figTitle}>{t.fig4Title}</span>
            </figcaption>
            <div className={styles.figBody}>
              <form
                className={styles.proposeForm}
                onSubmit={(e) => e.preventDefault()}
              >
                <label className={styles.inputLabel} htmlFor="participate-topic">
                  {t.inputLabel}
                </label>
                <input
                  id="participate-topic"
                  type="text"
                  className={styles.input}
                  placeholder={t.placeholder}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                />
                <div className={styles.proposeActions}>
                  <NewsButton
                    type="submit"
                    variant="red"
                    size="md"
                    trailing={<span aria-hidden>{t.arrow}</span>}
                  >
                    {t.submitBtn}
                  </NewsButton>
                </div>
              </form>
            </div>
            <p className={styles.figNote}>{t.fig4Note}</p>
          </figure>
        </div>
      </div>
    </section>
  );
}
