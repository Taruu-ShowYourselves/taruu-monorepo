import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getVoteById } from '@/lib/supabase/db';
import type { Locale } from '@/lib/i18n';

/**
 * Server shell for the client vote page - it exists for the metadata.
 *
 * The page itself is a client island and cannot name itself, so every ballot
 * shipped under the homepage's generic title and shared one canonical. A
 * thousand indexed ballots deserve their own titles; the description is the
 * ballot's own first breath, cut to snippet length.
 */

const clip = (text: string | null | undefined, max = 160): string | undefined => {
  if (!text) return undefined;
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return undefined;
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: Locale; id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  // Degrades to the layout's generic metadata when the ledger is unreachable
  // (build-time prerender has no service-role key - #39).
  const vote = await getVoteById(id).catch(() => null);
  if (!vote) return {};

  return {
    title: vote.title,
    description: clip(vote.description),
    alternates: { canonical: './' },
    openGraph: {
      title: vote.title,
      description: clip(vote.description),
    },
  };
}

export default function VoteLayout({ children }: { children: ReactNode }) {
  return children;
}
