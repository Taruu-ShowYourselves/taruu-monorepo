'use client';

import { useId, useMemo } from 'react';
import { composeHeadlines } from '@/lib/living-consensus/civic-votes';
import { formatCount } from '@/lib/living-consensus/civic-format';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { VariantProps } from './ListShared';
import { AnswerGroup, AnsweredHere, SourceLine, TimeLeft, TopicTitle } from './parts';
import styles from './CivicVotes.module.css';

type Tier = 'lead' | 'feature' | 'brief';

function Story(props: VariantProps & { ballot: CivicBallot; tier: Tier }) {
  const { ballot, tier, locale, t, now, topicHref, onAnswer, pendingId } = props;
  const titleId = useId();
  return (
    <article className={styles.story} data-tier={tier} aria-labelledby={titleId}>
      <TimeLeft ballot={ballot} locale={locale} t={t} now={now} />
      <TopicTitle
        ballot={ballot}
        id={titleId}
        href={topicHref(ballot.vote.id)}
        onAnswer={onAnswer}
        className={styles.storyTitle}
        as={tier === 'brief' ? 'h4' : 'h3'}
      />
      {tier !== 'brief' && ballot.summary ? (
        <p className={styles.summary}>{ballot.summary}</p>
      ) : null}
      <AnswerGroup
        ballot={ballot}
        t={t}
        titleId={titleId}
        onAnswer={onAnswer}
        pendingId={pendingId}
        answered={props.answered.get(ballot.vote.id) ?? null}
        size={tier === 'lead' ? 'large' : 'compact'}
      />
      {tier === 'lead' ? (
        <div className={styles.evidence}>
          <SourceLine ballot={ballot} locale={locale} t={t} now={now} />
          <AnsweredHere ballot={ballot} locale={locale} t={t} />
        </div>
      ) : null}
    </article>
  );
}

/**
 * V5 - כותרת = קלפי. The broadsheet front where every headline is a question:
 * the headline stays a link, its answers sit right beneath it.
 */
export function HeadlineBallot(props: VariantProps) {
  const front = useMemo(
    () => composeHeadlines(props.ballots, props.now),
    [props.ballots, props.now]
  );
  const { t, locale } = props;
  if (front.lead.length === 0) return <p className={styles.notice}>{t.empty}</p>;
  return (
    <div className={styles.front}>
      <div className={styles.frontLead}>
        {front.lead.map((ballot) => (
          <Story key={ballot.vote.id} {...props} ballot={ballot} tier="lead" />
        ))}
      </div>
      <div className={styles.frontFeatures}>
        {front.features.map((ballot) => (
          <Story key={ballot.vote.id} {...props} ballot={ballot} tier="feature" />
        ))}
      </div>
      <div className={styles.frontBriefs}>
        {front.briefs.map((ballot) => (
          <Story key={ballot.vote.id} {...props} ballot={ballot} tier="brief" />
        ))}
        {front.more > 0 ? (
          <p className={styles.more}>{t.more(formatCount(front.more, locale))}</p>
        ) : null}
      </div>
    </div>
  );
}
