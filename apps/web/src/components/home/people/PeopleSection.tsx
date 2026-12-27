import 'server-only';
import type { ComponentProps } from 'react';
import { PEOPLE_COPY } from '@sync/civic/press/People.copy';
import { GOV_COPY } from '@/components/press/government/copy';
import { isMunicipality, municipalityHref } from '@/components/uikit/municipality-link';
import { navHref, type Locale } from '@/lib/i18n';
import { currentKnessetNum, knessetRoster } from '@/server/read/government';
import { municipalityCivicStatsRead } from '@/server/read/municipality-stats';
import { logWithheld } from '@/server/read/withheld';
import { authoritiesTabOf, membersTabOf } from './people-model';
import { PeopleBoard } from './PeopleBoard';
import { Seam } from './Seam';
import styles from './PeopleSection.module.css';

const TITLE_ID = 'people-title';

type Board = Pick<ComponentProps<typeof PeopleBoard>, 'members' | 'authorities'>;

/**
 * The board's reads, each standing alone: a failed roster drops the members, a failed
 * authorities read drops the authorities, a failed term read drops only the term's number.
 * A failed read is withheld (`logWithheld`), never "טרם"; with both tabs withheld there is no
 * board (null).
 */
async function boardOf(locale: Locale): Promise<Board | null> {
  const copy = PEOPLE_COPY[locale];
  const [roster, term, authorities] = await Promise.all([
    knessetRoster(),
    currentKnessetNum(),
    municipalityCivicStatsRead(),
  ]);

  const termNum = term.isOk() ? term.value : logWithheld('people', 'currentKnessetNum', term.error);
  const members = roster.match(
    (rows) =>
      membersTabOf(rows, termNum, {
        locale,
        copy,
        gov: GOV_COPY[locale],
        hrefOf: (slug) => navHref(locale, `government/${encodeURIComponent(slug)}`),
      }),
    (error) => logWithheld('people', 'knessetRoster', error)
  );
  const places = authorities.match(
    (rows) =>
      authoritiesTabOf(rows, {
        locale,
        copy,
        hrefOf: (name) => (isMunicipality(name) ? municipalityHref(name, locale) : null),
      }),
    (error) => logWithheld('people', 'municipalityCivicStatsRead', error)
  );

  return members || places ? { members, authorities: places } : null;
}

/**
 * The people behind every score (docs/HOME_CANVAS_BUILD.md §4.5): the seam, then "מי מייצג
 * אתכם?" - the Knesset's seats by faction, the factions, the members with their scores, and the
 * authorities. The section prints with its board: with both of the board's reads withheld it does
 * not print at all, the seam with it, and the page closes over it (the running order's boundary
 * holds the page while the reads are out).
 */
export async function PeopleSection({ locale }: { readonly locale: Locale }) {
  const copy = PEOPLE_COPY[locale];
  const board = await boardOf(locale);
  if (board === null) return null;
  return (
    <section
      data-piece="people"
      lang={locale}
      aria-labelledby={TITLE_ID}
      className={styles.section}
    >
      <Seam line={copy.seam} />
      <div className={styles.sheet}>
        <header className={styles.head}>
          <h2 id={TITLE_ID} className={styles.title}>
            {copy.title}
          </h2>
          <p className={styles.lede}>{copy.lede}</p>
        </header>
        <PeopleBoard locale={locale} members={board.members} authorities={board.authorities} />
      </div>
    </section>
  );
}
