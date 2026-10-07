'use client';

import { useMemo, useState } from 'react';
import { FAQ_LIST_COPY } from '@sync/civic/press/Faq.copy';
import { Tile } from '@/components/press/bento/Tile';
import { QuestionList } from '@/components/press/explain/QuestionList';
import type { Locale } from '@/lib/i18n';
import {
  faqCategories,
  faqCategoriesEn,
  faqCategoryOrder,
  faqData,
  faqDataEn,
  type FAQCategory,
} from '../data/faqData';
import styles from '@/components/press/explain/Explain.module.css';

type FilterValue = 'all' | FAQCategory;

/**
 * The FAQ's working half (docs/SITE_BENTO.md §5): the search and the topic
 * filter in the column's strip, the questions they leave in its foot. Both
 * tiles read one state, so they are one client island inside the page's
 * sheet. The questions are the product's own (faqData), never added to.
 */
export function FaqDesk({ locale }: { readonly locale: Locale }) {
  const t = FAQ_LIST_COPY[locale];
  const items = locale === 'en' ? faqDataEn : faqData;
  const categories = locale === 'en' ? faqCategoriesEn : faqCategories;
  const [filter, setFilter] = useState<FilterValue>('all');
  const [query, setQuery] = useState('');

  const filters: readonly { value: FilterValue; label: string }[] = [
    { value: 'all', label: t.allLabel },
    ...faqCategoryOrder.map((category) => ({ value: category, label: categories[category] })),
  ];

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        (filter === 'all' || item.category === filter) &&
        (q === '' || item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q))
    );
  }, [items, filter, query]);

  return (
    <>
      <Tile area="strip" kind="paper" mark={2}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>{t.searchLabel}</span>
          <input
            type="search"
            inputMode="search"
            className={styles.input}
            placeholder={t.searchPlaceholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className={styles.field}>
          <span className={styles.fieldLabel}>{t.filterLabel}</span>
          <ul className={styles.chips} aria-label={t.filterAriaLabel}>
            {filters.map((option) => (
              <li key={option.value}>
                <button
                  type="button"
                  className={styles.chip}
                  aria-pressed={filter === option.value}
                  onClick={() => setFilter(option.value)}
                >
                  {option.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Tile>
      <Tile area="foot" kind="paper" mark={3} labelledBy="faq-list-title">
        <h2 id="faq-list-title" className={styles.fieldLabel}>
          {t.srTitle}
        </h2>
        {shown.length > 0 ? (
          <QuestionList key={`${filter}:${query}`} items={shown} />
        ) : (
          <p className={styles.empty} role="status">
            {t.emptyText}
          </p>
        )}
      </Tile>
    </>
  );
}
