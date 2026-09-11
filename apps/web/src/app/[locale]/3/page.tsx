import type { Metadata } from 'next';
import { Masthead, Ticker } from '@/components/press';
import { Colophon, HowToJoin } from '@/components/press/sections';
import { activeVotesWithOptions } from '@/server/read/active-votes';
import { activeKnessetRankings } from '@/server/read/knesset-rankings';
import { localePrefix, type Locale } from '@/lib/i18n';
import { pickEdition, type VoteWithRelations } from './_lib/ballot';
import { BallotQueue } from './_components/BallotQueue';
import { EmptyEdition } from './_components/EmptyEdition';
import { LeadBallot } from './_components/LeadBallot';
import styles from './page.module.css';

/* Same ledger, same window, same reasoning as the canonical homepage: the
   figures on this page re-poll nothing, so only the pre-hydration shell can
   be stale and only for a minute. Rendering per request cost a full SSR plus
   the Supabase round-trips on every visit. */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: 'תראו · הצבעה חיה',
    /* A/B variant. It must never compete with the canonical homepage in the
       index, and it must not accumulate its own inbound links while the test
       is running. */
    robots: { index: false, follow: false },
    alternates: { canonical: '/' },
  };
}

const SKIP_COPY: Record<Locale, string> = {
  he: 'דלגו להצבעה',
  en: 'Skip to the ballot',
};

const QUEUE_COPY: Record<Locale, { local: string; national: string }> = {
  he: { local: 'מועצות מקומיות', national: 'ממשלה · כנסת ישראל' },
  en: { local: 'Local councils', national: 'Government · the Knesset' },
};

interface HomeVariant3Props {
  params: Promise<{ locale: Locale }>;
}

/** Jerusalem, always - the dateline of a paper published in Israel. */
function issueDateOf(locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'he' ? 'he-IL' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    timeZone: 'Asia/Jerusalem',
  }).format(new Date());
}

/**
 * Homepage variant 3 - action first.
 *
 * The hypothesis under test: a resident who arrives at a civic platform does
 * not need to be told what it is before they can use it. The canonical
 * homepage opens on an intro, reaches the desks, and puts the four claims
 * after them; a reader meets a ballot only once they have chosen to look for
 * one. This variant inverts that - the hottest open ballot in the country is
 * the first screen, both its sides are pressable above the fold, and the
 * queues behind it offer the same choice per row.
 *
 * "Action first" is not "context never": the ballot carries one line saying
 * what this paper is for and a three-step account of what pressing a side
 * actually does. Without them the first screen is a stranger asking a
 * stranger to vote on rodent control.
 *
 * Both sovereigns print. The local queue and the national queue are ranked
 * and capped separately (see pickEdition), so what the Knesset is voting on
 * this week is on the front page whether or not it out-trends a pothole.
 *
 * The masthead runs compact: the broadsheet plate is ~200px of wordmark
 * before the reader sees a word of the page, and on a variant whose whole
 * contract is "the ballot fits above the fold" that plate is the fold.
 */
export default async function HomeVariant3({ params }: HomeVariant3Props) {
  const { locale } = await params;

  /* Request-memoised and failure-tolerant: an unreachable ledger prints the
     empty edition rather than failing the page (#39). Both reads share the
     one ledger round-trip. */
  const [votes, rankings] = await Promise.all([
    activeVotesWithOptions() as Promise<VoteWithRelations[]>,
    activeKnessetRankings(),
  ]);

  const { lead, local, national } = pickEdition(votes, locale, rankings);
  const allHref = `${localePrefix(locale)}/votes`;
  const q = QUEUE_COPY[locale];

  return (
    <div className="np-page">
      <a className={styles.skip} href="#lead-question">
        {SKIP_COPY[locale]}
      </a>
      <main id="main">
        {/* Chrome and ballot share one viewport exactly - see page.module.css. */}
        <div className={styles.aboveFold}>
          <Masthead locale={locale} compact />
          <Ticker locale={locale} />

          {lead ? (
            <LeadBallot
              ballot={lead}
              issueDate={issueDateOf(locale)}
              queueCount={local.length + national.length}
              locale={locale}
            />
          ) : (
            <EmptyEdition locale={locale} allHref={allHref} />
          )}
        </div>

        <BallotQueue
          id="queue"
          ballots={local}
          label={q.local}
          locale={locale}
        />
        <BallotQueue
          id="queue-national"
          ballots={national}
          label={q.national}
          locale={locale}
          allHref={allHref}
        />

        {/* How to take part is the last thing, once the reader has already
            taken part - or at least been asked to. */}
        <HowToJoin locale={locale} />
      </main>
      <Colophon locale={locale} />
    </div>
  );
}
