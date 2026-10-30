-- The print fixture (docs/FIGMA_PRINT.md §3.5), part 1: the clock.
--
-- Every date in the fixture is a fixed offset from one instant, the epoch,
-- which the seed sets ahead of the fixture from CONFIG.backend.epoch
-- (`figma_print.epoch`, backend.mjs). Open ballots are open at the epoch and
-- closed ones closed, so a print read with its clock at the epoch reads the
-- same rows the same way every run.
--
-- The fixture holds no real person and no production row: every person,
-- address, handle and mint in it is invented, every address is under the
-- reserved `.test` domain, and every id is a fixed value under the `f19a`
-- prefix. Each insert does nothing when its row is there, so the fixture
-- applies to a freshly seeded database and again to one it already holds.

-- The database runs jobs of its own on the wall clock (pg_cron: the
-- migrations schedule the ballot lifecycle and the breakdown release), which
-- would close the epoch's open ballots once the wall clock passes their end.
-- The print holds the database at the epoch, so every scheduled job is
-- unscheduled before a row is written.
SELECT cron.unschedule(jobid) FROM cron.job;

-- `pg_temp.at(shift)`: the epoch moved by `shift`. Session-local, so it leaves
-- nothing behind in the database.
CREATE OR REPLACE FUNCTION pg_temp.at(shift interval) RETURNS timestamptz
LANGUAGE sql STABLE AS $$
  SELECT current_setting('figma_print.epoch')::timestamptz + shift
$$;

-- `pg_temp.member()` and `pg_temp.member_email()`: the one member who signs
-- in, whom the seed sets beside the epoch from CONFIG.backend.member
-- (`figma_print.member_id`, `figma_print.member_email`, backend.mjs), so the
-- member's id and address live in one place.
CREATE OR REPLACE FUNCTION pg_temp.member() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT current_setting('figma_print.member_id')::uuid
$$;

CREATE OR REPLACE FUNCTION pg_temp.member_email() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT current_setting('figma_print.member_email')
$$;

-- The repository's seed dates its rows from now(), which would make the print
-- a function of the hour it ran. Its ballots, run, payment and entitlement are
-- pinned to the epoch here, with the dates they had relative to now().
UPDATE public.votes SET
  created_at = pg_temp.at('-7 days'),
  start_date = pg_temp.at('-7 days'),
  opened_at  = pg_temp.at('-7 days'),
  end_date   = pg_temp.at('7 days')
WHERE id = '22222222-2222-2222-2222-222222222222';

UPDATE public.votes SET
  created_at = pg_temp.at('-3 days'),
  start_date = pg_temp.at('-3 days'),
  opened_at  = pg_temp.at('-3 days'),
  end_date   = pg_temp.at('11 days')
WHERE id = '44444444-4444-4444-4444-444444444444';

UPDATE public.vote_options SET created_at = pg_temp.at('-7 days')
WHERE vote_id = '22222222-2222-2222-2222-222222222222';
UPDATE public.vote_options SET created_at = pg_temp.at('-3 days')
WHERE vote_id = '44444444-4444-4444-4444-444444444444';

UPDATE public.users SET created_at = pg_temp.at('-90 days')
WHERE id = '11111111-1111-1111-1111-111111111111';

UPDATE public.social_proofs SET connected_at = pg_temp.at('-90 days')
WHERE user_id = '11111111-1111-1111-1111-111111111111';

UPDATE public.verification_runs SET
  created_at   = pg_temp.at('-21 days'),
  started_at   = pg_temp.at('-21 days'),
  completed_at = pg_temp.at('-1 day')
WHERE id = '66666666-6666-6666-6666-666666666666';

UPDATE public.payments SET created_at = pg_temp.at('-5 days')
WHERE id = '77777777-7777-7777-7777-777777777777';

UPDATE public.entitlements SET granted_at = pg_temp.at('-5 days'), created_at = pg_temp.at('-5 days')
WHERE id = '88888888-8888-8888-8888-888888888888';
