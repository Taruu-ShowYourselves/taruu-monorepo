'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { Locale } from '@/lib/i18n';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import { composeQueue, nextUnanswered } from '@/lib/living-consensus/civic-votes';
import { countOf, formatCount } from '@/lib/living-consensus/civic-format';
import { CIVIC_VOTES } from '@/lib/living-consensus/params';
import type { CivicVotesCopy } from './copy';
import { Facts } from './Facts';
import {
  AnswerGroup,
  AnsweredHere,
  AnswerPath,
  SourceLine,
  TimeLeft,
  type Answer,
} from './parts';
import styles from './CivicVotes.module.css';

interface NextQuestionProps {
  readonly ballots: readonly CivicBallot[];
  readonly locale: Locale;
  readonly t: CivicVotesCopy;
  readonly now: number;
  readonly initialTopic: string | null;
  readonly topicHref: (voteId: string) => string;
  readonly onAnswer: Answer;
  readonly pendingId: string | null;
  readonly answered: ReadonlyMap<string, string>;
  /** The topic sheet is open - the card does not move under it. */
  readonly sheetOpen: boolean;
}

/**
 * Bring a strip's item into view along the strip only - never the page - with
 * its inline-start edge at the strip's, in either direction.
 */
function revealInStrip(strip: HTMLElement, item: HTMLElement, smooth: boolean) {
  if (strip.scrollWidth <= strip.clientWidth) return;
  const bounds = strip.getBoundingClientRect();
  const box = item.getBoundingClientRect();
  if (box.left >= bounds.left && box.right <= bounds.right) return;
  const rtl = getComputedStyle(strip).direction === 'rtl';
  const left = rtl ? box.right - bounds.right : box.left - bounds.left;
  strip.scrollBy({ left, behavior: smooth ? 'smooth' : 'auto' });
}

/** Reflect the current topic in the URL without a navigation. */
function rememberTopic(voteId: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('topic', voteId);
  window.history.replaceState(window.history.state, '', url);
}

/**
 * V1 - השאלה הבאה. One question fills the section: the question, what it is
 * about, where it is being talked about, the deadline, and the answers on the
 * card. Next / previous walk the running order by button, arrow key (RTL-aware)
 * or swipe; the rail beside it lists the day's queue for scouting.
 */
export function NextQuestion({
  ballots,
  locale,
  t,
  now,
  initialTopic,
  topicHref,
  onAnswer,
  pendingId,
  answered,
  sheetOpen,
}: NextQuestionProps) {
  const { queue } = useMemo(() => composeQueue(ballots, now), [ballots, now]);
  // The active topic keeps its identity while the queue re-ranks.
  const [currentId, setCurrentId] = useState<string | null>(
    () =>
      queue.find((ballot) => ballot.vote.id === initialTopic)?.vote.id ?? queue[0]?.vote.id ?? null
  );
  const index = Math.max(
    0,
    queue.findIndex((ballot) => ballot.vote.id === currentId)
  );
  const ballot = queue[index] ?? null;
  const titleId = useId();
  const promptId = useId();
  const noteId = useId();
  const swipe = useRef<{ x: number; width: number } | null>(null);
  const railRef = useRef<HTMLOListElement | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const questionRef = useRef<HTMLHeadingElement | null>(null);
  // Set when a move starts with focus inside the card: the controls that held
  // it may be replaced by the next question's, so focus follows the question.
  const refocus = useRef(false);
  const reducedMotion = useReducedMotion();

  // A topic named after hydration - a cached page reads `?topic=` on the
  // client - opens once, if it is in the day's queue.
  const named = useRef(initialTopic);
  useEffect(() => {
    if (!initialTopic || named.current === initialTopic) return;
    named.current = initialTopic;
    if (queue.some((entry) => entry.vote.id === initialTopic)) setCurrentId(initialTopic);
  }, [initialTopic, queue]);

  // The strip follows the card when the question changes - keyed on the
  // question, not its position, so a live re-rank never moves the strip
  // under the resident's finger or focus.
  useEffect(() => {
    const rail = railRef.current;
    const item = rail?.querySelector('[aria-current="true"]');
    if (rail && item instanceof HTMLElement) revealInStrip(rail, item, !reducedMotion);
  }, [currentId, reducedMotion]);

  // Focus never falls to the page: when the control that held it left with
  // the last question, the new question takes it.
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    const card = cardRef.current;
    if (card && !card.contains(document.activeElement)) questionRef.current?.focus();
  }, [currentId]);

  const go = useCallback(
    (to: number) => {
      const target = queue[to];
      if (!target) return;
      refocus.current = cardRef.current?.contains(document.activeElement) ?? false;
      setCurrentId(target.vote.id);
      rememberTopic(target.vote.id);
    },
    [queue]
  );

  // Answered, and the sheet closed: the next unanswered question comes up by
  // itself - once per answer, so stepping back to an answered one stays put.
  const advancedFrom = useRef<string | null>(null);
  useEffect(() => {
    if (sheetOpen || !currentId || !answered.has(currentId)) return;
    if (advancedFrom.current === currentId) return;
    advancedFrom.current = currentId;
    const next = nextUnanswered(queue, index, answered);
    if (next !== -1) go(next);
  }, [sheetOpen, answered, currentId, queue, index, go]);

  const forwardKey = locale === 'he' ? 'ArrowLeft' : 'ArrowRight';
  const backKey = locale === 'he' ? 'ArrowRight' : 'ArrowLeft';

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === forwardKey) {
      event.preventDefault();
      go(index + 1);
    } else if (event.key === backKey) {
      event.preventDefault();
      go(index - 1);
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'mouse') return;
    swipe.current = { x: event.clientX, width: event.currentTarget.clientWidth };
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.width === 0) return;
    const moved = (event.clientX - start.x) / start.width;
    if (Math.abs(moved) < CIVIC_VOTES.swipeShare) return;
    // In RTL the next card waits on the left: a swipe to the right brings it.
    const forward = locale === 'he' ? moved > 0 : moved < 0;
    go(forward ? index + 1 : index - 1);
  };

  if (!ballot) return <p className={styles.notice}>{t.empty}</p>;

  const done = queue.filter((entry) => answered.has(entry.vote.id)).length;
  const position = t.ofTotal(formatCount(index + 1, locale), formatCount(queue.length, locale));

  return (
    <div className={styles.next} onKeyDown={onKeyDown}>
      <article
        ref={cardRef}
        className={styles.card}
        aria-labelledby={titleId}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        <Facts as="div" className={styles.cardMeta}>
          <span className={styles.progress}>{position}</span>
          <TimeLeft ballot={ballot} locale={locale} t={t} now={now} />
        </Facts>
        <h3 id={titleId} ref={questionRef} tabIndex={-1} className={styles.question}>
          {ballot.vote.title}
        </h3>
        {ballot.summary ? <p className={styles.summary}>{ballot.summary}</p> : null}
        <p id={promptId} className={styles.prompt}>
          {t.prompt}
        </p>
        <p id={noteId} className={styles.promptNote}>
          {t.promptNote}
        </p>
        <AnswerGroup
          ballot={ballot}
          t={t}
          titleId={titleId}
          describedBy={`${promptId} ${noteId}`}
          onAnswer={onAnswer}
          pendingId={pendingId}
          answered={answered.get(ballot.vote.id) ?? null}
        />
        <AnswerPath ballot={ballot} locale={locale} t={t} answered={answered.has(ballot.vote.id)} />
        <div className={styles.evidence}>
          <SourceLine ballot={ballot} locale={locale} t={t} now={now} />
          <AnsweredHere ballot={ballot} locale={locale} t={t} />
        </div>
        <div className={styles.nav}>
          <button
            type="button"
            className={styles.navButton}
            // Not `disabled`: a disabled button drops focus at the end of the queue.
            aria-disabled={index === 0 || undefined}
            onClick={() => go(index - 1)}
          >
            <span aria-hidden="true">{locale === 'he' ? '→' : '←'}</span>
            {t.previous}
          </button>
          <a
            className={styles.topicLink}
            href={topicHref(ballot.vote.id)}
            onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              onAnswer(ballot.vote.id, null, event.currentTarget);
            }}
          >
            {t.readTopic}
          </a>
          <button
            type="button"
            className={styles.navButton}
            aria-disabled={index >= queue.length - 1 || undefined}
            onClick={() => go(index + 1)}
          >
            {t.next}
            <span aria-hidden="true">{locale === 'he' ? '←' : '→'}</span>
          </button>
        </div>
        <p className={styles.srOnly} role="status" aria-live="polite">
          {t.movedTo(position, ballot.vote.title)}
        </p>
      </article>

      <nav aria-label={t.queue}>
        <h3 className={styles.railTitle}>
          {t.queue}
          {done > 0 ? (
            <span className={styles.railDone}>
              {' · '}
              {t.queueDone(countOf(done, locale), countOf(queue.length, locale))}
            </span>
          ) : null}
        </h3>
        <ol ref={railRef} className={styles.rail}>
          {queue.map((entry, at) => (
            <li key={entry.vote.id}>
              <button
                type="button"
                className={styles.railItem}
                aria-current={at === index ? 'true' : undefined}
                onClick={() => go(at)}
              >
                <span className={styles.railIndex}>{formatCount(at + 1, locale)}</span>
                <span className={styles.railText}>
                  {entry.vote.title}
                  {answered.has(entry.vote.id) ? (
                    <span className={styles.railDone}> · ✓ {t.answeredMark}</span>
                  ) : null}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
