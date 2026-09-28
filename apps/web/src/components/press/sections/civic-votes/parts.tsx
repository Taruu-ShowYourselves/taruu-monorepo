'use client';

import type { CSSProperties, MouseEvent } from 'react';
import type { Locale } from '@/lib/i18n';
import type { CivicBallot, SourceActivity } from '@/lib/living-consensus/ballot';
import {
  countOf,
  formatAgo,
  formatCivicDate,
  formatTimeLeft,
} from '@/lib/living-consensus/civic-format';
import type { CivicVotesCopy } from './copy';
import { Facts } from './Facts';
import styles from './CivicVotes.module.css';

export type Answer = (voteId: string, optionId: string | null, from: HTMLElement | null) => void;

interface PartProps {
  readonly ballot: CivicBallot;
  readonly locale: Locale;
  readonly t: CivicVotesCopy;
}

/**
 * The click label a ballot's answers report: the press is counted, never
 * which option it was - no tally before a ballot closes (§2).
 */
const ANSWERS_EVENT = 'civic-answer';

/**
 * The longest word among a ballot's labels, in characters: the narrowest an
 * answer cell may be before a word would break (`--answer-glyphs`).
 */
export const longestWord = (labels: readonly string[]): number =>
  Math.max(0, ...labels.flatMap((label) => label.split(/\s+/u)).map((word) => [...word].length));

/**
 * A topic's answers: every actual option, in the ballot's order, one neutral
 * style and one size (docs/CIVIC_VOTES_SECTION.md §3). Labelled by the topic.
 */
export function AnswerGroup({
  ballot,
  t,
  titleId,
  describedBy,
  onAnswer,
  pendingId,
  answered = null,
  size = 'large',
}: Omit<PartProps, 'locale'> & {
  titleId: string;
  /** The id of a line that says how to answer - read with the group. */
  describedBy?: string;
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
  // One group element in both states, so a focus kept inside it survives the
  // swap from answers to the answered line (`focusAfter`).
  if (answered) {
    return (
      <div
        role="group"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        className={styles.answers}
        data-size={size}
        data-ga={ANSWERS_EVENT}
      >
        <button
          type="button"
          aria-haspopup="dialog"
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
      aria-describedby={describedBy}
      aria-busy={pending || undefined}
      className={styles.answers}
      data-size={size}
      data-ga={ANSWERS_EVENT}
      // The column count and the narrowest cell are the data's.
      style={
        {
          '--answers': ballot.options.length,
          '--answer-glyphs': longestWord(ballot.options.map((option) => option.label)),
        } as CSSProperties
      }
    >
      {ballot.options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-haspopup="dialog"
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

/**
 * What happens with an answer, for the resident who asks: the question was
 * raised by residents, it is open now (the current step, and "your answer is
 * in" once a ballot is recorded), it closes on a date on the civic clock, and
 * then its result is public on the question's page - which is what the page
 * does, and all it promises (§2: Taruu's consultation, not a municipal
 * decision). Closed until asked, so the card stays one question.
 */
export function AnswerPath({
  ballot,
  locale,
  t,
  answered,
}: PartProps & { answered: boolean }) {
  const closes = formatCivicDate(ballot.vote.endDate, locale);
  return (
    <details className={styles.path}>
      <summary className={styles.pathAsk}>{t.pathAsk}</summary>
      <ol className={styles.pathSteps}>
        <li className={styles.pathStep}>{t.pathRaised}</li>
        <li className={styles.pathStep} aria-current="step">
          {answered ? t.pathAnswered : t.pathOpen}
        </li>
        {closes ? (
          <li className={styles.pathStep}>
            <time dateTime={ballot.vote.endDate}>{t.pathCloses(closes)}</time>
          </li>
        ) : null}
        <li className={styles.pathStep}>{t.pathPublic}</li>
      </ol>
    </details>
  );
}

/** "Closes in 4 days" - the deadline, in spot ink. Not a live region. */
export function TimeLeft({
  ballot,
  locale,
  t,
  now,
  className = styles.deadline,
}: PartProps & { now: number; className?: string }) {
  const left = formatTimeLeft(ballot.vote.endDate, now, locale);
  if (!left) return null;
  return (
    <time className={className} dateTime={ballot.vote.endDate}>
      {t.closes(left)}
    </time>
  );
}

/** Answers here: a count without a stance, and an honest zero. */
export function AnsweredHere({ ballot, locale, t }: PartProps) {
  const count = ballot.vote.participants;
  return (
    <p className={styles.here}>
      {count === 0 ? t.answeredNone : t.answered(countOf(count, locale))}
    </p>
  );
}

type SourceCount = 'comments' | 'reactions';

/**
 * The source post's counts as one line - "6 תגובות · 59 סימונים בפוסט
 * המקורי". A zero is left out rather than printed, and so is a count the
 * caller already shows; null when nothing is left to say.
 */
export function sourceFacts(
  t: CivicVotesCopy,
  source: SourceActivity,
  locale: Locale,
  shown: readonly SourceCount[] = []
): string | null {
  const words: readonly (readonly [SourceCount, CivicVotesCopy['comments']])[] = [
    ['comments', t.comments],
    ['reactions', t.reactions],
  ];
  const facts = words
    .filter(([key]) => source[key] > 0 && !shown.includes(key))
    .map(([key, word]) => word(countOf(source[key], locale)));
  return facts.length > 0 ? t.onSource(facts.join(' · ')) : null;
}

/** Interactions on the source post: labelled counts, the link, when counted. */
export function SourceLine({ ballot, locale, t, now }: PartProps & { now: number }) {
  const source = ballot.source;
  if (!source) return <p className={styles.source}>{t.noSource}</p>;
  const ago = formatAgo(source.observedAt, now, locale);
  const facts = sourceFacts(t, source, locale);
  if (!facts && !source.url) return null;
  return (
    <Facts className={styles.source}>
      {facts ? <span className={styles.nums}>{facts}</span> : null}
      {facts && ago ? <span className={styles.counted}>{t.counted(ago)}</span> : null}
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
    </Facts>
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
  as?: 'h3' | 'h4' | 'h5';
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
