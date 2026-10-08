import type { Metadata } from 'next';
import { KNESSET_SCOPE } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CIVIC_FEED_COPY } from '@sync/civic/press/CivicFeed.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { Figure } from '@/components/press/bento/parts';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { BigFigure, Cta, Kicker, Lede, Tag, TitleSm } from '@/components/press/bento/type';
import { DeskHeard } from '@/components/press/sections/DeskHeard';
import {
  getCardArtByVoteIds,
  getKnessetItemsByVoteIds,
  getKnessetRankingsByVoteIds,
} from '@/lib/supabase/db';
import type { KnessetRanking } from '@/lib/supabase/types';
import { navHref, type Locale } from '@/lib/i18n';
import { ReadFailedDesk } from '@/components/press/ReadFailedDesk';
import { activeVotes } from '@/server/read/active-votes';
import { subjectOf } from '@/server/read/subject';
import { buildFeedItems, trimFeedRun } from './feedData';
import { FeedReader } from './components/FeedReader';
import styles from './page.module.css';

// The stream is live civic data; a stale edition is worse than a slow one.
export const revalidate = 60;

const METADATA: Record<Locale, Metadata> = {
  he: {
    title: 'המהדורה שלי · הפיד',
    description:
      'נושא אחרי נושא: מה עומד להצבעה ברשות שלכם ועל שולחן הכנסת, איפה עומדת ' +
      'הספירה, ואיפה נרשם הקול שלכם.',
  },
  en: {
    title: 'My Edition · The Feed',
    description:
      'Topic by topic: what is up for a vote in your municipality and on the ' +
      "Knesset's table, where the count stands, and where your vote is on record.",
  },
};

interface FeedPageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: FeedPageProps): Promise<Metadata> {
  const { locale } = await params;
  return METADATA[locale] ?? METADATA.he;
}

/**
 * /feed - the reader's own edition, one topic per screen.
 *
 * Server component: pulls both desks once per revalidation window and hands
 * the flattened stream to the client reader, which orders it by the device's
 * stored locality. The open votes are the page: they come from the shared
 * reading (`activeVotes`), and a read that fails keeps the last good print
 * (`subjectOf`), never an empty edition (docs/SITE_BENTO_LIVE.md §2).
 *
 * In the bento (docs/SITE_BENTO.md §5) the reader is the `notch` slab: its
 * deck scrolls inside the tile, and the rail beside it carries the run's
 * count, a plate, and how the deck reads.
 */
export default async function FeedPage({ params }: FeedPageProps) {
  const { locale } = await params;
  const t = CIVIC_FEED_COPY[locale];
  const bento = BENTO_COPY[locale];
  const knessetLink = bento.values.find((value) => value.href === 'knesset');

  const votes = subjectOf(await activeVotes());
  if (votes === null) return <ReadFailedDesk />;
  const voteIds = votes.map((vote) => vote.id);
  const [knessetItems, rankings, art] = await Promise.all([
    getKnessetItemsByVoteIds(voteIds).catch(() => []),
    getKnessetRankingsByVoteIds(voteIds).catch(
      () => new Map<string, KnessetRanking>()
    ),
    // Art is never load-bearing: the helper already degrades to an empty map,
    // and a card without a plate is a complete card.
    getCardArtByVoteIds(voteIds).catch(() => new Map<string, string>()),
  ]);

  /* The print run, not the archive - see trimFeedRun. */
  const items = trimFeedRun(
    buildFeedItems(votes, knessetItems, rankings, locale, art)
  );
  const national = items.filter((item) => item.scope === KNESSET_SCOPE).length;

  return (
    <BentoMain page="feed">
      <Sheet composition="notch" label={t.reader.title}>
        <Tile area="slab" kind="paper" mark={1} className={styles.deck}>
          {/* Nothing open: the edition leads with what the towns are raising, under its own label. */}
          <FeedReader
            items={items}
            locale={locale}
            heard={items.length === 0 ? <DeskHeard locale={locale} town={null} /> : undefined}
          />
        </Tile>

        <Tile area="a" kind="spot" mark={2} labelledBy="feed-count">
          <Tag dot>
            <span id="feed-count">{t.rail.countKicker}</span>
          </Tag>
          <BigFigure>
            <Figure value={items.length} locale={locale} withheld={bento.withheld} />
          </BigFigure>
          <Lede>{t.rail.countLabel}</Lede>
          <p className={styles.split}>
            <span>
              <Figure value={national} locale={locale} withheld={bento.withheld} /> {t.rail.knesset}
            </span>
            <span>
              <Figure value={items.length - national} locale={locale} withheld={bento.withheld} />{' '}
              {t.rail.local}
            </span>
          </p>
        </Tile>

        <Tile area="b" kind="media" mark={3}>
          <RisoField src={fieldSrcOf(bento.slab.src, bento.slab.alt)} alt={bento.slab.alt} />
        </Tile>

        <Tile area="c" kind="paper" mark={4}>
          <Kicker>{t.rail.howKicker}</Kicker>
          <TitleSm as="h2">{t.rail.howTitle}</TitleSm>
          <Lede>{t.rail.howText}</Lede>
          <div className={styles.actions}>
            {/* The reader's own empty edition already offers every vote; the rail
                points across to the national agenda the run draws from. */}
            {knessetLink ? (
              <Cta href={navHref(locale, knessetLink.href)} tone="secondary" onward>
                {knessetLink.label}
              </Cta>
            ) : null}
          </div>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
