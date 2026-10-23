-- L11 (docs/LIVE_TALLY.md §8): the breakdown questions' writes. A save lands
-- only at the revision its page read and replaces the answers; a withdrawal
-- always lands, erases the row and moves the revision on, so no save read or
-- sent before it brings the row back.
--
-- What breaks if this fails: a save from a page that read before a
-- withdrawal restores a consent the resident withdrew; a stale page writes
-- over a newer save; a save merges into the answers instead of replacing
-- them; a withdrawal is refused; or a resident, or anyone signed in, can
-- call the writes or read the revisions.
--
-- WHAT THIS FILE CANNOT REACH
--
-- It runs in one session and one transaction, so two writes never overlap.
-- That they cannot interleave is the advisory lock both take per resident
-- (voter_profile_lock), reviewed rather than executed here.

BEGIN;

DO $test$
DECLARE
  v_user    UUID := gen_random_uuid();
  v_other   UUID := gen_random_uuid();
  v_rev     BIGINT;
  v_answers JSONB;
BEGIN
  INSERT INTO public.municipalities (code, name_he, slug_he)
       VALUES ('test-muni', 'רשות בדיקה', 'test-muni')
  ON CONFLICT (code) DO NOTHING;
  INSERT INTO public.users (id, email, municipality_id)
       VALUES (v_user, 'resident@example.test', 'test-muni'),
              (v_other, 'neighbour@example.test', 'test-muni');

  -- A first save, from a page that read no revision.
  SELECT saved_revision INTO v_rev
    FROM public.save_voter_profile(v_user, '{"gender": "woman", "camp": "left"}', 'v1', 0);
  IF v_rev IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'a first save answered revision %, not 1', v_rev;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.voter_profiles
                  WHERE user_id = v_user AND consent_version = 'v1'
                    AND consent_at = now() AND updated_at = now()) THEN
    RAISE EXCEPTION 'a first save left no row dated now under its version';
  END IF;

  -- A second page that also read revision 0 changes nothing.
  SELECT saved_revision INTO v_rev
    FROM public.save_voter_profile(v_user, '{"religiosity": "secular"}', 'v1', 0);
  IF v_rev IS NOT NULL THEN
    RAISE EXCEPTION 'a save at a stale revision landed, answering %', v_rev;
  END IF;
  SELECT answers INTO v_answers FROM public.voter_profiles WHERE user_id = v_user;
  IF v_answers <> '{"gender": "woman", "camp": "left"}'::jsonb THEN
    RAISE EXCEPTION 'a stale save changed the answers to %', v_answers;
  END IF;

  -- A save at the revision read replaces the answers, never merging.
  SELECT saved_revision INTO v_rev FROM public.save_voter_profile(v_user, '{"camp": "right"}', 'v1', 1);
  SELECT answers INTO v_answers FROM public.voter_profiles WHERE user_id = v_user;
  IF v_rev IS DISTINCT FROM 2 OR v_answers <> '{"camp": "right"}'::jsonb THEN
    RAISE EXCEPTION 'a save answered % and left %, not 2 and only the camp', v_rev, v_answers;
  END IF;

  -- A withdrawal erases the row and moves the revision on.
  v_rev := public.withdraw_voter_profile(v_user);
  IF v_rev IS DISTINCT FROM 3 OR EXISTS (SELECT 1 FROM public.voter_profiles WHERE user_id = v_user) THEN
    RAISE EXCEPTION 'a withdrawal answered % or left the row', v_rev;
  END IF;

  -- Saves read or sent before the withdrawal change nothing: one from a page
  -- that read no row, and one from a page that read the last save.
  IF EXISTS (SELECT 1 FROM public.save_voter_profile(v_user, '{"camp": "left"}', 'v1', 0))
     OR EXISTS (SELECT 1 FROM public.save_voter_profile(v_user, '{"camp": "left"}', 'v1', 2)) THEN
    RAISE EXCEPTION 'a save from before the withdrawal landed';
  END IF;
  IF EXISTS (SELECT 1 FROM public.voter_profiles WHERE user_id = v_user) THEN
    RAISE EXCEPTION 'a save from before the withdrawal brought the row back';
  END IF;

  -- A page that read after the withdrawal gives consent again.
  IF (SELECT saved_revision FROM public.save_voter_profile(v_user, '{}', 'v1', 3)) IS DISTINCT FROM 4
     OR (SELECT saved_at FROM public.save_voter_profile(v_user, '{}', 'v1', 4)) IS DISTINCT FROM now() THEN
    RAISE EXCEPTION 'a save after the withdrawal, at its revision, did not land, or not dated now';
  END IF;

  -- A withdrawal always lands, a row or none.
  IF public.withdraw_voter_profile(v_user) IS DISTINCT FROM 6
     OR public.withdraw_voter_profile(v_user) IS DISTINCT FROM 7 THEN
    RAISE EXCEPTION 'a withdrawal with no row did not move the revision on';
  END IF;

  -- One resident's writes never move another's revision.
  IF EXISTS (SELECT 1 FROM public.voter_profile_revisions WHERE user_id = v_other) THEN
    RAISE EXCEPTION 'a write moved another resident''s revision';
  END IF;

  -- The revision goes with the account.
  DELETE FROM public.users WHERE id = v_user;
  IF EXISTS (SELECT 1 FROM public.voter_profile_revisions WHERE user_id = v_user) THEN
    RAISE EXCEPTION 'an erased account left its revision behind';
  END IF;

  -- Only the service reaches the writes and the revisions.
  IF has_function_privilege('anon', 'public.save_voter_profile(uuid, jsonb, text, bigint)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.save_voter_profile(uuid, jsonb, text, bigint)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.withdraw_voter_profile(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.withdraw_voter_profile(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.voter_profile_lock(uuid)', 'EXECUTE')
     OR has_table_privilege('authenticated', 'public.voter_profile_revisions', 'SELECT')
     OR has_table_privilege('anon', 'public.voter_profile_revisions', 'SELECT') THEN
    RAISE EXCEPTION 'a resident can call the writes or read the revisions';
  END IF;
END;
$test$;

ROLLBACK;
