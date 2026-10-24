-- Reopening topics that closed without an answer (docs/LIVE_TALLY.md §7).
--
-- On 2026-10-23 the owner reopened every topic whose window ran out with no
-- ballot in it. Most of them closed while the desks could not be published
-- (docs/INGEST_PUBLISH.md), so no resident ever had the chance to answer.
--
-- A closed topic is part of the record, so its reopening is recorded too: the
-- row says when it was reopened, and an append-only ledger keeps what it was
-- before, which makes the decision readable and reversible. `opened_at` keeps
-- the first opening (20260928000001); `reopened_at` is the new fact.

-- ---------------------------------------------------------------------------
-- What makes a ballot answerable, apart from its window
-- ---------------------------------------------------------------------------
--
-- `vote_is_openable` (20260902000002) holds two rules at once: the ballot is
-- answerable (not moderated away, at least two distinct choices) and its
-- window is open. Reopening needs the first without the second, since a
-- closed ballot's window is over by definition. The rule is split here rather
-- than copied, and `vote_is_openable` is restated as the two parts, so it
-- answers exactly as before.

CREATE OR REPLACE FUNCTION public.vote_is_answerable(p_vote_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
  SELECT v.hidden_at IS NULL
     AND v.flagged_at IS NULL
     AND (
       SELECT count(DISTINCT btrim(o.text))
         FROM public.vote_options AS o
        WHERE o.vote_id = v.id
          AND btrim(o.text) <> ''
     ) >= 2
    FROM public.votes AS v
   WHERE v.id = p_vote_id;
$function$;

COMMENT ON FUNCTION public.vote_is_answerable(UUID) IS
  'True when a ballot can be answered at all: not moderated away, and holding at least two distinct choices. Says nothing about its window; vote_is_openable adds that.';

CREATE OR REPLACE FUNCTION public.vote_is_openable(p_vote_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
  SELECT public.vote_is_answerable(v.id)
     AND v.start_date <= now()
     AND v.end_date   >  now()
    FROM public.votes AS v
   WHERE v.id = p_vote_id;
$function$;

-- ---------------------------------------------------------------------------
-- The record of a reopening
-- ---------------------------------------------------------------------------

ALTER TABLE public.votes
  ADD COLUMN IF NOT EXISTS reopened_at TIMESTAMPTZ;

COMMENT ON COLUMN public.votes.reopened_at IS
  'When the topic was last reopened after closing; null if it never was. Written only by reopen_closed_votes. opened_at keeps the first opening.';

CREATE TABLE IF NOT EXISTS public.vote_reopenings (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vote_id                 UUID NOT NULL REFERENCES public.votes(id) ON DELETE RESTRICT,
  prior_status            public.vote_status NOT NULL,
  prior_end_date          TIMESTAMPTZ NOT NULL,
  prior_resolution_status TEXT,
  prior_resolved_at       TIMESTAMPTZ,
  end_date                TIMESTAMPTZ NOT NULL,
  reason                  TEXT NOT NULL CHECK (btrim(reason) <> ''),
  reopened_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vote_reopenings_vote
  ON public.vote_reopenings (vote_id, reopened_at DESC);

COMMENT ON TABLE public.vote_reopenings IS
  'One row per reopening of a closed topic: what the vote was before (status, end date, resolution) and the window it was given again. Append-only, so a reopening can be read back and undone but never erased.';

ALTER TABLE public.vote_reopenings ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.vote_reopenings_append_only() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  RAISE EXCEPTION 'vote_reopenings is append-only (attempted %)', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$function$;

DROP TRIGGER IF EXISTS vote_reopenings_no_update_delete ON public.vote_reopenings;
CREATE TRIGGER vote_reopenings_no_update_delete
  BEFORE UPDATE OR DELETE ON public.vote_reopenings
  FOR EACH ROW EXECUTE FUNCTION public.vote_reopenings_append_only();

DROP TRIGGER IF EXISTS vote_reopenings_no_truncate ON public.vote_reopenings;
CREATE TRIGGER vote_reopenings_no_truncate
  BEFORE TRUNCATE ON public.vote_reopenings
  FOR EACH STATEMENT EXECUTE FUNCTION public.vote_reopenings_append_only();

-- No policies: the ledger is read and written by the service role only.
REVOKE ALL ON public.vote_reopenings FROM PUBLIC, anon, authenticated;
REVOKE UPDATE, DELETE, TRUNCATE ON public.vote_reopenings FROM service_role;
GRANT SELECT, INSERT ON public.vote_reopenings TO service_role;

-- ---------------------------------------------------------------------------
-- Reopening
-- ---------------------------------------------------------------------------
--
-- A topic is its municipality and its title. ux_votes_live_topic
-- (20260806000003) holds a topic to one live row, and the ingest raises it
-- again once that row has closed, so one topic can stand closed under several
-- rows. The latest of them speaks for the topic: the topic reopens under it,
-- once, and stays closed under every row when that one was answered, taken
-- down or closed on purpose. The earlier rows stay closed, as its record.

-- Dropped first: CREATE OR REPLACE cannot change a function's result, and
-- this file applies over any earlier definition of it.
DROP FUNCTION IF EXISTS public.reopen_closed_votes(TEXT);

CREATE FUNCTION public.reopen_closed_votes(p_reason TEXT)
RETURNS TABLE (reopened INTEGER, kept_with_ballots INTEGER, kept_as_copies INTEGER)
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  -- The statuses outside ux_votes_live_topic's window. A row in any other
  -- status holds its topic live.
  closed     CONSTANT public.vote_status[] :=
               ARRAY['ended', 'resolving', 'resolved', 'failed']::public.vote_status[];
  n_reopened INTEGER := 0;
  n_kept     INTEGER := 0;
  n_copies   INTEGER := 0;
BEGIN
  IF p_reason IS NULL OR btrim(p_reason) = '' THEN
    RAISE EXCEPTION 'a reopening records its reason';
  END IF;

  -- A row whose window passed while it was still marked open or pending is
  -- closed first, so "closed" below means what the clock says.
  PERFORM public.sync_vote_lifecycle();

  -- A topic that closed with answers is a decision on the record. It is
  -- counted, so the caller sees it was left alone, and never touched.
  SELECT count(*)
    INTO n_kept
    FROM public.votes AS v
   WHERE v.status = ANY (closed)
     AND v.end_date <= now()
     AND (v.participant_count > 0
          OR EXISTS (SELECT 1 FROM public.user_votes AS uv WHERE uv.vote_id = v.id));

  -- Closed by the clock, not by a decision. The clock is the only writer of
  -- `ended` (sync_vote_lifecycle), so a closed topic whose deadline is still
  -- ahead was ended by hand, and stays closed. Once that deadline passes,
  -- nothing tells a hand closure from the clock's, so a way to end a topic
  -- early records that it did, and this reads the record.
  --
  -- No answer means none in the ledger and none ever counted:
  -- participant_count only rises, so it still remembers a ballot whose voter
  -- erased their account, and the ballot's row with it. A topic answered that
  -- way stays closed, with its counts and its breakdown as they were. A
  -- closed topic cannot take a ballot (cast_vote refuses it), so the check
  -- cannot race a cast.
  --
  -- Resolution: `ended` and `failed` reopen; `resolved` only when no
  -- certificate was issued for the topic; `resolving` never, because a
  -- resolver is working on it. The resolution is cleared, so the resolver
  -- settles the new window when it closes.
  --
  -- The window is the one the current opening was given, counted from now:
  -- from the last reopening if there was one, else from the schedule. A
  -- second reopening gets the same window, not one grown by the time the
  -- topic stood closed.
  --
  -- One row per topic: its latest by when it was raised, and only while every
  -- other row of the topic is closed. A topic live under another row, or
  -- raised again since, is not reopened; ux_votes_live_topic would refuse the
  -- row, and the whole reopening with it.
  WITH latest AS (
    SELECT DISTINCT ON (v.municipality_id, v.title) v.id
      FROM public.votes AS v
     ORDER BY v.municipality_id, v.title, v.created_at DESC NULLS LAST, v.id DESC
  ),
  reopened_rows AS (
    UPDATE public.votes AS v
       SET status            = 'active',
           end_date          = now() + (v.end_date - coalesce(v.reopened_at, v.start_date)),
           reopened_at       = now(),
           resolution_status = NULL,
           resolved_at       = NULL
      FROM public.votes AS prior, latest
     WHERE prior.id = v.id
       AND latest.id = v.id
       AND (
             v.status IN ('ended', 'failed')
          OR (v.status = 'resolved'
              AND NOT EXISTS (SELECT 1 FROM public.vote_nfts AS n WHERE n.vote_id = v.id))
           )
       AND v.end_date <= now()
       AND v.end_date > coalesce(v.reopened_at, v.start_date)
       AND v.participant_count = 0
       AND NOT EXISTS (SELECT 1 FROM public.user_votes AS uv WHERE uv.vote_id = v.id)
       AND public.vote_is_answerable(v.id)
       AND NOT EXISTS (
             SELECT 1
               FROM public.votes AS other
              WHERE other.municipality_id = v.municipality_id
                AND other.title           = v.title
                AND other.id             <> v.id
                AND other.status         <> ALL (closed))
    RETURNING v.id,
              prior.status            AS prior_status,
              prior.end_date          AS prior_end_date,
              prior.resolution_status AS prior_resolution_status,
              prior.resolved_at       AS prior_resolved_at,
              v.end_date              AS new_end_date
  ),
  logged AS (
    INSERT INTO public.vote_reopenings
                (vote_id, prior_status, prior_end_date, prior_resolution_status,
                 prior_resolved_at, end_date, reason)
         SELECT id, prior_status, prior_end_date, prior_resolution_status,
                prior_resolved_at, new_end_date, p_reason
           FROM reopened_rows
    RETURNING 1
  )
  SELECT count(*) INTO n_reopened FROM logged;

  -- Read after the reopening: the rows with no ballot that stay closed beside
  -- a live row of their own topic, the reopened one or another.
  SELECT count(*)
    INTO n_copies
    FROM public.votes AS v
   WHERE v.status = ANY (closed)
     AND v.participant_count = 0
     AND NOT EXISTS (SELECT 1 FROM public.user_votes AS uv WHERE uv.vote_id = v.id)
     AND EXISTS (
           SELECT 1
             FROM public.votes AS other
            WHERE other.municipality_id = v.municipality_id
              AND other.title           = v.title
              AND other.status         <> ALL (closed));

  RETURN QUERY SELECT n_reopened, n_kept, n_copies;
END;
$function$;

COMMENT ON FUNCTION public.reopen_closed_votes(TEXT) IS
  'Closes what the clock has closed (sync_vote_lifecycle), then reopens each topic (municipality and title) once, under its latest row, when that row closed by its clock with no ballot, is answerable (vote_is_answerable) and was given a positive window, and every other row of the topic is closed: for that window again from now, an ended or failed row, a resolved one with no certificate, never one being resolved. Records each in vote_reopenings. Returns how many reopened, how many closed rows with ballots were left alone, and how many closed rows with no ballot stay closed beside a live row of their topic. An open topic is never touched. Service-role only.';

REVOKE ALL ON FUNCTION public.reopen_closed_votes(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reopen_closed_votes(TEXT) TO service_role;

-- ---------------------------------------------------------------------------
-- The owner's reopening, 2026-10-23
-- ---------------------------------------------------------------------------
--
-- On a fresh database this reopens nothing. Where the record holds topics
-- that closed unanswered, this is the decision itself.

SELECT * FROM public.reopen_closed_votes(
  'Owner, 2026-10-23: every topic that closed without an answer reopens for the window it was given.'
);
