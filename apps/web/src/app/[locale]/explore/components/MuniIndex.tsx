'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PressAutocomplete, MuiPressProvider } from '@/components/press/PressAutocomplete';
import { municipalityHref } from '@/components/uikit/municipality-link';
import type { Locale } from '@/lib/i18n';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Figure } from '@/components/press/bento/parts';
import { BigFigure, Tag, Title } from '@/components/press/bento/type';
import kit from '@/components/press/bento/Bento.module.css';
import type { MuniRow } from '../data';
import styles from './MuniIndex.module.css';
import sheet from './ExploreSheets.module.css';

/** The council counter's plate: the local desks' own picture. */
const LOCAL_PLATE = '/press/routes/route-local.webp';

interface MuniIndexCopy {
  muniProfileTitlePrefix: string;
  issuesLabel: string;
  ballotsLabel: string;
  kicker: string;
  headline: string;
  headlineRed: string;
  searchLabel: string;
  searchPlaceholder: string;
  searchNoOptions: string;
  noMatch: string;
  activeHeading: string;
  dormantHeading: string;
  registryLabel: string;
  withheld: string;
}

const COPY: Record<Locale, MuniIndexCopy> = {
  he: {
    muniProfileTitlePrefix: 'פרופיל רשות - ',
    issuesLabel: 'נושאים',
    ballotsLabel: 'קולות',
    kicker: 'המהדורות המקומיות · THE LOCAL DESKS',
    headline: 'דסקי',
    headlineRed: 'הרשויות.',
    searchLabel: 'חיפוש רשות',
    searchPlaceholder: 'הקלידו שם רשות…',
    searchNoOptions: 'הרשות עוד לא על הלוח',
    noMatch: 'אין רשות בשם הזה על הלוח - עדיין. הרשימה מתרחבת עם כל מהדורה.',
    activeHeading: 'על הלוח עכשיו',
    dormantHeading: 'שאר הרשויות במרשם',
    registryLabel: 'רשויות במרשם',
    withheld: 'בהכנה',
  },
  en: {
    muniProfileTitlePrefix: 'Municipality profile - ',
    issuesLabel: 'issues',
    ballotsLabel: 'votes',
    kicker: 'The local editions · THE LOCAL DESKS',
    headline: 'The municipal',
    headlineRed: 'desks.',
    searchLabel: 'Search municipalities',
    searchPlaceholder: 'Type a municipality name…',
    searchNoOptions: 'That municipality is not on the board yet',
    noMatch: 'No municipality by that name on the board - yet. The list grows with every edition.',
    activeHeading: 'On the board now',
    dormantHeading: 'The rest of the gazetteer',
    registryLabel: 'Municipalities in the gazetteer',
    withheld: 'pending',
  },
};

interface MuniIndexRowProps {
  row: MuniRow;
  /** When false the counts print `-` (empty edition, spec §3.2). */
  hasData: boolean;
  locale?: Locale;
}

/** One directory listing: name → profile, open votes + ballots in mono. */
function MuniIndexRow({ row, hasData, locale = 'he' }: MuniIndexRowProps) {
  const t = COPY[locale];
  return (
    <li className={styles.row}>
      <Link
        href={municipalityHref(row.name)}
        className={styles.rowLink}
        title={`${t.muniProfileTitlePrefix}${row.name}`}
      >
        <span className={styles.rowName}>{row.name}</span>
        <span className={styles.rowCounts}>
          <span className={styles.count}>
            <span className={styles.countNum}>
              {hasData ? row.openVotes.toLocaleString('he-IL') : '-'}
            </span>
            <span className={styles.countLabel}>{t.issuesLabel}</span>
          </span>
          <span className={styles.count}>
            <span className={styles.countNum}>
              {hasData ? row.ballots.toLocaleString('he-IL') : '-'}
            </span>
            <span className={styles.countLabel}>{t.ballotsLabel}</span>
          </span>
        </span>
      </Link>
    </li>
  );
}

interface MuniIndexProps {
  rows: MuniRow[];
  hasData: boolean;
  locale?: Locale;
}

/**
 * S4 - דסקי הרשויות. The full municipality directory as an editorial index:
 * hairline listing rows, two newsprint columns on wide, no cards. The search
 * field filters in place; selecting a match (or Enter on an exact one) jumps
 * to the municipality profile.
 */
export function MuniIndex({ rows, hasData, locale = 'he' }: MuniIndexProps) {
  const t = COPY[locale];
  const router = useRouter();
  const [query, setQuery] = useState('');

  const options = useMemo(() => rows.map((r) => ({ value: r.name, label: r.name })), [rows]);

  const filtered = useMemo(() => {
    const needle = query.trim();
    if (!needle) return rows;
    return rows.filter((r) => r.name.includes(needle));
  }, [rows, query]);

  /* Only desks with live counts earn a full listing row - most of the ~250
     localities carry no topics yet, and printing each as a counted row makes
     the index seven screens of zeros. The dormant rest are still on the map,
     as a names-only gazetteer. An empty edition (no data at all) has no
     active desks by definition. */
  const active = useMemo(
    () => (hasData ? filtered.filter((r) => r.openVotes > 0 || r.ballots > 0) : []),
    [filtered, hasData]
  );
  const activeCount = useMemo(
    () => rows.filter((r) => r.openVotes > 0 || r.ballots > 0).length,
    [rows]
  );
  const dormant = useMemo(
    () => (hasData ? filtered.filter((r) => r.openVotes === 0 && r.ballots === 0) : filtered),
    [filtered, hasData]
  );

  const place =
    BENTO_COPY[locale].plates.find((plate) => plate.src === LOCAL_PLATE) ?? BENTO_COPY[locale].rail;

  return (
    <Sheet composition="column" label={`${t.headline} ${t.headlineRed}`} id="muni-index">
      <Tile area="head" kind="bare" mark={1} className={sheet.head}>
        <Tag dot>{t.kicker}</Tag>
        <Title id="muni-index-headline">
          {t.headline} <span className={sheet.accent}>{t.headlineRed}</span>
        </Title>
        <div className={styles.searchWrap}>
          <MuiPressProvider>
            <PressAutocomplete
              label={t.searchLabel}
              options={options}
              value=""
              onChange={(name) => {
                if (name) router.push(municipalityHref(name));
              }}
              onInputChange={setQuery}
              placeholder={t.searchPlaceholder}
              noOptionsText={t.searchNoOptions}
              locale={locale}
              className={styles.search}
            />
          </MuiPressProvider>
        </div>
      </Tile>

      <Tile area="strip" kind="paper" mark={2}>
        {filtered.length === 0 ? (
          <p className={styles.noMatch}>{t.noMatch}</p>
        ) : (
          <>
            {active.length > 0 ? (
              <>
                <h3 className={styles.groupLabel}>{t.activeHeading}</h3>
                <ul className={styles.list}>
                  {active.map((row) => (
                    <MuniIndexRow key={row.name} row={row} hasData={hasData} locale={locale} />
                  ))}
                </ul>
              </>
            ) : null}
            {dormant.length > 0 ? (
              <>
                <h3 className={styles.groupLabel}>{t.dormantHeading}</h3>
                <ul className={styles.gazetteer}>
                  {dormant.map((row) => (
                    <li key={row.name} className={styles.gazItem}>
                      <Link
                        href={municipalityHref(row.name)}
                        className={styles.gazLink}
                        title={`${t.muniProfileTitlePrefix}${row.name}`}
                      >
                        {row.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </>
        )}
      </Tile>

      <Tile area="foot" kind="ink" mark={3} className={sheet.counts}>
        <p className={sheet.count}>
          <BigFigure as="span" className={sheet.countFigure}>
            <Figure value={hasData ? activeCount : null} locale={locale} withheld={t.withheld} />
          </BigFigure>
          <span>{t.activeHeading}</span>
        </p>
        <p className={sheet.count}>
          <BigFigure as="span" className={sheet.countFigure}>
            <Figure value={rows.length} locale={locale} withheld={t.withheld} />
          </BigFigure>
          <span>{t.registryLabel}</span>
        </p>
      </Tile>

      <Tile area="tall" kind="media" mark={4} className={sheet.tall}>
        <div className={sheet.pinned}>
          <RisoField src={fieldSrcOf(place.src, place.alt)} alt={place.alt} className={kit.field} />
        </div>
      </Tile>
    </Sheet>
  );
}
