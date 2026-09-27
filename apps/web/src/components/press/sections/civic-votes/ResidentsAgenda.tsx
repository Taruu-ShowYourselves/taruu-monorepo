'use client';

import { useId, useMemo } from 'react';
import { CIVIC_CATEGORY_LABELS } from '@sync/shared';
import { composeAgenda } from '@/lib/living-consensus/civic-votes';
import { countOf, formatCount } from '@/lib/living-consensus/civic-format';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { VariantProps } from './ListShared';
import { Facts } from './Facts';
import { AnswerGroup, SourceLine, TimeLeft, TopicTitle } from './parts';
import styles from './CivicVotes.module.css';

function Item(props: VariantProps & { ballot: CivicBallot; number: string; stamped: boolean }) {
  const { ballot, number, stamped, locale, t, now, topicHref, onAnswer, pendingId } = props;
  const titleId = useId();
  return (
    <li className={styles.agendaItem}>
      <span className={styles.agendaNumber} aria-hidden="true">
        {number}
      </span>
      <div className={styles.agendaBody}>
        <Facts as="div" className={styles.agendaMeta}>
          <TimeLeft ballot={ballot} locale={locale} t={t} now={now} />
          {stamped && ballot.vote.participants === 0 ? (
            <span className={styles.stamp}>{t.notHeard}</span>
          ) : null}
        </Facts>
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
 * V6 - סדר היום של התושבים. The open topics - every one raised by residents -
 * as a numbered agenda: a chapter per category, most open topics first, items
 * in running order. A chapter's tail opens the full list on My Concerns.
 */
export function ResidentsAgenda(
  props: VariantProps & { concernsHref: (category: string) => string }
) {
  const { ballots, now, t, locale, concernsHref } = props;
  const agenda = useMemo(() => composeAgenda(ballots, now), [ballots, now]);
  if (agenda.length === 0) return <p className={styles.notice}>{t.empty}</p>;
  // When no item has been answered, say it once - a stamp on every row is noise.
  const noneHeard = agenda.every((chapter) =>
    chapter.items.every((ballot) => ballot.vote.participants === 0)
  );
  return (
    <div className={styles.agenda}>
      <div className={styles.agendaHead}>
        <h3 className={styles.concernsTitle}>{t.agendaTitle}</h3>
        <p className={styles.deck}>{t.agendaDeck}</p>
        {noneHeard ? <p className={styles.stampLine}>{t.noneHeard}</p> : null}
      </div>
      {agenda.map((chapter) => {
        const label = chapter.category
          ? CIVIC_CATEGORY_LABELS[chapter.category][locale]
          : t.unclassified;
        const total = chapter.items.length + chapter.more;
        return (
          <section key={chapter.category ?? 'none'} className={styles.chapter}>
            <header className={styles.chapterHead}>
              <span className={styles.chapterNumber} aria-hidden="true">
                {formatCount(chapter.number, locale)}
              </span>
              <h3 className={styles.chapterTitle}>{label}</h3>
              <span className={styles.chapterCount}>
                {t.chapterOpen(countOf(total, locale))}
              </span>
            </header>
            <ol className={styles.agendaItems}>
              {chapter.items.map((ballot, at) => (
                <Item
                  key={ballot.vote.id}
                  {...props}
                  ballot={ballot}
                  stamped={!noneHeard}
                  number={`${formatCount(chapter.number, locale)}.${formatCount(at + 1, locale)}`}
                />
              ))}
            </ol>
            {chapter.more > 0 && chapter.category ? (
              <a className={styles.chapterMore} href={concernsHref(chapter.category)}>
                {t.chapterMore(countOf(total, locale))}
                <span aria-hidden="true">{locale === 'he' ? ' ←' : ' →'}</span>
              </a>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
