-- Breakdowns of a vote's answers by one dimension of the residents who gave
-- them (docs/LIVE_TALLY.md §4).
--
-- Gender, community, political camp and religiosity are information of
-- special sensitivity under the Privacy Protection Law (Amendment 13), and a
-- ballot can read as a political opinion. So a breakdown is kept as counters
-- only. There is no row per ballot: a per-ballot row, even without a user
-- id, would join every dimension of one answer into a profile, and its order
-- would link it back to the identified ledger (`user_votes`).
--
-- A ballot carries its voter's cohort (the dimensions they consented to be
-- counted in, as the app's dimension table reads them) into `cast_vote`,
-- which adds one to the pending count of each of its cells. Pending counts
-- are never read by anyone but this schema. A scheduled job releases a cell
-- into its public count only when the cell holds at least the floor's number
-- of answers and its vote took at least the floor's number of ballots since
-- its last release, so no published change carries fewer answers than the
-- floor and none can be pinned on one ballot by its time.
--
-- The dimension table lives in the app (@sync/civic, breakdown.ts), so a new
-- dimension needs no migration. This schema checks only the shape: slugs.

-- ---------------------------------------------------------------------------
-- The floor
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.breakdown_release_floor()
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $function$
  SELECT 11
$function$;

COMMENT ON FUNCTION public.breakdown_release_floor() IS
  'The smallest count a breakdown cell is released with, and the smallest change one release makes to it: 11, so no published count runs from 1 to 10 (the cell-size rule of the US federal health data standard, CMS; stricter than suppression below 10). A constraint and an index read it, and PostgreSQL does not recheck them when a function changes: raising it needs a migration that rechecks both.';

-- One rule for what a dimension and a value may look like, read by the
-- cells' constraints and by cast_vote's check of a cohort alike.
CREATE OR REPLACE FUNCTION public.breakdown_dimension_is_valid(p_dimension TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $function$
  SELECT p_dimension ~ '^[a-z][a-z_]{0,31}$'
$function$;

CREATE OR REPLACE FUNCTION public.breakdown_value_is_valid(p_value TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $function$
  SELECT p_value ~ '^[a-z0-9][a-z0-9_]{0,31}$'
$function$;

-- A cohort is a flat JSON object of slugs, as the app's dimension table writes
-- it. JSON null, an array, a nested or non-string value, or a key or value
-- that is not a slug is not one.
CREATE OR REPLACE FUNCTION public.breakdown_cohort_is_valid(p_cohort JSONB)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $function$
  SELECT jsonb_typeof(p_cohort) = 'object'
     AND NOT EXISTS (
       SELECT 1
         FROM jsonb_each(p_cohort) AS e
        WHERE jsonb_typeof(e.value) <> 'string'
           OR NOT public.breakdown_dimension_is_valid(e.key)
           OR NOT public.breakdown_value_is_valid(e.value #>> '{}')
     )
$function$;

-- ---------------------------------------------------------------------------
-- What a resident declared, and the consent to count it
-- ---------------------------------------------------------------------------

CREATE TABLE public.voter_profiles (
  user_id         UUID PRIMARY KEY REFERENCES public.users (id) ON DELETE CASCADE,
  -- The declared answers, by dimension; validated by the API against the
  -- app's dimension table. "Prefer not to say" is no key.
  answers         JSONB NOT NULL DEFAULT '{}'::jsonb
                    CHECK (jsonb_typeof(answers) = 'object'),
  -- §11 consent: separate from the account's terms, active and recorded.
  consent_version TEXT NOT NULL CHECK (btrim(consent_version) <> ''),
  consent_at      TIMESTAMPTZ NOT NULL,
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.voter_profiles IS
  'One row per resident who consented to be counted in vote breakdowns (docs/LIVE_TALLY.md §4.2): the declared answers and the consent. Special-sensitivity information (PPL Amendment 13, Data Security Regulations medium level). Read by its owner; written only through the API with the service role; erased with the account or on request. Never joined to a ballot: a ballot carries its cohort into vote_breakdown_cells as counters.';

ALTER TABLE public.voter_profiles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.voter_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.voter_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.voter_profiles TO service_role;

CREATE POLICY "Residents read their own voter profile"
  ON public.voter_profiles
  FOR SELECT
  TO authenticated
  USING (user_id = public.user_id());

-- ---------------------------------------------------------------------------
-- The counters
-- ---------------------------------------------------------------------------

CREATE TABLE public.vote_breakdown_cells (
  vote_id   UUID NOT NULL,
  option_id UUID NOT NULL,
  dimension TEXT NOT NULL CHECK (public.breakdown_dimension_is_valid(dimension)),
  value     TEXT NOT NULL CHECK (public.breakdown_value_is_valid(value)),
  -- Answers not yet released. Never read outside this schema.
  pending   INTEGER NOT NULL DEFAULT 0 CHECK (pending >= 0),
  -- The public count: zero, or at least the floor.
  released  INTEGER NOT NULL DEFAULT 0
              CHECK (released = 0 OR released >= public.breakdown_release_floor()),
  PRIMARY KEY (vote_id, dimension, value, option_id),
  -- An option is counted only inside its own vote, as a ballot is.
  FOREIGN KEY (option_id, vote_id)
    REFERENCES public.vote_options (id, vote_id)
    ON DELETE CASCADE
);

COMMENT ON TABLE public.vote_breakdown_cells IS
  'A vote''s breakdowns as counters (docs/LIVE_TALLY.md §4.3): per vote, dimension, value and chosen option, the answers pending release and the answers released. No row per ballot exists. cast_vote adds to pending; only release_vote_breakdowns moves pending into released, in steps of at least breakdown_release_floor(). Read outside this schema only through vote_breakdown_reading, which returns released counts alone.';

-- The composite key's referencing side, for the cascades from vote_options.
CREATE INDEX vote_breakdown_cells_option
  ON public.vote_breakdown_cells (option_id, vote_id);

-- What the release job looks for.
CREATE INDEX vote_breakdown_cells_releasable
  ON public.vote_breakdown_cells (vote_id)
  WHERE pending >= public.breakdown_release_floor();

ALTER TABLE public.vote_breakdown_cells ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.vote_breakdown_cells FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vote_breakdown_cells TO service_role;

-- Each vote's last release: how many ballots it held then. Private, like the
-- pending counts: its time and its count would date the answers it released.
CREATE TABLE public.vote_breakdown_releases (
  vote_id            UUID PRIMARY KEY REFERENCES public.votes (id) ON DELETE CASCADE,
  ballots_at_release INTEGER NOT NULL CHECK (ballots_at_release >= 0),
  released_at        TIMESTAMPTZ NOT NULL
);

COMMENT ON TABLE public.vote_breakdown_releases IS
  'Each vote''s last breakdown release: its participant_count at the time. The release job releases again only after at least breakdown_release_floor() more ballots. participant_count is treated as monotonic here: nothing in this schema lowers it, and a repair that did would have to move this watermark with it.';

ALTER TABLE public.vote_breakdown_releases ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.vote_breakdown_releases FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.vote_breakdown_releases TO service_role;

-- None of the three reaches Realtime. vote_options is in the supabase_realtime
-- publication for the live tally (20260728000003); a cell's key alone names a
-- group, so no breakdown table may follow it there.

-- ---------------------------------------------------------------------------
-- The cast, carrying its cohort
-- ---------------------------------------------------------------------------
--
-- 20260904000002's cast_vote, with one argument more. The 4-argument function
-- is replaced, not overloaded: with a defaulted fifth argument, both would
-- answer a 4-argument call and the call would be ambiguous.
--
-- New SQLSTATE:
--
--   TV005  the cohort is malformed
--
-- It is raised before the ballot is touched. The app's castVote then casts
-- again with no cohort, so a fault in the breakdown never costs a resident
-- their ballot, and a malformed cohort never reaches a cell's constraint
-- under another code.

DROP FUNCTION IF EXISTS public.cast_vote(UUID, UUID, UUID, UUID);

CREATE FUNCTION public.cast_vote(
  p_user_id    UUID,
  p_vote_id    UUID,
  p_option_id  UUID,
  p_payment_id UUID  DEFAULT NULL,
  p_cohort     JSONB DEFAULT NULL
)
RETURNS TABLE (
  out_outcome           TEXT,
  out_ballot_id         UUID,
  out_option_id         UUID,
  out_option_votes      INTEGER,
  out_participant_count INTEGER,
  out_created_at        TIMESTAMPTZ
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_status     public.vote_status;
  v_end_date   TIMESTAMPTZ;
  v_ballot_id  UUID;
BEGIN
  -- SQL NULL is no cohort. Anything else must be one.
  IF p_cohort IS NOT NULL AND NOT public.breakdown_cohort_is_valid(p_cohort) THEN
    RAISE EXCEPTION 'the cohort for vote % is malformed', p_vote_id
      USING ERRCODE = 'TV005';
  END IF;

  -- FOR UPDATE, so that a vote being closed and a ballot being cast cannot
  -- interleave (20260904000002). The breakdown's release takes the same lock,
  -- so a release never reads a vote's cells halfway through a cast.
  SELECT v.status, v.end_date
    INTO v_status, v_end_date
    FROM public.votes v
   WHERE v.id = p_vote_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'vote % does not exist', p_vote_id USING ERRCODE = 'TV001';
  END IF;

  -- clock_timestamp(), read after the lock's wait (20260904000002).
  IF v_status = 'ended' OR v_end_date < clock_timestamp() THEN
    RAISE EXCEPTION 'vote % has ended', p_vote_id
      USING ERRCODE = 'TV002';
  END IF;

  IF v_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'vote % is not open yet', p_vote_id
      USING ERRCODE = 'TV004';
  END IF;

  PERFORM 1
     FROM public.vote_options o
    WHERE o.id = p_option_id
      AND o.vote_id = p_vote_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'option % does not belong to vote %', p_option_id, p_vote_id
      USING ERRCODE = 'TV003';
  END IF;

  INSERT INTO public.user_votes (user_id, vote_id, option_id, payment_id)
       VALUES (p_user_id, p_vote_id, p_option_id, p_payment_id)
  ON CONFLICT (user_id, vote_id) DO NOTHING
    RETURNING id INTO v_ballot_id;

  IF v_ballot_id IS NOT NULL THEN
    UPDATE public.vote_options o
       SET votes = o.votes + 1
     WHERE o.id = p_option_id;

    UPDATE public.votes v
       SET participant_count = v.participant_count + 1,
           updated_at = now()
     WHERE v.id = p_vote_id;

    -- One pending answer in each of the cohort's cells, only for a new
    -- ballot: a replay, whatever cohort it carries, moves nothing. Nothing is
    -- released here; releases run on their own schedule.
    INSERT INTO public.vote_breakdown_cells AS c
                (vote_id, option_id, dimension, value, pending)
         SELECT p_vote_id, p_option_id, e.key, e.value #>> '{}', 1
           FROM jsonb_each(coalesce(p_cohort, '{}'::jsonb)) AS e
    ON CONFLICT (vote_id, dimension, value, option_id)
      DO UPDATE SET pending = c.pending + 1;
  END IF;

  RETURN QUERY
    SELECT CASE WHEN v_ballot_id IS NOT NULL THEN 'cast' ELSE 'already_voted' END,
           uv.id,
           uv.option_id,
           o.votes,
           v.participant_count,
           uv.created_at
      FROM public.user_votes uv
      JOIN public.vote_options o ON o.id = uv.option_id
      JOIN public.votes v        ON v.id = uv.vote_id
     WHERE uv.user_id = p_user_id
       AND uv.vote_id = p_vote_id;
END;
$$;

COMMENT ON FUNCTION public.cast_vote(UUID, UUID, UUID, UUID, JSONB) IS
  'The only supported way to record a ballot. Validates the vote is open and '
  'the option belongs to it, inserts the ballot idempotently, and moves both '
  'counters in the same transaction; for a new ballot, adds one pending answer '
  'to each cell of its cohort (docs/LIVE_TALLY.md §4.3). A malformed cohort is '
  'refused before anything is written (TV005). Returns outcome ''cast'' or '
  '''already_voted''. Service-role only.';

REVOKE ALL ON FUNCTION public.cast_vote(UUID, UUID, UUID, UUID, JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cast_vote(UUID, UUID, UUID, UUID, JSONB)
  TO service_role;

-- ---------------------------------------------------------------------------
-- The release
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.release_vote_breakdowns(p_batch INTEGER DEFAULT 100)
RETURNS TABLE (votes_released INTEGER, cells_released INTEGER)
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_floor     CONSTANT INTEGER := public.breakdown_release_floor();
  v_votes     INTEGER := 0;
  v_cells     INTEGER := 0;
  v_ballots   INTEGER;
  v_watermark INTEGER;
  v_moved     INTEGER;
  r           RECORD;
BEGIN
  -- Candidates: votes due a release, in a fixed order and a bounded batch,
  -- each locked as cast_vote locks it. Only due votes are selected, so a
  -- batch never fills with votes that would be passed over while due ones
  -- wait. A vote a cast is holding is skipped, never waited on: a later run
  -- picks it up, and no cast waits on a release past its deadline. The batch
  -- bounds how many votes one run holds until it commits.
  FOR r IN
    SELECT v.id
      FROM public.votes v
     WHERE EXISTS (
             SELECT 1
               FROM public.vote_breakdown_cells c
              WHERE c.vote_id = v.id
                AND c.pending >= v_floor
           )
       AND v.participant_count - coalesce((
             SELECT rel.ballots_at_release
               FROM public.vote_breakdown_releases rel
              WHERE rel.vote_id = v.id
           ), 0) >= v_floor
     ORDER BY v.id
     LIMIT p_batch
       FOR UPDATE OF v SKIP LOCKED
  LOOP
    -- Read again under the lock: the selection was a hint.
    SELECT v.participant_count INTO v_ballots
      FROM public.votes v
     WHERE v.id = r.id;

    SELECT coalesce(max(rel.ballots_at_release), 0) INTO v_watermark
      FROM public.vote_breakdown_releases rel
     WHERE rel.vote_id = r.id;

    -- Not before the floor's number of ballots since the last release.
    CONTINUE WHEN v_ballots - v_watermark < v_floor;

    UPDATE public.vote_breakdown_cells c
       SET released = c.released + c.pending,
           pending  = 0
     WHERE c.vote_id = r.id
       AND c.pending >= v_floor;

    GET DIAGNOSTICS v_moved = ROW_COUNT;

    -- The watermark moves only with a release.
    CONTINUE WHEN v_moved = 0;

    INSERT INTO public.vote_breakdown_releases (vote_id, ballots_at_release, released_at)
         VALUES (r.id, v_ballots, now())
    ON CONFLICT (vote_id) DO UPDATE
       SET ballots_at_release = EXCLUDED.ballots_at_release,
           released_at        = EXCLUDED.released_at;

    v_votes := v_votes + 1;
    v_cells := v_cells + v_moved;
  END LOOP;

  RETURN QUERY SELECT v_votes, v_cells;
END;
$function$;

COMMENT ON FUNCTION public.release_vote_breakdowns(INTEGER) IS
  'Releases breakdown cells (docs/LIVE_TALLY.md §4.3): in each vote with at least breakdown_release_floor() ballots since its last release, every cell with at least the floor pending moves its whole pending count into its released count. Never on a ballot: scheduled by pg_cron. Votes a cast is holding are skipped for a later run. Idempotent: a run with nothing due reports (0,0). Service-role only.';

REVOKE ALL ON FUNCTION public.release_vote_breakdowns(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_vote_breakdowns(INTEGER) TO service_role;

-- ---------------------------------------------------------------------------
-- The read
-- ---------------------------------------------------------------------------
--
-- One statement, so the ballots and the released counts come from one
-- snapshot. Released counts only: pending never leaves this schema. Whether
-- the vote may be printed at all (its status, a takedown) is the app's rule,
-- checked before this is called; the suppression of a row's split is the
-- app's too, applied on the server before anything is sent.

CREATE OR REPLACE FUNCTION public.vote_breakdown_reading(p_vote_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
  SELECT jsonb_build_object(
           'floor',   public.breakdown_release_floor(),
           'ballots', v.participant_count,
           'cells',   coalesce((
             SELECT jsonb_agg(
                      jsonb_build_object(
                        'dimension', c.dimension,
                        'value',     c.value,
                        'optionId',  c.option_id,
                        'released',  c.released
                      )
                      ORDER BY c.dimension, c.value, c.option_id
                    )
               FROM public.vote_breakdown_cells c
              WHERE c.vote_id = v.id
                AND c.released > 0
           ), '[]'::jsonb)
         )
    FROM public.votes v
   WHERE v.id = p_vote_id
$function$;

COMMENT ON FUNCTION public.vote_breakdown_reading(UUID) IS
  'A vote''s breakdown as released (docs/LIVE_TALLY.md §4.4): the floor, the vote''s ballots and every cell with a released count, from one snapshot. Never a pending count. NULL for no such vote. Service-role only: the server suppresses withheld rows before anything is sent.';

REVOKE ALL ON FUNCTION public.vote_breakdown_reading(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vote_breakdown_reading(UUID) TO service_role;

-- ---------------------------------------------------------------------------
-- Who runs the release
-- ---------------------------------------------------------------------------
--
-- Its own pg_cron job, on the lifecycle's five-minute cadence
-- (20260902000002). Not folded into sync_vote_lifecycle or its job's
-- command: a release that fails must not roll back the lifecycle's
-- transitions, and reopen_closed_votes calls the lifecycle synchronously.
-- Conditional on pg_cron as the lifecycle's is, and as loud when skipped.
DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    RAISE NOTICE
      'pg_cron unavailable - release_vote_breakdowns() installed but NOT scheduled. Schedule it wherever this database really runs.';
    RETURN;
  END IF;

  EXECUTE 'CREATE EXTENSION IF NOT EXISTS pg_cron';
  EXECUTE $sql$
    SELECT cron.unschedule('vote-breakdown-release')
     WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'vote-breakdown-release')
  $sql$;
  EXECUTE $sql$
    SELECT cron.schedule(
      'vote-breakdown-release',
      '*/5 * * * *',
      'SELECT public.release_vote_breakdowns()'
    )
  $sql$;
END
$do$;
