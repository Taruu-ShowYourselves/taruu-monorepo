'use client';

import { useId, useMemo } from 'react';
import { composeBoard } from '@/lib/living-consensus/civic-votes';
import type { Locale } from '@/lib/i18n';
import { formatCount, timeLeftOf, unitWord } from '@/lib/living-consensus/civic-format';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { VariantProps } from './ListShared';
import { AnswerGroup, SourceLine, TimeLeft, TopicTitle } from './parts';
import styles from './CivicVotes.module.css';

/**
 * The split-flap cells: the time left as digits in ink cells, captioned by
 * its unit. Decorative - the visually hidden `time` says it once.
 */
function Flaps({ ballot, now, locale }: { ballot: CivicBallot; now: number; locale: Locale }) {
  const left = timeLeftOf(ballot.vote.endDate, now);
  if (!left) return null;
  return (
    <span className={styles.flapFace} aria-hidden="true">
      <span className={styles.flaps} data-unit={left.unit}>
        {String(left.value)
          .padStart(2, '0')
          .split('')
          .map((digit, at) => (
            <span key={at} className={styles.flap}>
              {digit}
            </span>
          ))}
      </span>
      <span className={styles.deadline}>{unitWord(left.value, left.unit, locale)}</span>
    </span>
  );
}

function BoardRow(props: VariantProps & { ballot: CivicBallot }) {
  const { ballot, locale, t, now, topicHref, onAnswer, pendingId } = props;
  const titleId = useId();
  return (
    <li className={styles.boardRow}>
      <div className={styles.boardTime}>
        <Flaps ballot={ballot} now={now} locale={locale} />
        <TimeLeft ballot={ballot} locale={locale} t={t} now={now} className={styles.srOnly} />
      </div>
      <div className={styles.boardTopic}>
        <TopicTitle
          ballot={ballot}
          id={titleId}
          href={topicHref(ballot.vote.id)}
          onAnswer={onAnswer}
          className={styles.rowTitle}
          as="h4"
        />
        <SourceLine ballot={ballot} locale={locale} t={t} now={now} />
      </div>
      <AnswerGroup
        ballot={ballot}
        t={t}
        titleId={titleId}
        onAnswer={onAnswer}
        pendingId={pendingId}
        answered={props.answered.get(ballot.vote.id) ?? null}
        size="compact"
      />
    </li>
  );
}

/**
 * V2 - נסגר בקרוב. A departures board: by deadline (the board's stated order),
 * grouped by horizon, answers on every row.
 */
export function ClosingBoard(props: VariantProps) {
  const { ballots, now, t, locale } = props;
  const board = useMemo(() => composeBoard(ballots, now), [ballots, now]);
  if (board.length === 0) return <p className={styles.notice}>{t.empty}</p>;
  return (
    <div className={styles.board}>
      {board.map((group) => (
        <section key={group.horizon} className={styles.boardGroup} data-horizon={group.horizon}>
          <h3 className={styles.boardHead}>{t.horizons[group.horizon]}</h3>
          <ol className={styles.boardRows}>
            {group.rows.map((ballot) => (
              <BoardRow key={ballot.vote.id} {...props} ballot={ballot} />
            ))}
          </ol>
          {group.more > 0 ? (
            <p className={styles.more}>{t.more(formatCount(group.more, locale))}</p>
          ) : null}
        </section>
      ))}
    </div>
  );
}
