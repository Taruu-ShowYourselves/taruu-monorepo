-- L3 (docs/LIVE_TALLY.md §8): a vote's breakdowns are counters that release
-- in batches of at least the floor, never on a ballot, and never leave the
-- schema while pending.
--
-- What breaks if this fails: a released count of 1 to 10, or a published
-- change of one answer, which reads one resident's ballot off a moving row;
-- a cast that releases, so a release can be pinned on that cast by its time;
-- a replay or a refused cast that moves a counter; a malformed cohort that
-- costs a ballot or lands in a cell; a pending count readable by anyone; or
-- a breakdown table that reaches Realtime, where a cell's key alone names a
-- group.
--
-- WHAT THIS FILE CANNOT REACH
--
-- It runs in one session and one transaction, as every file here does
-- (scripts/db-test.sh), so a cast and a release never overlap. The guarantee
-- that they cannot interleave is the lock both take on the vote's row (FOR
-- UPDATE in cast_vote, FOR UPDATE ... SKIP LOCKED in the release), reviewed
-- rather than executed here.
--
-- `scripts/db-test.sh` drives this in CI. It wraps itself in BEGIN/ROLLBACK
-- and leaves no rows behind.

BEGIN;

DO $test$
DECLARE
  v_floor   CONSTANT INTEGER := public.breakdown_release_floor();
  v_creator UUID := gen_random_uuid();
  v_vote    UUID := gen_random_uuid();
  v_closed  UUID := gen_random_uuid();
  v_opt_a   UUID := gen_random_uuid();
  v_opt_b   UUID := gen_random_uuid();
  v_opt_cl  UUID := gen_random_uuid();
  v_users   UUID[];
  v_bad     JSONB;
  v_reading JSONB;
  r         RECORD;
  n         INTEGER;
  i         INTEGER;

BEGIN
  -- ── fixtures ──────────────────────────────────────────────────────────────
  INSERT INTO public.municipalities (code, name_he, slug_he)
       VALUES ('test-muni', 'רשות בדיקה', 'test-muni')
  ON CONFLICT (code) DO NOTHING;

  SELECT array_agg(gen_random_uuid()) INTO v_users FROM generate_series(1, 50);

  INSERT INTO public.users (id, email, municipality_id)
       VALUES (v_creator, 'creator@example.test', 'test-muni');
  INSERT INTO public.users (id, email, municipality_id)
       SELECT u, u::text || '@example.test', 'test-muni' FROM unnest(v_users) AS u;

  INSERT INTO public.votes (id, creator_id, title, description, municipality_id,
                            status, end_date, participant_count)
       VALUES (v_vote,   v_creator, 'open',   'd', 'test-muni', 'active',
               now() + interval '1 day', 0),
              (v_closed, v_creator, 'closed', 'd', 'test-muni', 'ended',
               now() - interval '1 day', 0);

  INSERT INTO public.vote_options (id, vote_id, text)
       VALUES (v_opt_a,  v_vote,   'בעד'),
              (v_opt_b,  v_vote,   'נגד'),
              (v_opt_cl, v_closed, 'בעד');

  IF v_floor <> 11 THEN
    RAISE EXCEPTION 'the floor is %, the spec says 11', v_floor;
  END IF;

  -- ── a cast adds one pending answer to each of its cohort's cells ──────────
  PERFORM public.cast_vote(v_users[1], v_vote, v_opt_a, NULL,
                           '{"gender": "woman", "age": "25_34"}');

  SELECT count(*) INTO n FROM public.vote_breakdown_cells WHERE vote_id = v_vote;
  IF n <> 2 THEN
    RAISE EXCEPTION 'a cohort of two wrote % cells', n;
  END IF;
  IF EXISTS (SELECT 1 FROM public.vote_breakdown_cells
              WHERE vote_id = v_vote AND (pending <> 1 OR released <> 0 OR option_id <> v_opt_a)) THEN
    RAISE EXCEPTION 'a cast wrote something other than one pending answer for its option';
  END IF;

  -- ── a replay moves nothing, whatever cohort it carries ────────────────────
  PERFORM public.cast_vote(v_users[1], v_vote, v_opt_b, NULL,
                           '{"gender": "man", "camp": "left"}');

  IF EXISTS (SELECT 1 FROM public.vote_breakdown_cells
              WHERE vote_id = v_vote AND (pending <> 1 OR dimension = 'camp' OR value = 'man')) THEN
    RAISE EXCEPTION 'a replayed cast moved a breakdown counter';
  END IF;

  -- ── no cohort: the ballot, and no cell ────────────────────────────────────
  PERFORM public.cast_vote(v_users[2], v_vote, v_opt_a);

  SELECT count(*) INTO n FROM public.vote_breakdown_cells WHERE vote_id = v_vote;
  IF n <> 2 OR (SELECT participant_count FROM public.votes WHERE id = v_vote) <> 2 THEN
    RAISE EXCEPTION 'a cast with no cohort wrote a cell, or lost its ballot';
  END IF;

  -- ── a malformed cohort is refused before anything is written ──────────────
  FOREACH v_bad IN ARRAY ARRAY[
    'null', '[]', '"woman"', '{"gender": 1}', '{"gender": {"is": "woman"}}',
    '{"Gender": "woman"}', '{"gender": "Woman"}', '{"gender": "wo man"}',
    '{"gender": ""}', '{"": "woman"}'
  ]::JSONB[] LOOP
    BEGIN
      PERFORM public.cast_vote(v_users[3], v_vote, v_opt_a, NULL, v_bad);
      RAISE EXCEPTION 'the cohort % was accepted', v_bad;
    EXCEPTION WHEN SQLSTATE 'TV005' THEN
      NULL;
    END;
  END LOOP;

  IF EXISTS (SELECT 1 FROM public.user_votes WHERE user_id = v_users[3])
     OR (SELECT participant_count FROM public.votes WHERE id = v_vote) <> 2 THEN
    RAISE EXCEPTION 'a refused cohort left a ballot behind';
  END IF;

  -- ── a refused cast writes no cell ─────────────────────────────────────────
  BEGIN
    PERFORM public.cast_vote(v_users[3], v_closed, v_opt_cl, NULL, '{"gender": "woman"}');
    RAISE EXCEPTION 'a closed vote took a ballot';
  EXCEPTION WHEN SQLSTATE 'TV002' THEN
    NULL;
  END;
  BEGIN
    PERFORM public.cast_vote(v_users[3], v_vote, v_opt_cl, NULL, '{"gender": "woman"}');
    RAISE EXCEPTION 'an option of another vote took a ballot';
  EXCEPTION WHEN SQLSTATE 'TV003' THEN
    NULL;
  END;

  IF EXISTS (SELECT 1 FROM public.vote_breakdown_cells WHERE vote_id = v_closed)
     OR (SELECT count(*) FROM public.vote_breakdown_cells WHERE vote_id = v_vote) <> 2 THEN
    RAISE EXCEPTION 'a refused cast wrote a cell';
  END IF;

  -- ── no cast releases, even a cell at the floor ────────────────────────────
  -- Women for A: one so far. Nine more make ten.
  FOR i IN 4..12 LOOP
    PERFORM public.cast_vote(v_users[i], v_vote, v_opt_a, NULL, '{"gender": "woman"}');
  END LOOP;

  SELECT * INTO r FROM public.release_vote_breakdowns();
  IF r.votes_released <> 0 OR r.cells_released <> 0
     OR EXISTS (SELECT 1 FROM public.vote_breakdown_releases WHERE vote_id = v_vote) THEN
    RAISE EXCEPTION 'a cell of % pending released', v_floor - 1;
  END IF;

  -- The eleventh: the cell is at the floor, and still nothing is released.
  PERFORM public.cast_vote(v_users[13], v_vote, v_opt_a, NULL, '{"gender": "woman"}');

  IF EXISTS (SELECT 1 FROM public.vote_breakdown_cells WHERE vote_id = v_vote AND released <> 0) THEN
    RAISE EXCEPTION 'a cast released a cell';
  END IF;

  -- ── the release takes a cell's whole pending count, once ──────────────────
  SELECT * INTO r FROM public.release_vote_breakdowns();
  IF r.votes_released <> 1 OR r.cells_released <> 1 THEN
    RAISE EXCEPTION 'the release reported (%, %), not (1, 1)', r.votes_released, r.cells_released;
  END IF;
  IF (SELECT released FROM public.vote_breakdown_cells
       WHERE vote_id = v_vote AND dimension = 'gender' AND value = 'woman' AND option_id = v_opt_a) <> v_floor
     OR (SELECT pending FROM public.vote_breakdown_cells
          WHERE vote_id = v_vote AND dimension = 'gender' AND value = 'woman' AND option_id = v_opt_a) <> 0 THEN
    RAISE EXCEPTION 'the release did not move the whole pending count';
  END IF;
  IF (SELECT pending FROM public.vote_breakdown_cells
       WHERE vote_id = v_vote AND dimension = 'age') <> 1 THEN
    RAISE EXCEPTION 'a cell below the floor moved';
  END IF;
  IF (SELECT ballots_at_release FROM public.vote_breakdown_releases WHERE vote_id = v_vote) <> 12 THEN
    RAISE EXCEPTION 'the watermark is not the ballots at the release';
  END IF;

  -- Nothing due: nothing moves, and the watermark stays.
  SELECT * INTO r FROM public.release_vote_breakdowns();
  IF r.votes_released <> 0 OR r.cells_released <> 0
     OR (SELECT ballots_at_release FROM public.vote_breakdown_releases WHERE vote_id = v_vote) <> 12 THEN
    RAISE EXCEPTION 'a run with nothing due moved something';
  END IF;

  -- ── a full cell waits for the floor's number of new ballots in its vote ───
  -- Ten for the left on B: below the floor, carried past the next release.
  FOR i IN 14..23 LOOP
    PERFORM public.cast_vote(v_users[i], v_vote, v_opt_b, NULL, '{"camp": "left"}');
  END LOOP;
  -- Eleven men on A: due (33 ballots, 21 since the watermark).
  FOR i IN 24..34 LOOP
    PERFORM public.cast_vote(v_users[i], v_vote, v_opt_a, NULL, '{"gender": "man"}');
  END LOOP;

  SELECT * INTO r FROM public.release_vote_breakdowns();
  IF r.cells_released <> 1
     OR (SELECT pending FROM public.vote_breakdown_cells WHERE vote_id = v_vote AND value = 'left') <> v_floor - 1 THEN
    RAISE EXCEPTION 'the second release moved the wrong cells';
  END IF;

  -- One more for the left: the cell is full, one ballot since the release.
  PERFORM public.cast_vote(v_users[35], v_vote, v_opt_b, NULL, '{"camp": "left"}');

  SELECT * INTO r FROM public.release_vote_breakdowns();
  IF r.cells_released <> 0
     OR (SELECT released FROM public.vote_breakdown_cells WHERE vote_id = v_vote AND value = 'left') <> 0 THEN
    RAISE EXCEPTION 'a cell released one ballot after its vote''s last release';
  END IF;

  -- Ten ballots with no cohort: eleven since the release, and the cell goes.
  FOR i IN 36..45 LOOP
    PERFORM public.cast_vote(v_users[i], v_vote, v_opt_a);
  END LOOP;

  SELECT * INTO r FROM public.release_vote_breakdowns();
  IF r.cells_released <> 1
     OR (SELECT released FROM public.vote_breakdown_cells WHERE vote_id = v_vote AND value = 'left') <> v_floor
     OR (SELECT ballots_at_release FROM public.vote_breakdown_releases WHERE vote_id = v_vote) <> 44 THEN
    RAISE EXCEPTION 'a due cell did not release once its vote was due';
  END IF;

  -- ── a released count is zero or at least the floor, whoever writes it ─────
  BEGIN
    UPDATE public.vote_breakdown_cells
       SET released = v_floor - 1
     WHERE vote_id = v_vote AND value = 'left';
    RAISE EXCEPTION 'a released count of % was stored', v_floor - 1;
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- ── the read: released counts only, from one snapshot ─────────────────────
  v_reading := public.vote_breakdown_reading(v_vote);

  IF (v_reading ->> 'floor')::INTEGER <> v_floor
     OR (v_reading ->> 'ballots')::INTEGER <> (SELECT participant_count FROM public.votes WHERE id = v_vote) THEN
    RAISE EXCEPTION 'the read printed the wrong floor or ballots: %', v_reading;
  END IF;

  SELECT count(*) INTO n FROM jsonb_array_elements(v_reading -> 'cells') AS c
   WHERE (c ->> 'released')::INTEGER < v_floor OR c ? 'pending';
  IF n <> 0 OR jsonb_array_length(v_reading -> 'cells') <> 3 THEN
    RAISE EXCEPTION 'the read carried a pending or unreleased cell: %', v_reading;
  END IF;

  IF public.vote_breakdown_reading(gen_random_uuid()) IS NOT NULL THEN
    RAISE EXCEPTION 'the read printed a vote that does not exist';
  END IF;
END;
$test$;

-- ── who can reach what ───────────────────────────────────────────────────────
DO $test$
DECLARE
  t    TEXT;
  priv TEXT;
  fn   TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.vote_breakdown_cells', 'public.vote_breakdown_releases'] LOOP
    FOREACH priv IN ARRAY ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE'] LOOP
      IF has_table_privilege('anon', t, priv) OR has_table_privilege('authenticated', t, priv) THEN
        RAISE EXCEPTION '% holds % on %', 'anon or authenticated', priv, t;
      END IF;
    END LOOP;
  END LOOP;

  IF has_table_privilege('anon', 'public.voter_profiles', 'SELECT') THEN
    RAISE EXCEPTION 'anon can read voter profiles';
  END IF;
  FOREACH priv IN ARRAY ARRAY['INSERT', 'UPDATE', 'DELETE'] LOOP
    IF has_table_privilege('authenticated', 'public.voter_profiles', priv) THEN
      RAISE EXCEPTION 'a resident can % a voter profile without the API', priv;
    END IF;
  END LOOP;

  IF EXISTS (SELECT 1 FROM pg_class
              WHERE oid IN ('public.voter_profiles'::regclass,
                            'public.vote_breakdown_cells'::regclass,
                            'public.vote_breakdown_releases'::regclass)
                AND NOT relrowsecurity) THEN
    RAISE EXCEPTION 'a breakdown table has no row-level security';
  END IF;

  FOREACH fn IN ARRAY ARRAY[
    'public.cast_vote(uuid,uuid,uuid,uuid,jsonb)',
    'public.release_vote_breakdowns(integer)',
    'public.vote_breakdown_reading(uuid)'
  ] LOOP
    IF has_function_privilege('anon', fn, 'EXECUTE')
       OR has_function_privilege('authenticated', fn, 'EXECUTE') THEN
      RAISE EXCEPTION '% is reachable by anon or authenticated', fn;
    END IF;
    IF NOT has_function_privilege('service_role', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'service_role cannot execute %', fn;
    END IF;
  END LOOP;

  -- Replaced, not overloaded: a 4-argument call must have one meaning.
  IF to_regprocedure('public.cast_vote(uuid,uuid,uuid,uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'the 4-argument cast_vote is still defined';
  END IF;

  -- Not in any publication, so not in Realtime: a cell's key names a group.
  IF EXISTS (SELECT 1 FROM pg_publication_tables
              WHERE schemaname = 'public'
                AND tablename IN ('voter_profiles', 'vote_breakdown_cells',
                                  'vote_breakdown_releases')) THEN
    RAISE EXCEPTION 'a breakdown table is published';
  END IF;
END;
$test$;

-- ── a resident reads their own profile, and no one else's ───────────────────
INSERT INTO public.municipalities (code, name_he, slug_he)
     VALUES ('test-muni', 'רשות בדיקה', 'test-muni')
ON CONFLICT (code) DO NOTHING;
INSERT INTO public.users (id, email, municipality_id)
     VALUES ('00000000-0000-4000-8000-0000000000a1', 'reader@example.test', 'test-muni'),
            ('00000000-0000-4000-8000-0000000000a2', 'neighbour@example.test', 'test-muni');
INSERT INTO public.voter_profiles (user_id, answers, consent_version, consent_at)
     VALUES ('00000000-0000-4000-8000-0000000000a1', '{"gender": "woman"}', 'v1', now()),
            ('00000000-0000-4000-8000-0000000000a2', '{"camp": "left"}', 'v1', now());

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub": "00000000-0000-4000-8000-0000000000a1"}', true);

DO $test$
BEGIN
  IF (SELECT count(*) FROM public.voter_profiles) <> 1
     OR (SELECT user_id FROM public.voter_profiles) <> '00000000-0000-4000-8000-0000000000a1' THEN
    RAISE EXCEPTION 'a resident read a profile that is not theirs';
  END IF;
END;
$test$;

RESET ROLE;

ROLLBACK;
