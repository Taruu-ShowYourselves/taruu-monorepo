import { NextRequest, NextResponse } from 'next/server';
import {
  getVoteWithOptions,
  getUserVote,
  getCardArtByVoteIds,
  getKnessetItemsByVoteIds,
} from '@/lib/supabase/db';
import { getSessionFromRequest } from '@/services/auth/session';

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/votes/[id]
 * Get a specific vote by ID
 */
export async function GET(
  request: NextRequest,
  { params }: RouteParams
) {
  try {
    const { id } = await params;
    const voteData = await getVoteWithOptions(id);

    if (!voteData) {
      return NextResponse.json(
        { error: 'Vote not found' },
        { status: 404 }
      );
    }

    // Knesset-agenda votes carry their plenum context (background block on
    // the detail page). getKnessetItemsByVoteIds returns [] on any failure.
    // The plate is fetched alongside: the desks have printed it since the art
    // job shipped, and the detail page is where a reader arrives from them -
    // reaching the full story and losing the artwork read as a broken page.
    const [[knessetItem], art] = await Promise.all([
      getKnessetItemsByVoteIds([voteData.id]),
      getCardArtByVoteIds([voteData.id]),
    ]);
    const knesset = knessetItem
      ? {
          knessetNum: knessetItem.knesset_num,
          sessionNumber: knessetItem.session_number,
          sessionDate: knessetItem.session_date,
          ordinal: knessetItem.ordinal,
          itemType: knessetItem.item_type,
          isDiscussion: knessetItem.is_discussion,
          // Attached official document (fs.knesset.gov.il) + its AI summary,
          // filled in by /api/cron/knesset-docs.
          summary: knessetItem.summary,
          docUrl: knessetItem.doc_url,
          docGroup: knessetItem.doc_group,
        }
      : undefined;

    // Transform to API response format
    const vote = {
      id: voteData.id,
      title: voteData.title,
      description: voteData.description,
      municipality: voteData.municipality_id,
      creatorId: voteData.creator_id,
      status: voteData.status,
      startDate: voteData.start_date,
      endDate: voteData.end_date,
      participantCount: voteData.participant_count,
      // Note: vote_options table doesn't have description field.
      // `text`/`votes` are the contract's aliases for label/voteCount -
      // the detail page consumes them directly.
      // `createdAt` orders the options as they were written, never by count.
      options: voteData.options.map((opt) => ({
        id: opt.id,
        label: opt.text,
        text: opt.text,
        voteCount: opt.votes,
        votes: opt.votes,
        createdAt: opt.created_at,
      })),
      createdAt: voteData.created_at,
      // The last reopening after a close (docs/LIVE_TALLY.md §7). Absent until
      // the reopening's migration is applied: a vote never reopened.
      reopenedAt: voteData.reopened_at ?? null,
      updatedAt: voteData.updated_at,
      knesset,
      /** Duotone plate from the art job; null until the vote has been plated. */
      artUrl: art.get(voteData.id) ?? null,
    };

    // Signed-in caller: surface their existing choice (contract: option id).
    let userVote: string | undefined;
    const session = await getSessionFromRequest(request).catch(() => null);
    if (session) {
      const existing = await getUserVote(session.userId, voteData.id).catch(() => null);
      if (existing) userVote = existing.option_id;
    }

    return NextResponse.json({ vote: { ...vote, userVote } });
  } catch (error) {
    console.error('Error fetching vote:', error);
    return NextResponse.json(
      { error: 'Failed to fetch vote' },
      { status: 500 }
    );
  }
}
