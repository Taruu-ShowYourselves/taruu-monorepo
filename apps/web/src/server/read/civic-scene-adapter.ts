/**
 * Ledger row → SceneVote.
 *
 * The one place a database shape becomes the canvas's input. Heat is the
 * desk's own `hotnessOf` over the source's total engagement, so the canvas
 * orders topics exactly as the desk and /feed do. Only totals cross this
 * boundary: the split of reactions by kind, and anything about the ballot,
 * stay behind it.
 */

import { hotnessOf, reactionsTotalOf } from '@sync/shared';
import type { CivicSceneRow } from '@/lib/supabase/db';
import type { SceneVote } from '@/lib/living-consensus/domain';

export function toSceneVote(row: CivicSceneRow): SceneVote {
  const source = Array.isArray(row.vote_sources) ? row.vote_sources[0] : row.vote_sources;
  const comments = source?.comments_count ?? 0;
  const reactions = reactionsTotalOf(source?.reactions ?? null);
  return {
    id: row.id,
    title: row.title,
    municipality: row.municipality_id,
    category: row.category,
    heat: hotnessOf(comments, reactions),
    participants: Math.max(0, row.participant_count ?? 0),
    endDate: row.end_date,
  };
}
