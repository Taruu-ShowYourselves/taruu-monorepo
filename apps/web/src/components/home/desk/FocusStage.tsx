'use client';

/**
 * The desk's focus stage (docs/HOME_VOTE_DESK.md "The focus stage"), the
 * briefing's last block (docs/HOME_CANVAS_BUILD.md §4.2): the ballot's record
 * in full - what it decides, when it runs, a Knesset item's background, and
 * the way to its own page - on the briefing's ground, in its column. The
 * briefing's header prints where it is, the question and its count, and its
 * results chapter the split, so the stage prints neither again. The briefing
 * is always in the page; the record's extra read waits until the stage nears
 * view.
 */
import { useRef } from 'react';
import Link from 'next/link';
import type { Tally } from '@sync/civic/living-consensus/tally';
import { FOCUS_STAGE_COPY } from '@sync/civic/press/FocusStage.copy';
import { useNearView } from '@/hooks/useNearView';
import { useVoteDetail } from '@/hooks/useVoteDetail';
import type { Locale } from '@/lib/i18n';
import type { DeskBallot, DeskSource } from '@/lib/vote-desk';
import { focusViewOf, type FocusFact } from './focus';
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
  /** The demo's description is its brief, which the briefing's header already prints. */
  const about = view.about && view.about !== ballot.brief ? view.about : null;

  return (
    <section ref={stage} className={styles.stage} aria-label={copy.label}>
      <div className={styles.lead}>
        {about ? (
          <div className={styles.block}>
            <p className={styles.kicker}>{copy.aboutKicker}</p>
            <p className={styles.about}>{about}</p>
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
