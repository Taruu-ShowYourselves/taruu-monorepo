import Link from 'next/link';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile as BentoTile } from '@/components/press/bento/Tile';
import { Arrow } from '@/components/press/bento/parts';
import { Cta, Tag, Title, TitleSm } from '@/components/press/bento/type';
import type { Locale } from '@/lib/i18n';
import sheet from './ExploreSheets.module.css';
import { localePrefix } from '@/lib/i18n';

interface MechanismEntry {
  slug: string;
  no: string;
  title: string;
  note: string;
}

interface MechanismCopy {
  kicker: string;
  headlineLead: string;
  headlineAccent: string;
  tiles: MechanismEntry[];
  archiveLead: string;
  archiveLink: string;
}

const COPY: Record<Locale, MechanismCopy> = {
  he: {
    kicker: 'חדר המכונות · THE MECHANISM',
    headlineLead: 'איך זה',
    headlineAccent: 'עובד.',
    tiles: [
      {
        slug: '/what-is-taruu',
        no: '01',
        title: 'מהי תַּרְאוּ?',
        note: 'שלוש רשויות, ומי שהן עובדות עבורו: המנגנון במלואו.',
      },
      {
        slug: '/pricing',
        no: '02',
        title: 'תמחור',
        note: 'להצביע - חינם. לפתוח נושא - ₪50.',
      },
      {
        slug: '/faq',
        no: '03',
        title: 'שאלות נפוצות',
        note: 'הספקות של כולם, עם תשובות ישרות.',
      },
      {
        slug: '/about',
        no: '04',
        title: 'אודות',
        note: 'מי מאחורי המערכת, ולמה עכשיו.',
      },
    ],
    archiveLead: 'מחפשים הצבעות שהסתיימו?',
    archiveLink: 'לארכיון התוצאות',
  },
  en: {
    kicker: 'THE MECHANISM',
    headlineLead: 'How it',
    headlineAccent: 'works.',
    tiles: [
      {
        slug: '/what-is-taruu',
        no: '01',
        title: 'What is Taruu?',
        note: 'Three branches, and who they work for: the whole mechanism.',
      },
      {
        slug: '/pricing',
        no: '02',
        title: 'Pricing',
        note: 'Voting is free. Opening a topic costs ₪50.',
      },
      {
        slug: '/faq',
        no: '03',
        title: 'FAQ',
        note: "Everyone's doubts, with straight answers.",
      },
      {
        slug: '/about',
        no: '04',
        title: 'About',
        note: 'Who is behind the system, and why now.',
      },
    ],
    archiveLead: 'Looking for votes that have closed?',
    archiveLink: 'To the results archive',
  },
};

function MechanismLink({ tile, href }: { tile: MechanismEntry; href: string }) {
  return (
    <Link href={href} className={sheet.mechanism}>
      <span className={sheet.mechanismNo} aria-hidden>
        {tile.no}
      </span>
      <span className={sheet.mechanismTitle}>{tile.title}</span>
      <span className={sheet.mechanismNote}>{tile.note}</span>
      <Arrow className={sheet.mechanismArrow} />
    </Link>
  );
}

/**
 * S7 - איך זה עובד, as a `ribbon` band (docs/SITE_BENTO.md §5): the
 * headline across the top with the archive's ask on ink beside it, then the
 * four pages that explain the mechanism. Static, zero data cost.
 */
export function MechanismTiles({ locale }: { locale: Locale }) {
  const t = COPY[locale];
  const prefix = localePrefix(locale);
  const [first, second, ...rest] = t.tiles;

  return (
    <Sheet composition="ribbon" label={`${t.headlineLead} ${t.headlineAccent}`} id="mechanism">
      <BentoTile area="head" kind="bare" mark={1} className={sheet.head}>
        <Tag dot>{t.kicker}</Tag>
        <Title id="mechanism-headline">
          {t.headlineLead} <span className={sheet.accent}>{t.headlineAccent}</span>
        </Title>
      </BentoTile>
      <BentoTile area="media" kind="ink" mark={2} className={sheet.archive}>
        <TitleSm as="p">{t.archiveLead}</TitleSm>
        <Cta href={`${prefix}/votes/archive`} tone="secondary" onward>
          {t.archiveLink}
        </Cta>
      </BentoTile>
      <BentoTile area="ctrl" kind="paper" mark={3} className={sheet.mechanismTile}>
        {first ? <MechanismLink tile={first} href={`${prefix}${first.slug}`} /> : null}
      </BentoTile>
      <BentoTile area="note" kind="paper" mark={4} className={sheet.mechanismTile}>
        {second ? <MechanismLink tile={second} href={`${prefix}${second.slug}`} /> : null}
      </BentoTile>
      <BentoTile area="wide" kind="paper" mark={5} className={sheet.mechanismPair}>
        {rest.map((tile) => (
          <MechanismLink key={tile.slug} tile={tile} href={`${prefix}${tile.slug}`} />
        ))}
      </BentoTile>
    </Sheet>
  );
}
