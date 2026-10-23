/**
 * /api/user/voter-profile - a resident's breakdown questions
 * (docs/LIVE_TALLY.md §4.2).
 *
 * GET    the notice, the floor, the resident's consent and their document's word
 * PUT    a save: the choices, the notice's version and the revision read
 * DELETE a withdrawal: the row erased, always open
 *
 * Every answer is one resident's own, a refusal included, so none is kept
 * by any cache. Saves and withdrawals count on separate limits.
 */

import { NextRequest } from 'next/server';
import { errAsync } from 'neverthrow';
import { z } from 'zod';
import { getSessionFromRequest } from '@/services/auth/session';
import {
  createRateLimitResponse,
  voterProfileSaveLimiter,
  voterProfileWithdrawLimiter,
} from '@/lib/rate-limit';
import { noStore, parse, respond } from '@/server/http/respond';
import { unauthorized } from '@/server/http/errors';
import {
  saveVoterProfile,
  voterProfileView,
  withdrawVoterProfile,
} from '@/server/app/voter-profile/voter-profile';

/** The envelope; the choices are checked by the dimension table (`answersOf`). */
const SaveSchema = z
  .object({
    consentVersion: z.string().min(1).max(64),
    answers: z.unknown(),
    revision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  })
  .strict();

const refused = async () => noStore(await respond(errAsync(unauthorized())));

export async function GET(request: NextRequest) {
  const session = await getSessionFromRequest(request);
  if (!session) return refused();

  return noStore(await respond(voterProfileView(session.userId)));
}

export async function PUT(request: NextRequest) {
  const session = await getSessionFromRequest(request);
  if (!session) return refused();

  const limit = await voterProfileSaveLimiter.check(session.userId);
  if (limit.limited) return noStore(createRateLimitResponse(limit));

  const parsed = parse(SaveSchema, await request.json().catch(() => null));
  if (parsed.isErr()) return noStore(await respond(errAsync(parsed.error)));

  return noStore(await respond(saveVoterProfile(session.userId, parsed.value)));
}

export async function DELETE(request: NextRequest) {
  const session = await getSessionFromRequest(request);
  if (!session) return refused();

  const limit = await voterProfileWithdrawLimiter.check(session.userId);
  if (limit.limited) return noStore(createRateLimitResponse(limit));

  return noStore(await respond(withdrawVoterProfile(session.userId)));
}
