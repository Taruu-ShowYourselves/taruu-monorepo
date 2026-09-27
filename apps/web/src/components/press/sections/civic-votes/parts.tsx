'use client';

import type { CSSProperties, MouseEvent } from 'react';
import type { Locale } from '@/lib/i18n';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import { formatAgo, formatCount, formatTimeLeft } from '@/lib/living-consensus/civic-format';
import type { CivicVotesCopy } from './copy';
import styles from './CivicVotes.module.css';

export type Answer = (voteId: string, optionId: string | null, from: HTMLElement | null) => void;

interface PartProps {
  readonly ballot: CivicBallot;
  readonly locale: Locale;
  readonly t: CivicVotesCopy;
}

/**
 * A topic's answers: every actual option, in the ballot's order, one neutral
 * style and one size (docs/CIVIC_VOTES_SECTION.md §3). Labelled by the topic.
 */
export function AnswerGroup({
  ballot,
  t,
  titleId,
  onAnswer,
  pendingId,
  answered = null,
  size = 'large',
}: Omit<PartProps, 'locale'> & {
  titleId: string;
  onAnswer: Answer;
  pendingId: string | null;
  /** The option the resident chose in this visit; its answers give way to the result. */
  answered?: string | null;
  size?: 'large' | 'compact';
}) {
  const pending = pendingId === ballot.vote.id;
  const chosen = answered
    ? (ballot.options.find((option) => option.id === answered)?.label ?? null)
    : null;
  if (answered) {
    return (
      <div role="group" aria-labelledby={titleId} className={styles.answers} data-size={size}>
        <button
          type="button"
          className={styles.answeredButton}
          onClick={(event: MouseEvent<HTMLButtonElement>) =>
            onAnswer(ballot.vote.id, null, event.currentTarget)
          }
        >
          <span aria-hidden="true">✓ </span>
          {t.answeredYou(chosen ?? '')}
        </button>
      </div>
    );
  }
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      aria-busy={pending || undefined}
      className={styles.answers}
      data-size={size}
      // One row for the topic's own options: the column count is the data's.
      style={{ '--answers': ballot.options.length } as CSSProperties}
    >
      {ballot.options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={styles.answer}
          // Not `disabled`: a disabled button drops focus, and the dialog
          // could then not hand it back to the answer that opened it.
          aria-disabled={pending || undefined}
          onClick={(event: MouseEvent<HTMLButtonElement>) => {
            if (!pending) onAnswer(ballot.vote.id, option.id, event.currentTarget);
          }}
        >
          {option.label}
        </button>
      ))}
      {pending ? (
        <span className={styles.pending} role="status">
          {t.opening}
        </span>
      ) : null}
    </div>
  );
}

/** "Closes in 4 days" - the deadline, in spot ink. Not a live region. */
export function TimeLeft({ ballot, locale, t, now }: PartProps & { now: number }) {
  const left = formatTimeLeft(ballot.vote.endDate, now, locale);
  if (!left) return null;
  return (
    <time className={styles.deadline} dateTime={ballot.vote.endDate}>
      {t.closes(left)}
    </time>
  );
}

/** Answers here: a count without a stance, and an honest zero. */
export function AnsweredHere({ ballot, locale, t }: PartProps) {
  const count = ballot.vote.participants;
  return (
    <p className={styles.here}>
      {count === 0 ? t.answeredNone : t.answered(formatCount(count, locale))}
    </p>
  );
}

/** Interactions on the source post: labelled counts, the link, when counted. */
export function SourceLine({ ballot, locale, t, now }: PartProps & { now: number }) {
  const source = ballot.source;
  if (!source) return <p className={styles.source}>{t.noSource}</p>;
  const ago = formatAgo(source.observedAt, now, locale);
  return (
    <p className={styles.source}>
      <span className={styles.nums}>
        {t.sourceCounts(
          formatCount(source.comments, locale),
          formatCount(source.reactions, locale)
        )}
      </span>
      {ago ? <span className={styles.counted}>{t.counted(ago)}</span> : null}
      {source.url ? (
        <a
          className={styles.sourceLink}
          href={source.url}
          target="_blank"
          rel="noreferrer noopener"
        >
          {t.sourceLink}
          <span aria-hidden="true"> ↗</span>
        </a>
      ) : null}
    </p>
  );
}

/** A topic's headline as a real link to its page; a plain click opens it in place. */
export function TopicTitle({
  ballot,
  id,
  href,
  onAnswer,
  className,
  as: Heading = 'h3',
}: {
  ballot: CivicBallot;
  id: string;
  href: string;
  onAnswer: Answer;
  className: string;
  as?: 'h3' | 'h4';
}) {
  return (
    <Heading id={id} className={className}>
      <a
        className={styles.titleLink}
        href={href}
        onClick={(event: MouseEvent<HTMLAnchorElement>) => {
          if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          )
            return;
          event.preventDefault();
          onAnswer(ballot.vote.id, null, event.currentTarget);
        }}
      >
        {ballot.vote.title}
      </a>
    </Heading>
  );
}
