'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { localePrefix, type Locale } from '@/lib/i18n';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { VoteVariant } from '@/lib/living-consensus/civic-votes';
import { FRONT } from '@/lib/living-consensus/params';
import { CIVIC_VOTES_COPY } from './copy';
import { ClosingBoard } from './ClosingBoard';
import { HeadlineBallot } from './HeadlineBallot';
import { MyConcerns } from './MyConcerns';
import { NextQuestion } from './NextQuestion';
import { ResidentsAgenda } from './ResidentsAgenda';
import { ThereHere } from './ThereHere';
import { ThisOrThat } from './ThisOrThat';
import { useBallotAnswer } from './useBallotAnswer';

const TopicDialog = dynamic(() => import('../TopicDialog').then((m) => m.TopicDialog), {
  ssr: false,
});

interface CivicVotesClientProps {
  readonly variant: VoteVariant;
  readonly locale: Locale;
  readonly ballots: readonly CivicBallot[];
  readonly renderedAt: number;
  readonly initialTopic: string | null;
  readonly initialConcerns: string | null;
  readonly initialQuery: string | null;
  /** The town on screen - for links into another variant of the same town. */
  readonly scope: string;
}

/** The section's interactive part: the chosen variant, and the one dialog they all answer through. */
export function CivicVotesClient({
  variant,
  locale,
  ballots,
  renderedAt,
  initialTopic,
  initialConcerns,
  initialQuery,
  scope,
}: CivicVotesClientProps) {
  const t = CIVIC_VOTES_COPY[locale];
  // The server's clock first, so the first client render matches it.
  const [now, setNow] = useState(renderedAt);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), FRONT.clockMs);
    return () => clearInterval(timer);
  }, []);

  const prefix = localePrefix(locale);
  const topicHref = useCallback((voteId: string) => `${prefix}/votes/${voteId}`, [prefix]);
  const ballot = useBallotAnswer(topicHref);
  const shared = {
    ballots,
    locale,
    t,
    now,
    topicHref,
    onAnswer: ballot.answer,
    pendingId: ballot.pendingId,
    answered: ballot.answered,
  };

  return (
    <>
      {variant === 'next' ? (
        <NextQuestion {...shared} initialTopic={initialTopic} sheetOpen={ballot.entry !== null} />
      ) : null}
      {variant === 'closing' ? <ClosingBoard {...shared} /> : null}
      {variant === 'there-here' ? <ThereHere {...shared} /> : null}
      {variant === 'concerns' ? (
        <MyConcerns {...shared} initialConcerns={initialConcerns} initialQuery={initialQuery} />
      ) : null}
      {variant === 'headline' ? <HeadlineBallot {...shared} /> : null}
      {variant === 'agenda' ? (
        <ResidentsAgenda
          {...shared}
          concernsHref={(category) =>
            `${prefix}/votes/preview/concerns?${new URLSearchParams({ scope, cat: category }).toString()}`
          }
        />
      ) : null}
      {variant === 'duel' ? <ThisOrThat {...shared} sheetOpen={ballot.entry !== null} /> : null}
      <TopicDialog
        entry={ballot.entry}
        intentOptionId={ballot.intentOptionId}
        returnFocus={ballot.returnFocus}
        onCast={ballot.recordCast}
        onClose={ballot.close}
        locale={locale}
      />
    </>
  );
}
