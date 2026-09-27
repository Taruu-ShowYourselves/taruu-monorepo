'use client';

import { useId, useMemo } from 'react';
import { composePairs } from '@/lib/living-consensus/civic-votes';
import { formatAgo, formatCount } from '@/lib/living-consensus/civic-format';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { VariantProps } from './ListShared';
import { AnswerGroup, TimeLeft, TopicTitle } from './parts';
import styles from './CivicVotes.module.css';

function Pair(props: VariantProps & { ballot: CivicBallot }) {
  const { ballot, locale, t, now, topicHref, onAnswer, pendingId } = props;
  const titleId = useId();
  const source = ballot.source;
  const ago = source ? formatAgo(source.observedAt, now, locale) : null;
  return (
    <li className={styles.pair}>
      <div className={styles.pairHead}>
        <TopicTitle
          ballot={ballot}
          id={titleId}
          href={topicHref(ballot.vote.id)}
          onAnswer={onAnswer}
          className={styles.rowTitle}
        />
        <TimeLeft ballot={ballot} locale={locale} t={t} now={now} />
      </div>
      <dl className={styles.ledger}>
        <div className={styles.ledgerSide}>
          <dt className={styles.ledgerLabel}>{t.there}</dt>
          {source ? (
            <>
              <dd className={styles.figure}>
                {formatCount(source.comments, locale)}
                <span className={styles.figureUnit}>{t.commentsUnit}</span>
              </dd>
              <dd className={styles.figureNote}>
                {t.sourceCounts(
                  formatCount(source.comments, locale),
                  formatCount(source.reactions, locale)
                )}
                {ago ? ` · ${t.counted(ago)}` : null}
                {source.url ? (
                  <>
                    {' · '}
                    <a
                      className={styles.sourceLink}
                      href={source.url}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      {t.sourceLink}
                    </a>
                  </>
                ) : null}
              </dd>
            </>
          ) : (
            <dd className={styles.figureNote}>{t.noSource}</dd>
          )}
        </div>
        <div className={styles.ledgerSide} data-side="here">
          <dt className={styles.ledgerLabel}>{t.here}</dt>
          <dd className={styles.figure}>
            {formatCount(ballot.vote.participants, locale)}
            <span className={styles.figureUnit}>{t.answersUnit}</span>
          </dd>
          <dd className={styles.figureNote}>
            {ballot.vote.participants === 0
              ? t.answeredNone
              : t.answered(formatCount(ballot.vote.participants, locale))}
          </dd>
        </div>
      </dl>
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
 * V3 - שם / כאן. Each pressing topic sets two labelled counts side by side:
 * the comments on its source post, and the residents who answered here. No
 * gap is computed; the resident reads both.
 */
export function ThereHere(props: VariantProps) {
  const pairs = useMemo(() => composePairs(props.ballots, props.now), [props.ballots, props.now]);
  if (pairs.length === 0) return <p className={styles.notice}>{props.t.empty}</p>;
  return (
    <ol className={styles.pairs}>
      {pairs.map((ballot) => (
        <Pair key={ballot.vote.id} {...props} ballot={ballot} />
      ))}
    </ol>
  );
}
