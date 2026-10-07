import Link from 'next/link';
import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Cta, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import kit from '@/components/press/bento/Bento.module.css';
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
  noticeLede: string;
  noticeNote: string;
  noticeCta: string;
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
    noticeLede: 'הצבעות חדשות יופיעו כאן ברגע שייפתחו.',
    noticeNote: 'בקבוצת המייסדים נקבעים הנושאים הבאים.',
    noticeCta: 'הצטרפו למייסדים',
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
    noticeLede: 'New ballots appear here the moment they open.',
    noticeNote: 'The founders’ group sets the next topics.',
    noticeCta: 'Join the founders',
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
        href={municipalityHref(name)}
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
  topics: NowTopic[];
}

/**
 * S3 - מכריעים עכשיו, as a `triptych` band (docs/SITE_BENTO.md §5): the
 * desk's name and the way to every vote in the lead column, the four
 * hottest live municipal ballots in the hero, the next four compact in the
 * side. With nothing open the hero prints the square's plate under the
 * notice and the side carries the founders' ask.
 */
export function NowDecidingDesk({ locale, topics }: NowDecidingDeskProps) {
  const t = COPY[locale];
  const leads = topics.slice(0, 4);
  const compacts = topics.slice(4, 8);
  const square = BENTO_COPY[locale].slab;

  return (
    <Sheet composition="triptych" label={`${t.headline} ${t.headlineRed}`} id="now-deciding">
      <Tile area="lead" kind="bare" mark={1} className={sheet.lead}>
        <Tag dot>{t.kicker}</Tag>
        <Title id="now-deciding-headline">
          {t.headline} <span className={sheet.accent}>{t.headlineRed}</span>
        </Title>
        <Cta href={`${localePrefix(locale)}/votes`} tone="secondary" onward>
          {t.footerLink}
        </Cta>
      </Tile>

      {topics.length === 0 ? (
        <>
          <Tile area="hero" kind="media" mark={2} className={sheet.plate}>
            <RisoField
              src={fieldSrcOf(square.src, square.alt)}
              alt={square.alt}
              className={kit.field}
            />
            <Notch corner="bottom-start" mark={3}>
              <Tag>{t.noticeStamp}</Tag>
              <TitleSm as="p">{t.noticeLede}</TitleSm>
            </Notch>
          </Tile>
          <Tile area="side" kind="spot" mark={4} className={sheet.ask}>
            <TitleSm as="p">{t.noticeNote}</TitleSm>
            <Cta href={WHATSAPP_FOUNDERS_LINK} tone="secondary" external onward>
              {t.noticeCta}
            </Cta>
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
