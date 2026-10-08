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
import type { MuniRow } from '../data';
import styles from './MuniIndex.module.css';
import sheet from './ExploreSheets.module.css';

/** The council counter's plate: the local desks' own picture. */
const LOCAL_PLATE = '/press/routes/route-local.webp';

interface MuniIndexCopy {
  muniProfileTitlePrefix: string;
  openLabel: string;
  heardLabel: string;
  closedLabel: string;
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
    openLabel: 'פתוחות',
    heardLabel: 'נשמעו',
    closedLabel: 'נסגרו',
    kicker: 'המהדורות המקומיות · THE LOCAL DESKS',
    headline: 'דסקי',
    headlineRed: 'הרשויות.',
    searchLabel: 'חיפוש רשות',
    searchPlaceholder: 'הקלידו שם רשות…',
    searchNoOptions: 'הרשות עוד לא על הלוח',
    noMatch: 'אין רשות בשם הזה על הלוח - עדיין. הרשימה מתרחבת עם כל מהדורה.',
    activeHeading: 'ברשומה',
    dormantHeading: 'שאר הרשויות במרשם',
    registryLabel: 'רשויות במרשם',
    withheld: 'בהכנה',
  },
  en: {
    muniProfileTitlePrefix: 'Municipality profile - ',
    openLabel: 'open',
    heardLabel: 'heard',
    closedLabel: 'closed',
    kicker: 'The local editions · THE LOCAL DESKS',
    headline: 'The municipal',
    headlineRed: 'desks.',
    searchLabel: 'Search municipalities',
    searchPlaceholder: 'Type a municipality name…',
    searchNoOptions: 'That municipality is not on the board yet',
    noMatch: 'No municipality by that name on the board - yet. The list grows with every edition.',
    activeHeading: 'On the record',
    dormantHeading: 'The rest of the gazetteer',
    registryLabel: 'Municipalities in the gazetteer',
    withheld: 'pending',
  },
};

/** A count on a row: the read's figure, or `-` when the read failed. */
function Count({ value, label }: { value: number | null; label: string }) {
  return (
    <span className={styles.count}>
      <span className={styles.countNum}>{value === null ? '-' : value.toLocaleString('he-IL')}</span>
      <span className={styles.countLabel}>{label}</span>
    </span>
  );
}

/** Whether an authority holds anything on the record: an open vote, a topic heard, a vote closed. */
const onRecord = (row: MuniRow): boolean =>
  (row.open ?? 0) > 0 || (row.heard ?? 0) > 0 || (row.closed ?? 0) > 0;

/** One directory listing: name → profile, its open, heard and closed counts in mono. */
function MuniIndexRow({ row, locale = 'he' }: { row: MuniRow; locale?: Locale }) {
  const t = COPY[locale];
  return (
    <li className={styles.row}>
      <Link
        href={municipalityHref(row.name, locale)}
        className={styles.rowLink}
        title={`${t.muniProfileTitlePrefix}${row.name}`}
      >
        <span className={styles.rowName}>{row.name}</span>
        <span className={styles.rowCounts}>
          {/* Printed when it holds a vote, and withheld when the open votes could not be read. */}
          {row.open === null || row.open > 0 ? <Count value={row.open} label={t.openLabel} /> : null}
          <Count value={row.heard} label={t.heardLabel} />
          <Count value={row.closed} label={t.closedLabel} />
        </span>
      </Link>
    </li>
  );
}

interface MuniIndexProps {
  rows: MuniRow[];
  locale?: Locale;
}

/**
 * S4 - דסקי הרשויות. The full municipality directory as an editorial index:
 * hairline listing rows, two newsprint columns on wide, no cards. The search
 * field filters in place; selecting a match (or Enter on an exact one) jumps
 * to the municipality profile.
 */
export function MuniIndex({ rows, locale = 'he' }: MuniIndexProps) {
  const t = COPY[locale];
  const router = useRouter();
  const [query, setQuery] = useState('');

  const options = useMemo(() => rows.map((r) => ({ value: r.name, label: r.name })), [rows]);

  const filtered = useMemo(() => {
    const needle = query.trim();
    if (!needle) return rows;
    return rows.filter((r) => r.name.includes(needle));
  }, [rows, query]);

  /* Only authorities with something on the record earn a counted row: an
     open vote, a topic heard, a vote closed. The rest are still listed, as
     a names-only gazetteer. When neither record count could be read, the
     index cannot tell them apart and counts none of them. */
  const counted = rows.some((r) => r.heard !== null || r.closed !== null);
  const active = useMemo(() => filtered.filter(onRecord), [filtered]);
  const activeCount = useMemo(() => (counted ? rows.filter(onRecord).length : null), [rows, counted]);
  const dormant = useMemo(() => filtered.filter((r) => !onRecord(r)), [filtered]);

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
                if (name) router.push(municipalityHref(name, locale));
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
                    <MuniIndexRow key={row.name} row={row} locale={locale} />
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
                        href={municipalityHref(row.name, locale)}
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
            <Figure value={activeCount} locale={locale} withheld={t.withheld} />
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
          <RisoField src={fieldSrcOf(place.src, place.alt)} alt={place.alt} />
        </div>
      </Tile>
    </Sheet>
  );
}
