-- Behavioural contract for votes.opened_at (migration 20260928000001): every
-- path into 'active' stamps the first opening, and nothing moves it after.
--
-- Run after the migration set, against a disposable database. Every fixture is
-- created and rolled back inside one transaction, so the file is safe to
-- re-run and leaves nothing behind. `scripts/db-test.sh` drives it in CI.

BEGIN;

DO $test$
DECLARE
  creator   CONSTANT UUID := '22222222-2222-4222-8222-222222222222';
  town      TEXT;
  reviewed  UUID := uuid_generate_v4();
  published UUID := uuid_generate_v4();
  first_at  TIMESTAMPTZ;
  stamped   TIMESTAMPTZ;
  edited    TIMESTAMPTZ;
BEGIN
  SELECT code INTO town FROM public.municipalities LIMIT 1;
  INSERT INTO public.users (id, email) VALUES (creator, 'opened-at@test');

  -- Submitted for review: not open, so not stamped.
  INSERT INTO public.votes (id, creator_id, title, description, municipality_id, status, start_date, end_date)
  VALUES (reviewed, creator, 'opened-at: reviewed', 'd', town, 'in_review',
          now() - interval '5 days', now() + interval '5 days');
  IF (SELECT opened_at FROM public.votes WHERE id = reviewed) IS NOT NULL THEN
    RAISE EXCEPTION 'a topic in review carries an opening time';
  END IF;

  -- Approval opens it: stamped with the transition, not the submitted start_date.
  UPDATE public.votes SET status = 'active' WHERE id = reviewed;
  SELECT opened_at INTO first_at FROM public.votes WHERE id = reviewed;
  IF first_at IS DISTINCT FROM now() THEN
    RAISE EXCEPTION 'approval stamped %, expected the transition time %', first_at, now();
  END IF;

  -- Leaving and returning to 'active' keeps the first opening.
  UPDATE public.votes SET status = 'ended' WHERE id = reviewed;
  UPDATE public.votes SET status = 'active' WHERE id = reviewed;
  SELECT opened_at INTO stamped FROM public.votes WHERE id = reviewed;
  IF stamped IS DISTINCT FROM first_at THEN
    RAISE EXCEPTION 'a reopened topic moved its opening time';
  END IF;

  -- An edit that does not touch status leaves it alone.
  UPDATE public.votes SET title = 'opened-at: reviewed, edited' WHERE id = reviewed;
  SELECT opened_at INTO edited FROM public.votes WHERE id = reviewed;
  IF edited IS DISTINCT FROM first_at THEN
    RAISE EXCEPTION 'an edit moved the opening time';
  END IF;

  -- Published directly (ingest): stamped on insert.
  INSERT INTO public.votes (id, creator_id, title, description, municipality_id, status, end_date)
  VALUES (published, creator, 'opened-at: published', 'd', town, 'active', now() + interval '5 days');
  IF (SELECT opened_at FROM public.votes WHERE id = published) IS DISTINCT FROM now() THEN
    RAISE EXCEPTION 'a topic inserted open was not stamped';
  END IF;

  RAISE NOTICE 'votes_opened_at: ok';
END;
$test$;

ROLLBACK;
