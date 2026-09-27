import { useId, type ReactNode } from 'react';
import { CIVIC_CATEGORY_LABELS } from '@sync/shared';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { VariantProps } from './ListShared';
import { Facts } from './Facts';
import { AnswerGroup, SourceLine, TimeLeft, TopicTitle } from './parts';
import styles from './CivicVotes.module.css';

/**
 * One open topic as a docket line: category, deadline and an optional note,
 * the headline, its source, and its answers beside it.
 */
export function DocketRow(
  props: VariantProps & { ballot: CivicBallot; note?: ReactNode; titleAs?: 'h4' | 'h5' }
) {
  const { ballot, locale, t, now, topicHref, onAnswer, pendingId, note, titleAs = 'h4' } = props;
  const titleId = useId();
  return (
    <li className={styles.docketRow}>
      <div className={styles.docketText}>
        <Facts className={styles.docketMeta}>
          {ballot.vote.category ? CIVIC_CATEGORY_LABELS[ballot.vote.category][locale] : null}
          {note}
          <TimeLeft ballot={ballot} locale={locale} t={t} now={now} />
        </Facts>
        <TopicTitle
          ballot={ballot}
          id={titleId}
          href={topicHref(ballot.vote.id)}
          onAnswer={onAnswer}
          className={styles.rowTitle}
          as={titleAs}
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
