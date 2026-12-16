'use client';

/**
 * The desk's focus stage (docs/HOME_VOTE_DESK.md "The focus stage"): past
 * the ground, a viewport of the ballot in focus - what it decides, its count
 * and when it runs, a Knesset item's background, and the way to its own
 * page. Live parts are the desk's; the record's extra read waits until the
 * stage nears view.
 */
import { useRef, type CSSProperties } from 'react';
import Link from 'next/link';
import { figureRuns } from '@sync/civic/living-consensus/civic-format';
import type { Tally } from '@sync/civic/living-consensus/tally';
import { FOCUS_STAGE_COPY } from '@sync/civic/press/FocusStage.copy';
import { useNearView } from '@/hooks/useNearView';
import { useVoteDetail } from '@/hooks/useVoteDetail';
import type { Locale } from '@/lib/i18n';
import type { DeskBallot, DeskSource } from '@/lib/vote-desk';
import { focusViewOf, type FocusFact } from './focus';
import tones from './Tones.module.css';
import styles from './FocusStage.module.css';

export interface FocusStageProps {
  readonly ballot: DeskBallot;
  readonly tally: Tally;
  readonly revealed: boolean;
  readonly source: DeskSource;
  readonly locale: Locale;
  readonly now: number;
}

function Facts({ facts }: { readonly facts: readonly FocusFact[] }) {
  return (
    <dl className={styles.facts}>
      {facts.map((fact) => (
        <div key={fact.term} className={styles.fact}>
          <dt>{fact.term}</dt>
          <dd>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FocusStage({ ballot, tally, revealed, source, locale, now }: FocusStageProps) {
  const stage = useRef<HTMLElement>(null);
  const near = useNearView(stage);
  const detail = useVoteDetail(source === 'record' && near ? ballot.id : null);
  const view = focusViewOf({ ballot, tally, revealed, source, detail, locale, now });
  const copy = FOCUS_STAGE_COPY[locale];

  return (
    <section
      ref={stage}
      className={`${styles.stage} ${tones.ink}`}
      data-theme="dark"
      aria-label={copy.label}
    >
      <div className={styles.lead}>
        <p className={`${styles.where} ${styles.block}`}>
          {view.where.map((part) => (
            <span key={part}>{part}</span>
          ))}
        </p>
        <h2 className={`${styles.title} ${styles.block}`}>{view.title}</h2>
        {view.about ? (
          <div className={styles.block}>
            <p className={styles.kicker}>{copy.aboutKicker}</p>
            <p className={styles.about}>{view.about}</p>
          </div>
        ) : null}
        {view.onward.kind === 'page' ? (
          <Link href={view.onward.link.href} className={`${styles.onward} ${styles.block}`}>
            {view.onward.link.label}
          </Link>
        ) : (
          <p className={`${styles.note} ${styles.block}`}>{view.onward.note}</p>
        )}
      </div>

      <div className={styles.record}>
        <div className={styles.block}>
          <p className={styles.kicker}>{copy.countKicker}</p>
          <p className={styles.figure}>
            {figureRuns(view.voters).map((run, at) => (
              <span key={at} className={run.figure ? styles.figureValue : styles.figurePart}>
                {run.text}
              </span>
            ))}
          </p>
          {view.split ? (
            <ul className={styles.split}>
              {view.split.map((share) => (
                <li key={share.id} className={styles.share}>
                  <span className={styles.shareLabel}>{share.label}</span>
                  <span className={styles.track} aria-hidden="true">
                    <span
                      className={`${styles.fill} ${tones.tone}`}
                      data-tone={share.tone}
                      style={{ '--share': share.percent / 100 } as CSSProperties}
                    />
                  </span>
                  <span className={styles.percent}>{share.percent}%</span>
                  <span className={styles.answers}>{share.answers}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.note}>{copy.splitVeiled}</p>
          )}
        </div>

        {view.dates.length > 0 ? (
          <div className={styles.block}>
            <p className={styles.kicker}>{copy.datesKicker}</p>
            <Facts facts={view.dates} />
          </div>
        ) : null}

        {view.background ? (
          <div className={styles.block}>
            <p className={styles.kicker}>{view.background.kicker}</p>
            {view.background.summary ? (
              <>
                <p className={styles.about}>{view.background.summary}</p>
                <p className={styles.note}>{view.background.note}</p>
              </>
            ) : null}
            <Facts facts={view.background.facts} />
            {view.background.document ? (
              <a
                href={view.background.document.href}
                className={styles.onward}
                target="_blank"
                rel="noopener noreferrer"
              >
                {view.background.document.label}
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
