'use client';

import { useId, useMemo, useState } from 'react';
import { CIVIC_CATEGORIES, CIVIC_CATEGORY_LABELS, type CivicCategory } from '@sync/shared';
import { composeDocket, concernsOf, searchBallots } from '@/lib/living-consensus/civic-votes';
import { countOf, formatCount } from '@/lib/living-consensus/civic-format';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { VariantProps } from './ListShared';
import { AnswerGroup, SourceLine, TimeLeft, TopicTitle } from './parts';
import styles from './CivicVotes.module.css';

const isCategory = (value: string): value is CivicCategory =>
  (CIVIC_CATEGORIES as readonly string[]).includes(value);

/** Concerns as the URL carries them (`?cat=a,b`): known categories only. */
const parseConcerns = (raw: string | null): CivicCategory[] =>
  (raw ?? '').split(',').filter(isCategory);

function remember(key: string, value: string) {
  const url = new URL(window.location.href);
  if (value === '') url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  window.history.replaceState(window.history.state, '', url);
}

function DocketRow(props: VariantProps & { ballot: CivicBallot }) {
  const { ballot, locale, t, now, topicHref, onAnswer, pendingId } = props;
  const titleId = useId();
  return (
    <li className={styles.docketRow}>
      <div className={styles.docketText}>
        <p className={styles.docketMeta}>
          {ballot.vote.category ? CIVIC_CATEGORY_LABELS[ballot.vote.category][locale] : null}
          <TimeLeft ballot={ballot} locale={locale} t={t} now={now} />
        </p>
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
 * V4 - מה שחשוב לי. The resident picks what they care about; the section
 * becomes their short docket for this town. A search scouts every open topic.
 * Both choices live in the URL.
 */
export function MyConcerns(
  props: VariantProps & { initialConcerns: string | null; initialQuery: string | null }
) {
  const { ballots, now, t, locale, initialConcerns, initialQuery } = props;
  const [selected, setSelected] = useState<CivicCategory[]>(() => parseConcerns(initialConcerns));
  const [query, setQuery] = useState(initialQuery ?? '');
  const searchId = useId();
  const concerns = useMemo(() => concernsOf(ballots, now), [ballots, now]);
  const found = useMemo(() => searchBallots(ballots, query, now), [ballots, query, now]);
  const docket = useMemo(() => composeDocket(ballots, selected, now), [ballots, selected, now]);
  const searching = query.trim() !== '';
  const shown = searching ? found : docket;

  const toggle = (category: CivicCategory) => {
    const next = selected.includes(category)
      ? selected.filter((entry) => entry !== category)
      : [...selected, category];
    setSelected(next);
    remember('cat', next.join(','));
  };

  return (
    <div className={styles.concerns}>
      <div className={styles.concernsHead}>
        <h3 className={styles.concernsTitle}>{t.concernsTitle}</h3>
        <p className={styles.deck}>{t.concernsHint}</p>
        <div className={styles.chips} role="group" aria-label={t.concernsTitle}>
          <button
            type="button"
            className={styles.chip}
            aria-pressed={selected.length === 0}
            onClick={() => {
              setSelected([]);
              remember('cat', '');
            }}
          >
            {t.clearConcerns}
          </button>
          {concerns.map((concern) => (
            <button
              key={concern.category}
              type="button"
              className={styles.chip}
              aria-pressed={selected.includes(concern.category)}
              onClick={() => toggle(concern.category)}
            >
              {CIVIC_CATEGORY_LABELS[concern.category][locale]}{' '}
              <span className={styles.nums}>{formatCount(concern.open, locale)}</span>
            </button>
          ))}
        </div>
        <div className={styles.search} role="search">
          <label className={styles.searchLabel} htmlFor={searchId}>
            {t.searchLabel}
          </label>
          <input
            id={searchId}
            className={styles.searchInput}
            type="search"
            name="q"
            autoComplete="off"
            spellCheck={false}
            placeholder={t.searchPlaceholder}
            defaultValue={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              remember('q', event.currentTarget.value.trim());
            }}
          />
          {searching ? (
            <p className={styles.searchCount} role="status" aria-live="polite">
              {found.length === 0 ? t.searchNone : t.searchCount(countOf(found.length, locale))}
            </p>
          ) : null}
        </div>
      </div>
      {shown.length === 0 && !searching ? (
        <p className={styles.notice}>{t.empty}</p>
      ) : (
        <ol className={styles.docket}>
          {shown.map((ballot) => (
            <DocketRow key={ballot.vote.id} {...props} ballot={ballot} />
          ))}
        </ol>
      )}
    </div>
  );
}
