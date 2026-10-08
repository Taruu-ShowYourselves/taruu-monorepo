import Link from 'next/link';
import type { Locale } from '@/lib/i18n';
import { SourceLine } from '@/components/press/sections/DeskTopicRow';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CIVIC_KNESSET_COPY } from '@sync/civic/press/CivicKnesset.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Cta, Lede, Tag, Title } from '@/components/press/bento/type';
import { Arrow } from '@/components/press/bento/parts';
import { RecordCard, type RecordCardEntry } from '@/components/press/bento/RecordCard';
import type { NowTopic } from '../data';
import { ShareBar } from './ShareBar';
import styles from './KnessetStrip.module.css';
import sheet from './ExploreSheets.module.css';

/** The house's plate, with the kit's words for it. */
const KNESSET_PLATE = '/press/routes/route-knesset.webp';
import { localePrefix } from '@/lib/i18n';

interface KnessetStripCopy {
  kicker: string;
  headline: string;
  headlineRed: string;
  emptyLink: string;
  noBallots: string;
  civicVotesWord: string;
  footerLink: string;
}

const COPY: Record<Locale, KnessetStripCopy> = {
  he: {
    kicker: 'המהדורה הארצית · THE NATIONAL DESK',
    headline: 'על סדר היום',
    headlineRed: 'בכנסת.',
    emptyLink: 'לדסק הארצי',
    noBallots: 'הקלפי האזרחית פתוחה. הקול הראשון שלכם.',
    civicVotesWord: 'קולות אזרחיים',
    footerLink: 'לדסק הארצי המלא',
  },
  en: {
    kicker: 'The National Edition · THE NATIONAL DESK',
    headline: 'On the agenda',
    headlineRed: 'in the Knesset.',
    emptyLink: 'The national desk',
    noBallots: 'The civic ballot box is open. The first vote is yours.',
    civicVotesWord: 'civic votes',
    footerLink: 'The full national desk',
  },
};

interface KnessetStripProps {
  locale: Locale;
  /** Top Knesset agenda topics (max 3); null when the open votes could not be read. */
  topics: NowTopic[] | null;
  /**
   * The national record's latest closures, printed down the rail when no
   * topic is open; null when the record could not be read.
   */
  closures: readonly RecordCardEntry[] | null;
}

const RAIL = ['a', 'b', 'c'] as const;

/**
 * S5 - על סדר היום בכנסת, as a `notch` band (docs/SITE_BENTO.md §5): the
 * house's plate with the desk's name and the way to /knesset cut into it,
 * and the top three agenda items down the rail. Kept thin - /knesset owns
 * the depth. With no topic open the rail leads with the national record's
 * latest closures, each stamped with its state (docs/SITE_BENTO_LIVE.md
 * §2). A rail slot left over carries the national desk's own standfirst,
 * then the way to the roster.
 */
export function KnessetStrip({ locale, topics, closures }: KnessetStripProps) {
  const t = COPY[locale];
  const desk = CIVIC_KNESSET_COPY[locale];
  const house =
    BENTO_COPY[locale].plates.find((plate) => plate.src === KNESSET_PLATE) ??
    BENTO_COPY[locale].rail;
  const shown = (topics ?? []).slice(0, RAIL.length);
  const unreadable = [
    ['unreadable', 'paper', <Lede key="l">{BENTO_COPY[locale].unreadable}</Lede>],
  ] as const;
  // Nothing open: the national record's latest closures take the rail's first
  // slots. Open votes that could not be read say so first, never that none is open.
  const record =
    topics === null
      ? unreadable
      : topics.length > 0
      ? []
      : closures === null
        ? unreadable
        : closures
            .slice(0, RAIL.length)
            .map((entry) => [entry.id, 'bare', <RecordCard key="r" entry={entry} locale={locale} />] as const);
  const candidates = [
    ...record,
    ['standfirst', 'paper', <Lede key="l">{desk.standfirst}</Lede>] as const,
    [
      'roster',
      'ink',
      <Cta key="c" href={`${localePrefix(locale)}/government`} tone="secondary" onward>
        {desk.rosterCta}
      </Cta>,
    ] as const,
  ];
  const fillers = candidates.slice(0, RAIL.length - shown.length).map(([key, kind, body], i) => (
    <Tile
      key={key}
      area={RAIL[shown.length + i] ?? 'c'}
      kind={kind}
      mark={shown.length + i + 3}
      className={sheet.filler}
    >
      {body}
    </Tile>
  ));

  return (
    <Sheet composition="notch" label={`${t.headline} ${t.headlineRed}`} id="knesset-strip">
      <Tile area="slab" kind="media" mark={1}>
        <RisoField src={fieldSrcOf(house.src, house.alt)} alt={house.alt} />
        <Notch corner="bottom-start" mark={2}>
          <Tag dot>{t.kicker}</Tag>
          <Title id="knesset-strip-headline">
            {t.headline} <span className={sheet.accent}>{t.headlineRed}</span>
          </Title>
          <Link href={`${localePrefix(locale)}/knesset`} className={sheet.pulseLink}>
            {topics?.length === 0 ? t.emptyLink : t.footerLink}
            <Arrow />
          </Link>
        </Notch>
      </Tile>

      {shown.map((entry, i) => {
        const lead = entry.topic.options[0];
        const ballots = entry.topic.options.reduce((sum, o) => sum + o.votes, 0);
        return (
          <Tile
            key={entry.topic.id}
            area={RAIL[i] ?? 'c'}
            kind="paper"
            mark={i + 3}
            className={sheet.agendaItem}
          >
            <span className={styles.itemNo} aria-hidden>
              {String(i + 1).padStart(2, '0')}
            </span>
            <div className={styles.itemBody}>
              <h3 className={styles.itemTitle}>
                <Link
                  href={`${localePrefix(locale)}/votes/${entry.topic.id}`}
                  className={styles.itemLink}
                >
                  {entry.topic.title}
                </Link>
              </h3>
              {ballots > 0 && lead ? (
                <div className={styles.itemTally}>
                  <span className={styles.itemLead}>{lead.text}</span>
                  <ShareBar pct={lead.pct} className={styles.itemBar} />
                  <span className={styles.itemPct}>{lead.pct}%</span>
                </div>
              ) : (
                <p className={styles.itemNoBallots}>{t.noBallots}</p>
              )}
              <p className={styles.itemMeta}>
                {ballots.toLocaleString('he-IL')} {t.civicVotesWord}
              </p>
              {entry.topic.source ? (
                <SourceLine source={entry.topic.source} locale={locale} />
              ) : null}
            </div>
          </Tile>
        );
      })}
      {fillers}
    </Sheet>
  );
}
