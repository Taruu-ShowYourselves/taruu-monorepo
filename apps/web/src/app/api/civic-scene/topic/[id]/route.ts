import { NextRequest } from 'next/server';
import { z } from 'zod';
import { parse, respond } from '@/server/http/respond';
import { civicSceneEntry } from '@/server/read/civic-scene';

const ParamsSchema = z.object({ id: z.string().uuid() });

/**
 * GET /api/civic-scene/topic/<id>
 *
 * One open topic as a desk entry, so the Living Consensus field can open the
 * desks' own TopicDialog in place. Public tallies only - the caller's own
 * ballot is filled in by the dialog from /api/votes/<id> - so it shares the
 * scene's edge-cache window.
 */
export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const params = parse(ParamsSchema, await context.params);
  return respond(
    params.asyncAndThen(({ id }) => civicSceneEntry(id).map((entry) => ({ entry }))),
    { cacheControl: 'public, s-maxage=30, stale-while-revalidate=120' }
  );
}
