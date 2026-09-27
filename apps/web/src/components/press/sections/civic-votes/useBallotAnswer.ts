'use client';

import { useCallback, useState } from 'react';
import { useInPlaceTopic } from '../living-consensus/useInPlaceTopic';

interface Intent {
  readonly voteId: string;
  readonly optionId: string;
}

/**
 * An answer pressed on the section → the topic's own TopicDialog, open at that
 * option (docs/CIVIC_VOTES_SECTION.md §3, one participation path).
 *
 * The topic and the option travel together: a newer press replaces both, and
 * an option that is not the topic's is dropped rather than confirmed. When the
 * dialog cannot open, the press carries on to the topic's canonical page.
 * Focus returns to the pressed answer when the dialog closes.
 */
export function useBallotAnswer(topicHref: (voteId: string) => string) {
  const topic = useInPlaceTopic();
  const [intent, setIntent] = useState<Intent | null>(null);
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);

  const answer = useCallback(
    async (voteId: string, optionId: string | null, from: HTMLElement | null) => {
      setTrigger(from);
      setIntent(optionId ? { voteId, optionId } : null);
      const opened = await topic.open(voteId);
      if (!opened) window.location.assign(topicHref(voteId));
    },
    [topic, topicHref]
  );

  /** What the resident answered in this visit, by topic. */
  const [answered, setAnswered] = useState<ReadonlyMap<string, string>>(() => new Map());
  const recordCast = useCallback((voteId: string, optionId: string) => {
    setAnswered((current) => new Map(current).set(voteId, optionId));
  }, []);

  const close = useCallback(() => {
    topic.close();
    setIntent(null);
  }, [topic]);

  const entry = topic.entry;
  const intentOptionId =
    entry && intent && intent.voteId === entry.topic.id
      ? (entry.topic.options.find((option) => option.id === intent.optionId)?.id ?? null)
      : null;

  // The dialog hands focus back to the pressed answer itself (`returnFocus`).
  return {
    entry,
    intentOptionId,
    returnFocus: trigger,
    pendingId: topic.pendingId,
    answered,
    recordCast,
    answer,
    close,
  };
}
