-- `public.reopen_closed_votes` reopens a topic that closed without an answer,
-- and nothing else (docs/LIVE_TALLY.md §7, acceptance L4).
--
-- Every closed state is a fixture beside its reason to stay closed, so a
-- predicate that widens fails here rather than reopening a decided record in
-- production. A topic is its municipality and title, so the record holds
-- topics under two rows, one fixture for each rule a topic reopens by. The window case needs a past reopening, and `now()` is fixed
-- inside one transaction, so that fixture carries its `reopened_at` in the
-- past instead of waiting for the clock.
--
-- `scripts/db-test.sh` drives this in CI. It wraps itself in BEGIN/ROLLBACK and
-- leaves no rows behind.

BEGIN;

DO $test$
DECLARE
  v_user          UUID := gen_random_uuid();
  v_ended         UUID := gen_random_uuid();
  v_answered      UUID := gen_random_uuid();
  v_erased        UUID := gen_random_uuid();
  v_hidden        UUID := gen_random_uuid();
  v_one_choice    UUID := gen_random_uuid();
  v_failed        UUID := gen_random_uuid();
  v_resolved      UUID := gen_random_uuid();
  v_certified     UUID := gen_random_uuid();
  v_resolving     UUID := gen_random_uuid();
  v_open          UUID := gen_random_uuid();
  v_ended_early   UUID := gen_random_uuid();
  v_stale_active  UUID := gen_random_uuid();
  v_second        UUID := gen_random_uuid();
  v_never_opened  UUID := gen_random_uuid();
  v_answered_opt  UUID := gen_random_uuid();
  v_copy_old      UUID := gen_random_uuid();
  v_copy_new      UUID := gen_random_uuid();
  v_since_old     UUID := gen_random_uuid();
  v_since_new     UUID := gen_random_uuid();
  v_since_opt     UUID := gen_random_uuid();
  v_down_old      UUID := gen_random_uuid();
  v_down_new      UUID := gen_random_uuid();
  v_review_old    UUID := gen_random_uuid();
  v_review_new    UUID := gen_random_uuid();
  v_live_old      UUID := gen_random_uuid();
  v_live_new      UUID := gen_random_uuid();
  r               RECORD;
  n               INTEGER;
  first_opening   TIMESTAMPTZ := now() - interval '20 days';
  raised_first    TIMESTAMPTZ := now() - interval '30 days';
  raised_again    TIMESTAMPTZ := now() - interval '20 days';
  sqlstate_seen   TEXT;
BEGIN
  -- ── fixtures ──────────────────────────────────────────────────────────────
  INSERT INTO public.municipalities (code, name_he, slug_he)
       VALUES ('test-muni', 'רשות בדיקה', 'test-muni')
  ON CONFLICT (code) DO NOTHING;

  INSERT INTO public.users (id, email, municipality_id)
       VALUES (v_user, 'reopen@example.test', 'test-muni');

  -- Each closed topic was given a 14-day window that ran out six days ago.
  INSERT INTO public.votes (id, creator_id, title, description, municipality_id,
                            status, start_date, end_date, participant_count)
       SELECT id, v_user, title, 'd', 'test-muni', status::public.vote_status,
              now() - interval '20 days', now() - interval '6 days', 0
         FROM (VALUES (v_ended,        'ended, unanswered',     'ended'),
                      (v_answered,     'ended, answered',       'ended'),
                      (v_erased,       'ended, voter erased',   'ended'),
                      (v_hidden,       'ended, hidden',         'ended'),
                      (v_one_choice,   'ended, one choice',     'ended'),
                      (v_failed,       'failed, unanswered',    'failed'),
                      (v_resolved,     'resolved, no cert',     'resolved'),
                      (v_certified,    'resolved, certified',   'resolved'),
                      (v_resolving,    'being resolved',        'resolving'),
                      (v_stale_active, 'active past its end',   'active'),
                      (v_never_opened, 'ended, never opened',   'ended'))
              AS f(id, title, status);

  INSERT INTO public.votes (id, creator_id, title, description, municipality_id,
                            status, start_date, end_date, participant_count)
       VALUES (v_open, v_user, 'open', 'd', 'test-muni', 'active',
               now() - interval '1 day', now() + interval '13 days', 0),
              (v_ended_early, v_user, 'ended early', 'd', 'test-muni', 'ended',
               now() - interval '1 day', now() + interval '13 days', 0);

  -- Reopened once already, 30 days ago, for 14 days.
  INSERT INTO public.votes (id, creator_id, title, description, municipality_id,
                            status, start_date, end_date, participant_count, reopened_at)
       VALUES (v_second, v_user, 'reopened before', 'd', 'test-muni', 'ended',
               now() - interval '60 days', now() - interval '16 days', 0,
               now() - interval '30 days');

  UPDATE public.votes SET opened_at = first_opening WHERE id <> v_never_opened;
  UPDATE public.votes SET opened_at = NULL WHERE id = v_never_opened;

  -- One topic under two rows, raised 30 and 20 days ago, so the second is
  -- its latest. ux_votes_live_topic lets them stand together while at most
  -- one of them is live.
  INSERT INTO public.votes (id, creator_id, title, description, municipality_id,
                            status, start_date, end_date, participant_count, created_at)
       SELECT id, v_user, title, 'd', 'test-muni', status::public.vote_status,
              start_date, end_date, 0, created_at
         FROM (VALUES
                 (v_copy_old,   'raised twice',         'ended',
                  now() - interval '20 days', now() - interval '6 days', raised_first),
                 (v_copy_new,   'raised twice',         'ended',
                  now() - interval '20 days', now() - interval '6 days', raised_again),
                 (v_since_old,  'answered since',       'ended',
                  now() - interval '20 days', now() - interval '6 days', raised_first),
                 (v_since_new,  'answered since',       'ended',
                  now() - interval '20 days', now() - interval '6 days', raised_again),
                 (v_down_old,   'taken down since',     'ended',
                  now() - interval '20 days', now() - interval '6 days', raised_first),
                 (v_down_new,   'taken down since',     'ended',
                  now() - interval '20 days', now() - interval '6 days', raised_again),
                 (v_review_old, 'raised again',         'ended',
                  now() - interval '20 days', now() - interval '6 days', raised_first),
                 (v_review_new, 'raised again',         'in_review',
                  now() + interval '1 day',   now() + interval '15 days', raised_again),
                 (v_live_old,   'live under an older',  'active',
                  now() - interval '1 day',   now() + interval '13 days', raised_first),
                 (v_live_new,   'live under an older',  'ended',
                  now() - interval '20 days', now() - interval '6 days', raised_again))
              AS f(id, title, status, start_date, end_date, created_at);

  UPDATE public.votes SET hidden_at = now() WHERE id IN (v_hidden, v_down_new);
  UPDATE public.votes SET resolution_status = 'resolved', resolved_at = now() - interval '5 days'
   WHERE id IN (v_resolved, v_certified);

  INSERT INTO public.vote_options (vote_id, text, votes)
       SELECT id, label, 0
         FROM unnest(ARRAY[v_ended, v_hidden, v_failed, v_resolved, v_certified,
                           v_resolving, v_open, v_ended_early, v_stale_active,
                           v_second, v_never_opened, v_erased, v_copy_old, v_copy_new,
                           v_since_old, v_down_old, v_down_new, v_review_old,
                           v_review_new, v_live_old, v_live_new]) AS id,
              unnest(ARRAY['בעד', 'נגד']) AS label;
  INSERT INTO public.vote_options (vote_id, text, votes)
       VALUES (v_one_choice, 'בעד', 0), (v_one_choice, ' בעד ', 0);
  INSERT INTO public.vote_options (id, vote_id, text, votes)
       VALUES (v_answered_opt, v_answered, 'בעד', 1);
  INSERT INTO public.vote_options (vote_id, text, votes)
       VALUES (v_answered, 'נגד', 0);

  INSERT INTO public.vote_options (id, vote_id, text, votes)
       VALUES (v_since_opt, v_since_new, 'בעד', 1);
  INSERT INTO public.vote_options (vote_id, text, votes)
       VALUES (v_since_new, 'נגד', 0);

  INSERT INTO public.user_votes (user_id, vote_id, option_id)
       VALUES (v_user, v_answered, v_answered_opt),
              (v_user, v_since_new, v_since_opt);
  UPDATE public.votes SET participant_count = 1 WHERE id IN (v_answered, v_since_new);

  -- Answered once, by a voter who then erased their account: the ballot's row
  -- went with it (user_votes cascades from users); the counts remember it.
  UPDATE public.votes SET participant_count = 1 WHERE id = v_erased;
  UPDATE public.vote_options SET votes = 1 WHERE vote_id = v_erased AND text = 'בעד';

  INSERT INTO public.vote_nfts (vote_id, user_id, type)
       VALUES (v_certified, v_user, 'verified_voter');

  -- ── the reopening ─────────────────────────────────────────────────────────
  SELECT * INTO r FROM public.reopen_closed_votes('test: unanswered topics reopen');

  IF r.reopened IS DISTINCT FROM 7
     OR r.kept_with_ballots IS DISTINCT FROM 3
     OR r.kept_as_copies IS DISTINCT FROM 3 THEN
    RAISE EXCEPTION 'reopened %, kept % with ballots and % as copies, expected 7, 3 and 3',
      r.reopened, r.kept_with_ballots, r.kept_as_copies;
  END IF;

  -- Reopened: open, for the window they were given, counted from now. A topic
  -- under two rows reopens under its latest.
  SELECT count(*) INTO n
    FROM public.votes
   WHERE id IN (v_ended, v_failed, v_resolved, v_stale_active, v_second, v_never_opened,
                v_copy_new)
     AND status = 'active'
     AND end_date = now() + interval '14 days'
     AND reopened_at = now()
     AND resolution_status IS NULL
     AND resolved_at IS NULL;
  IF n <> 7 THEN
    RAISE EXCEPTION '% of 7 reopened topics are open for their 14-day window from now', n;
  END IF;

  -- Left alone: each keeps the status it had. Of a topic under two rows: the
  -- earlier row of one that reopened; both rows of one whose latest was
  -- answered or taken down; the closed row of one raised again since, or live
  -- under an older row.
  SELECT count(*) INTO n
    FROM public.votes
   WHERE reopened_at IS NULL
     AND ((id = v_answered      AND status = 'ended')
       OR (id = v_erased        AND status = 'ended')
       OR (id = v_hidden        AND status = 'ended')
       OR (id = v_one_choice    AND status = 'ended')
       OR (id = v_certified     AND status = 'resolved')
       OR (id = v_resolving     AND status = 'resolving')
       OR (id = v_open          AND status = 'active' AND end_date = now() + interval '13 days')
       OR (id = v_ended_early   AND status = 'ended')
       OR (id = v_copy_old      AND status = 'ended')
       OR (id = v_since_old     AND status = 'ended')
       OR (id = v_since_new     AND status = 'ended')
       OR (id = v_down_old      AND status = 'ended')
       OR (id = v_down_new      AND status = 'ended')
       OR (id = v_review_old    AND status = 'ended')
       OR (id = v_review_new    AND status = 'in_review')
       OR (id = v_live_old      AND status = 'active' AND end_date = now() + interval '13 days')
       OR (id = v_live_new      AND status = 'ended'));
  IF n <> 17 THEN
    RAISE EXCEPTION 'only % of 17 rows that must stay as they were did', n;
  END IF;

  -- The first opening is kept; a topic that never opened is stamped now.
  IF (SELECT opened_at FROM public.votes WHERE id = v_ended) IS DISTINCT FROM first_opening THEN
    RAISE EXCEPTION 'the reopening rewrote the first opening';
  END IF;
  IF (SELECT opened_at FROM public.votes WHERE id = v_never_opened) IS DISTINCT FROM now() THEN
    RAISE EXCEPTION 'a topic that never opened was not stamped by its first opening';
  END IF;

  -- The ledger holds what each was before.
  SELECT count(*) INTO n
    FROM public.vote_reopenings
   WHERE reason = 'test: unanswered topics reopen'
     AND end_date = now() + interval '14 days';
  IF n <> 7 THEN
    RAISE EXCEPTION 'the ledger holds % of 7 reopenings', n;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vote_reopenings
                  WHERE vote_id = v_resolved
                    AND prior_status = 'resolved'
                    AND prior_resolution_status = 'resolved'
                    AND prior_resolved_at = now() - interval '5 days'
                    AND prior_end_date = now() - interval '6 days') THEN
    RAISE EXCEPTION 'the ledger lost the resolved topic''s prior state';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vote_reopenings
                  WHERE vote_id = v_stale_active AND prior_status = 'ended') THEN
    RAISE EXCEPTION 'an expired active topic was not closed by the lifecycle before reopening';
  END IF;

  -- ── a second call reopens nothing ─────────────────────────────────────────
  SELECT * INTO r FROM public.reopen_closed_votes('test: second call');
  IF r.reopened IS DISTINCT FROM 0 OR r.kept_as_copies IS DISTINCT FROM 3 THEN
    RAISE EXCEPTION 'a second call reopened % topics and kept % as copies, expected 0 and 3',
      r.reopened, r.kept_as_copies;
  END IF;

  -- ── a reason is required ──────────────────────────────────────────────────
  sqlstate_seen := NULL;
  BEGIN
    PERFORM public.reopen_closed_votes('  ');
  EXCEPTION WHEN OTHERS THEN
    sqlstate_seen := SQLSTATE;
  END;
  IF sqlstate_seen IS NULL THEN
    RAISE EXCEPTION 'a reopening without a reason was accepted';
  END IF;

  -- ── the ledger is append-only ─────────────────────────────────────────────
  sqlstate_seen := NULL;
  BEGIN
    UPDATE public.vote_reopenings SET reason = 'rewritten' WHERE vote_id = v_ended;
  EXCEPTION WHEN insufficient_privilege THEN
    sqlstate_seen := SQLSTATE;
  END;
  IF sqlstate_seen IS NULL THEN
    RAISE EXCEPTION 'a ledger row was rewritten';
  END IF;

  sqlstate_seen := NULL;
  BEGIN
    DELETE FROM public.vote_reopenings WHERE vote_id = v_ended;
  EXCEPTION WHEN insufficient_privilege THEN
    sqlstate_seen := SQLSTATE;
  END;
  IF sqlstate_seen IS NULL THEN
    RAISE EXCEPTION 'a ledger row was deleted';
  END IF;

  -- ── vote_is_openable answers as before ────────────────────────────────────
  IF NOT public.vote_is_openable(v_open) THEN
    RAISE EXCEPTION 'an answerable topic inside its window is not openable';
  END IF;
  IF public.vote_is_openable(v_hidden) OR public.vote_is_openable(v_one_choice) THEN
    RAISE EXCEPTION 'a hidden or single-choice topic is openable';
  END IF;
  IF public.vote_is_openable(v_answered) THEN
    RAISE EXCEPTION 'a topic past its window is openable';
  END IF;

  RAISE NOTICE 'vote_reopening: all cases pass';
END
$test$;

ROLLBACK;
