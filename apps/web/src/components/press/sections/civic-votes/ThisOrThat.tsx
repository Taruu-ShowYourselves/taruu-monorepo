'use client';

import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
import { CIVIC_CATEGORY_LABELS } from '@sync/shared';
import { composeDuel, composeQueue } from '@/lib/living-consensus/civic-votes';
import { countOf } from '@/lib/living-consensus/civic-format';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { VariantProps } from './ListShared';
import { Facts } from './Facts';
import { AnswerGroup, SourceLine, TimeLeft } from './parts';
import styles from './CivicVotes.module.css';

type Pick = (ballot: CivicBallot, from: HTMLElement) => void;

function DuelCard(
  props: VariantProps & { ballot: CivicBallot; onPick: Pick | null }
) {
  const { ballot, locale, t, now, onPick, onAnswer, pendingId, answered } = props;
  const titleId = useId();
  return (
    <article className={styles.duelCard} aria-labelledby={titleId}>
      <Facts className={styles.docketMeta}>
        {ballot.vote.category ? CIVIC_CATEGORY_LABELS[ballot.vote.category][locale] : null}
        <TimeLeft ballot={ballot} locale={locale} t={t} now={now} />
      </Facts>
      <h4 id={titleId} className={styles.duelTitle}>
        {ballot.vote.title}
      </h4>
      {ballot.summary ? <p className={styles.duelSummary}>{ballot.summary}</p> : null}
      <SourceLine ballot={ballot} locale={locale} t={t} now={now} />
      {onPick ? (
        <button
          type="button"
          className={styles.duelPick}
          // The visible words first (label in name), then which topic.
          aria-label={`${t.duelPick}: ${ballot.vote.title}`}
          aria-busy={pendingId === ballot.vote.id || undefined}
          onClick={(event) => onPick(ballot, event.currentTarget)}
        >
          {t.duelPick}
        </button>
      ) : (
        <AnswerGroup
          ballot={ballot}
          t={t}
          titleId={titleId}
          onAnswer={onAnswer}
          pendingId={pendingId}
          answered={answered.get(ballot.vote.id) ?? null}
        />
      )}
    </article>
  );
}

/**
 * V8 - זה או זה. The day's questions, two at a time: the resident picks the one that
 * touches them more, and it opens for their answer; the other waits for the
 * next pass. A choice between two is a navigation, never a ranking - nothing
 * about the pick is recorded. "Neither" is first-class and sets both aside.
 */
export function ThisOrThat(props: VariantProps & { sheetOpen: boolean }) {
  const { ballots, now, t, locale, onAnswer, answered, sheetOpen } = props;
  // The day's queue, as V1 walks it; its order is fixed per round, so a pair
  // never re-ranks while it is read.
  const [rankedAt, setRankedAt] = useState(now);
  const ranked = useMemo(() => composeQueue(ballots, rankedAt).queue, [ballots, rankedAt]);
  const [setAside, setSetAside] = useState<ReadonlySet<string>>(() => new Set());
  const [round, setRound] = useState(0);
  const duel = composeDuel(ranked, answered, setAside, round);

  const promptRef = useRef<HTMLHeadingElement | null>(null);
  const moved = useRef(false);
  /** Next round: `aside` joins the set-aside topics (a new pass when null). */
  const advance = (aside: readonly string[] | null) => {
    setSetAside((current) => (aside === null ? new Set() : new Set([...current, ...aside])));
    setRound((current) => current + 1);
    setRankedAt(now);
    moved.current = true;
  };
  // A new pair takes the focus the old one held, from the prompt.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    promptRef.current?.focus();
  }, [round]);

  // A pick opens the sheet; the round moves on once it closes, whatever was answered.
  const [picked, setPicked] = useState<readonly string[] | null>(null);
  const sheetWasOpen = useRef(false);
  useEffect(() => {
    if (sheetOpen) {
      sheetWasOpen.current = true;
      return;
    }
    if (!sheetWasOpen.current || !picked) return;
    sheetWasOpen.current = false;
    setPicked(null);
    advance(picked);
    // `advance` reads only setters and the clock; the close is the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen, picked]);

  const onPick: Pick = (ballot, from) => {
    setPicked(duel.pair.map((entry) => entry.vote.id));
    onAnswer(ballot.vote.id, null, from);
  };

  const count = duel.pair.length;
  const heading =
    count === 2
      ? t.duelPrompt
      : count === 1
        ? duel.left === 1
          ? t.duelLast
          : t.duelLastInPass
        : duel.left === 0
          ? t.duelAllAnswered
          : t.duelDone;

  return (
    <div className={styles.duel}>
      <div className={styles.duelHead}>
        <h3 ref={promptRef} tabIndex={-1} className={styles.duelPrompt}>
          {heading}
        </h3>
        {count === 2 ? <p className={styles.deck}>{t.duelDeck}</p> : null}
      </div>
      {count > 0 ? (
        <div className={styles.duelPair} data-count={count}>
          {duel.pair.map((ballot, at) => (
            <Fragment key={ballot.vote.id}>
              {at > 0 ? (
                <p className={styles.duelOr} aria-hidden="true">
                  {t.duelOr}
                </p>
              ) : null}
              <DuelCard {...props} ballot={ballot} onPick={count === 2 ? onPick : null} />
            </Fragment>
          ))}
        </div>
      ) : null}
      <div className={styles.duelFoot}>
        {count > 0 ? (
          <button
            type="button"
            className={styles.navButton}
            onClick={() => advance(duel.pair.map((entry) => entry.vote.id))}
          >
            {count === 2 ? t.duelNeither : t.duelSkip}
            <span aria-hidden="true">{locale === 'he' ? ' ←' : ' →'}</span>
          </button>
        ) : duel.left > 0 ? (
          <button type="button" className={styles.navButton} onClick={() => advance(null)}>
            {t.duelAgain}
          </button>
        ) : null}
        {duel.left > 0 ? (
          <p className={styles.duelLeft}>{t.duelLeft(countOf(duel.left, locale))}</p>
        ) : null}
      </div>
    </div>
  );
}
