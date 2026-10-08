import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import { RecordCard, type RecordCardEntry } from '@/components/press/bento/RecordCard';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Cta, Kicker, Lede, Tag, Title } from '@/components/press/bento/type';
import kit from '@/components/press/bento/Bento.module.css';
import { LedgerDispatch } from '@/components/press/home/LiveLedger';
import { AnimateIn } from '@/components/uikit/animate-in';
import { isMunicipality, municipalityHref } from '@/components/uikit/municipality-link';
import type { Locale } from '@/lib/i18n';
import { SourceLine } from '@/components/press/sections/DeskTopicRow';
import type { NowTopic } from '../data';
import { ShareBar } from './ShareBar';
import styles from './NowDecidingDesk.module.css';
import sheet from './ExploreSheets.module.css';
import { localePrefix } from '@/lib/i18n';

interface NowDecidingDeskCopy {
  closesToday: string;
  daysLeftPrefix: string;
  daysLeftSuffix: string;
  muniProfileTitlePrefix: string;
  noBallots: string;
  votesWord: string;
  participantsWord: string;
  kicker: string;
  headline: string;
  headlineRed: string;
  noticeStamp: string;
  footerLink: string;
  /** The side column when four or fewer ballots are live. */
  sideEmpty: string;
}

const COPY: Record<Locale, NowDecidingDeskCopy> = {
  he: {
    closesToday: 'מסתיים היום',
    daysLeftPrefix: 'נותרו ',
    daysLeftSuffix: ' ימים',
    muniProfileTitlePrefix: 'פרופיל רשות - ',
    noBallots: 'עדיין אין קולות. הקול הראשון פתוח.',
    votesWord: 'קולות',
    participantsWord: 'משתתפים',
    kicker: 'עכשיו בקלפי · NOW DECIDING',
    headline: 'מכריעים',
    headlineRed: 'עכשיו.',
    noticeStamp: 'הקלפי ריקה כרגע',
    footerLink: 'לכל ההצבעות',
    sideEmpty: 'אין עוד הצבעות פתוחות מעבר לאלה.',
  },
  en: {
    closesToday: 'Closes today',
    daysLeftPrefix: '',
    daysLeftSuffix: ' days left',
    muniProfileTitlePrefix: 'Municipality profile - ',
    noBallots: 'No ballots yet. The first vote is open.',
    votesWord: 'votes',
    participantsWord: 'participants',
    kicker: 'At the ballot box · NOW DECIDING',
    headline: 'Deciding',
    headlineRed: 'now.',
    noticeStamp: 'The ballot box is empty right now',
    footerLink: 'All votes',
    sideEmpty: 'No other ballots are open right now.',
  },
};

function daysRemaining(endDate: string): number {
  const ms = new Date(endDate).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

function closingLabel(endDate: string, locale: Locale = 'he'): string {
  const t = COPY[locale];
  const days = daysRemaining(endDate);
  return days === 0 ? t.closesToday : `${t.daysLeftPrefix}${days}${t.daysLeftSuffix}`;
}

function MuniKicker({ name, locale = 'he' }: { name: string; locale?: Locale }) {
  const t = COPY[locale];
  if (isMunicipality(name)) {
    return (
      <Link
        href={municipalityHref(name, locale)}
        className={styles.muni}
        title={`${t.muniProfileTitlePrefix}${name}`}
      >
        {name}
      </Link>
    );
  }
  return <span className={styles.muni}>{name}</span>;
}

/** Lead row - headline + top-2 tally bars + mono meta (S3 anatomy). */
function LeadRow({ entry, locale }: { entry: NowTopic; locale: Locale }) {
  const { topic, municipality } = entry;
  const t = COPY[locale];
  const ballots = topic.options.reduce((sum, o) => sum + o.votes, 0);
  const top2 = topic.options.slice(0, 2);

  return (
    <li className={styles.row} data-animate>
      <p className={styles.rowKicker}>
        <MuniKicker name={municipality} locale={locale} />
        <span className={styles.closing}>{closingLabel(topic.endDate, locale)}</span>
      </p>

      <h3 className={styles.rowTitle}>
        <Link href={`${localePrefix(locale)}/votes/${topic.id}`} className={styles.rowLink}>
          {topic.title}
        </Link>
      </h3>

      {ballots > 0 ? (
        <ul className={styles.tallies}>
          {top2.map((option) => (
            <li key={option.id} className={styles.tally}>
              <span className={styles.tallyLabel}>{option.text}</span>
              <ShareBar pct={option.pct} className={styles.tallyBar} />
              <span className={styles.tallyPct}>{option.pct}%</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.noBallots}>{t.noBallots}</p>
      )}

      <p className={styles.rowMeta}>
        {ballots.toLocaleString('he-IL')} {t.votesWord} ·{' '}
        {topic.participantCount.toLocaleString('he-IL')} {t.participantsWord}
      </p>

      {topic.source ? <SourceLine source={topic.source} locale={locale} /> : null}
    </li>
  );
}

/** Compact row - headline + mono meta only (inline-end column on wide). */
function CompactRow({ entry, index, locale }: { entry: NowTopic; index: number; locale: Locale }) {
  const { topic, municipality } = entry;
  const t = COPY[locale];
  const ballots = topic.options.reduce((sum, o) => sum + o.votes, 0);

  return (
    <li className={styles.compactRow} data-animate={index < 2 ? true : undefined}>
      <span className={styles.compactNo} aria-hidden>
        {String(index + 5).padStart(2, '0')}
      </span>
      <div className={styles.compactBody}>
        <h3 className={styles.compactTitle}>
          <Link href={`${localePrefix(locale)}/votes/${topic.id}`} className={styles.rowLink}>
            {topic.title}
          </Link>
        </h3>
        <p className={styles.compactMeta}>
          <MuniKicker name={municipality} locale={locale} />
          <span aria-hidden>·</span>
          <span>
            {ballots.toLocaleString('he-IL')} {t.votesWord}
          </span>
        </p>
        {topic.source ? <SourceLine source={topic.source} locale={locale} /> : null}
      </div>
    </li>
  );
}

interface NowDecidingDeskProps {
  locale: Locale;
  /** The hottest open topics; null when the open votes could not be read. */
  topics: NowTopic[] | null;
  /**
   * The most discussed closures, printed when nothing is open; null when
   * the record could not be read.
   */
  discussed: readonly RecordCardEntry[] | null;
}

/**
 * S3 - מכריעים עכשיו, as a `triptych` band (docs/SITE_BENTO.md §5): the
 * desk's name and the way to every vote in the lead column, the four
 * hottest live municipal ballots in the hero, the next four compact in the
 * side. With nothing open it leads with the record under its true label
 * (docs/SITE_BENTO_LIVE.md §2): the hero prints the closures that drew the
 * largest discussion, each stamped with its state, and the side the topics
 * heard now, live from the page's ledger.
 */
export function NowDecidingDesk({ locale, topics: read, discussed }: NowDecidingDeskProps) {
  const t = COPY[locale];
  // Unread open votes print the record beside them like an empty box, but the
  // lead says the box could not be read, never that it is empty.
  const topics = read ?? [];
  const leads = topics.slice(0, 4);
  const compacts = topics.slice(4, 8);
  const record = RECORD_COPY[locale];
  const ledger = LEDGER_COPY[locale];

  return (
    <Sheet composition="triptych" label={`${t.headline} ${t.headlineRed}`} id="now-deciding">
      <Tile area="lead" kind="bare" mark={1} className={sheet.lead}>
        <Tag dot>{t.kicker}</Tag>
        <Title id="now-deciding-headline">
          {t.headline} <span className={sheet.accent}>{t.headlineRed}</span>
        </Title>
        {read === null ? (
          <p className={kit.recordDeskEmpty} role="alert">
            {BENTO_COPY[locale].unreadable}
          </p>
        ) : topics.length === 0 ? (
          <Tag>{t.noticeStamp}</Tag>
        ) : null}
        <Cta href={`${localePrefix(locale)}/votes`} tone="secondary" onward>
          {t.footerLink}
        </Cta>
      </Tile>

      {topics.length === 0 ? (
        <>
          <Tile area="hero" kind="bare" mark={2} className={sheet.discussed}>
            <Kicker>{record.discussedKicker}</Kicker>
            <Lede>{record.discussedNote}</Lede>
            {discussed === null ? (
              <p className={kit.recordDeskEmpty} role="alert">
                {BENTO_COPY[locale].unreadable}
              </p>
            ) : discussed.length === 0 ? (
              <p className={kit.recordDeskEmpty}>{record.deskEmpty}</p>
            ) : (
              <div className={kit.recordGrid}>
                {discussed.map((entry) => (
                  <RecordCard key={entry.id} entry={entry} locale={locale} />
                ))}
              </div>
            )}
          </Tile>
          <Tile area="side" kind="paper" mark={3}>
            <Kicker>{ledger.dispatchKicker}</Kicker>
            <Lede>{ledger.dispatchNote}</Lede>
            <LedgerDispatch locale={locale} />
          </Tile>
        </>
      ) : (
        <>
          <Tile area="hero" kind="paper" mark={2}>
            <AnimateIn>
              <ul className={styles.leadList}>
                {leads.map((entry) => (
                  <LeadRow key={entry.topic.id} entry={entry} locale={locale} />
                ))}
              </ul>
            </AnimateIn>
          </Tile>
          <Tile area="side" kind="paper" mark={3}>
            {compacts.length > 0 ? (
              <ul className={styles.compactList}>
                {compacts.map((entry, i) => (
                  <CompactRow key={entry.topic.id} entry={entry} index={i} locale={locale} />
                ))}
              </ul>
            ) : (
              <Lede>{t.sideEmpty}</Lede>
            )}
          </Tile>
        </>
      )}
    </Sheet>
  );
}
