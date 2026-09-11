import type { Metadata } from 'next';
import { KNESSET_SCOPE } from '@sync/shared';
import { activeVotesWithOptions } from '@/server/read/active-votes';
import { DoorScreen, orderForDoor, type DoorTopic } from '@/components/homepage-v2';
import type { Locale } from '@/lib/i18n';

/**
 * Homepage variant 2 of 4 - "the door".
 *
 * One live question, two ways to answer it, everything else demoted to a line
 * at the foot. The hypothesis under test is that the control's broadsheet
 * argues a case nobody asked to hear yet, and that what a resident actually
 * needs at the door is the shortest honest path to their first ballot.
 *
 * Served at /2 (and /en/2). The middleware rewrites the bare path onto the
 * default locale, so this file backs both.
 */

// Same window as the control edition: the tallies are the client's job (the
// door re-reads them every 30s), so only the pre-hydration shell can be
// stale, and only for a minute. Rendering per request cost the control a ~4s
// TTFB and would cost this one more, on the page least able to afford it.
export const revalidate = 60;

export const metadata: Metadata = {
  title: 'תרו',
  // A test arm is not a page anyone should reach from search: indexing it
  // splits the control's ranking and pollutes the very conversion figure the
  // test exists to read.
  robots: { index: false, follow: false },
};

interface Variant2PageProps {
  params: Promise<{ locale: Locale }>;
}

export default async function Variant2Page({ params }: Variant2PageProps) {
  const { locale } = await params;

  // Degrades to an empty ledger rather than throwing (build-time prerender in
  // CI has no service-role key - #39); the door prints its pre-launch edition
  // in that case rather than inventing a ballot.
  const votes = await activeVotesWithOptions();

  // Both arenas. The door shows one at a time and says which, rather than
  // dropping the national stream - a resident who never sees that Knesset
  // questions are open here cannot choose to answer one.
  const topics: DoorTopic[] = votes
    .map((vote) => ({
      id: vote.id,
      title: vote.title,
      municipality: vote.municipality_id,
      arena: (vote.municipality_id === KNESSET_SCOPE
        ? 'knesset'
        : 'local') as DoorTopic['arena'],
      participantCount: vote.participant_count ?? 0,
      options: vote.options.map((option) => ({
        id: option.id,
        text: option.text,
        votes: option.votes ?? 0,
      })),
    }));

  return <DoorScreen topics={orderForDoor(topics)} locale={locale} />;
}
