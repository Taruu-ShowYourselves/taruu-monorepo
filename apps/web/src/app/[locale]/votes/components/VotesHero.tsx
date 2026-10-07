'use client';

import { useMemo } from 'react';
import { MUNICIPALITIES } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CIVIC_VOTES_INDEX_COPY } from '@sync/civic/press/CivicVotesIndex.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { Mark } from '@/components/press/bento/parts';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Cta, Kicker, Lede, Tag, Title } from '@/components/press/bento/type';
import kit from '@/components/press/bento/Bento.module.css';
import {
  PressAutocomplete,
  MuiPressProvider,
} from '@/components/press/PressAutocomplete';
import { municipalityHref } from '@/components/uikit/municipality-link';
import type { VoteFilter } from './types';
import type { Locale } from '@/lib/i18n';
import styles from './VotesHero.module.css';

interface VotesHeroProps {
  activeFilter: VoteFilter;
  onFilterChange: (filter: VoteFilter) => void;
  /** Current desk - a municipality name, or null for the nationwide edition. */
  scope: string | null;
  /** Reader's own municipality when known (already validated). */
  homeMunicipality: string | null;
  onScopeChange: (scope: string | null) => void;
  locale?: Locale;
}

/**
 * The votes index's opening (docs/SITE_BENTO.md §5): a `triptych` whose lead
 * names the page, whose hero is the square's plate with the edition cut into
 * its head, and whose side holds the reader's two questions of the list:
 * which edition, and which votes in it.
 */
export function VotesHero({
  activeFilter,
  onFilterChange,
  scope,
  homeMunicipality,
  onScopeChange,
  locale = 'he',
}: VotesHeroProps) {
  const t = CIVIC_VOTES_INDEX_COPY[locale].hero;
  const plate = BENTO_COPY[locale].slab;
  const edition = scope ?? t.nationwide;

  const filters: { value: VoteFilter; label: string }[] = useMemo(
    () => [
      { value: 'all', label: t.filterAll },
      { value: 'active', label: t.filterActive },
      { value: 'ended', label: t.filterEnded },
      { value: 'pending', label: t.filterPending },
    ],
    [t]
  );

  const scoutOptions = useMemo(
    () => MUNICIPALITIES.map((name) => ({ value: name, label: name })),
    []
  );

  return (
    <Sheet composition="triptych" height="opening" label={`${t.headingLead} ${t.headingEm}`}>
      <Tile area="lead" kind="bare" className={styles.lead}>
        <div className={styles.block}>
          <Mark n={1} />
          <Kicker>
            {t.kicker} · {edition}
          </Kicker>
          <Title as="h1" className={styles.heading}>
            {t.headingLead} <span className={styles.red}>{t.headingEm}</span>
          </Title>
        </div>
        <div className={styles.block}>
          <Mark n={2} />
          <Lede className={styles.deck}>{t.deck}</Lede>
        </div>
        <div className={`${styles.block} ${styles.bylineBlock}`}>
          <Mark n={3} />
          <ul className={styles.byline}>
            {[t.bylineDesk, t.bylineSigned, t.bylineLive].map((line) => (
              <li key={line}>
                <Tag>{line}</Tag>
              </li>
            ))}
          </ul>
        </div>
      </Tile>

      <Tile area="hero" kind="media" mark={4}>
        <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} className={kit.field} />
        <Notch corner="top-center" mark={5}>
          <Tag dot>{edition}</Tag>
        </Notch>
      </Tile>

      <Tile area="side" kind="paper" mark={6} className={styles.side}>
        <div className={styles.group}>
          <span className={styles.label}>{t.editionLabel}</span>
          <div className={styles.chips} role="group" aria-label={t.editionAria}>
            <button
              type="button"
              className={styles.chip}
              aria-pressed={scope === null}
              onClick={() => onScopeChange(null)}
            >
              {t.nationwide}
            </button>

            {homeMunicipality ? (
              <button
                type="button"
                className={styles.chip}
                aria-pressed={scope === homeMunicipality}
                onClick={() => onScopeChange(homeMunicipality)}
              >
                <span aria-hidden className={styles.chipDot} />
                {t.myMunicipality} · {homeMunicipality}
              </button>
            ) : null}
          </div>
        </div>

        <div className={styles.scout}>
          <MuiPressProvider>
            <PressAutocomplete
              label={t.scoutLabel}
              options={scoutOptions}
              value={scope ?? ''}
              onChange={(name) => onScopeChange(name || null)}
              placeholder={t.scoutPlaceholder}
              noOptionsText={t.scoutNoOptions}
            />
          </MuiPressProvider>
        </div>

        {scope ? (
          <div className={styles.desk}>
            <Cta href={municipalityHref(scope, locale)} tone="secondary" onward>
              {t.deskLink}
            </Cta>
          </div>
        ) : null}

        <div className={`${styles.group} ${styles.filter}`}>
          <span className={styles.label}>{t.filterLabel}</span>
          <div className={styles.chips} role="group" aria-label={t.filterAria}>
            {filters.map((segment) => (
              <button
                key={segment.value}
                type="button"
                className={styles.chip}
                aria-pressed={segment.value === activeFilter}
                onClick={() => onFilterChange(segment.value)}
              >
                {segment.label}
              </button>
            ))}
          </div>
        </div>
      </Tile>
    </Sheet>
  );
}
