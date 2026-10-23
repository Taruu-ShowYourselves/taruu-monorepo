-- The breakdown questions' writes (docs/LIVE_TALLY.md §4.2): a save and a
-- withdrawal, serialized per resident, each conditional on the revision its
-- page read.
--
-- A withdrawal erases the resident's row in voter_profiles, so the row cannot
-- carry what a later save has to be checked against. The revision lives
-- beside it, in a table of its own that holds no answer and survives the
-- erasure: every save and every withdrawal moves it on, and a save names the
-- revision its page read. A page that read before a withdrawal, and a save
-- that was sent before one and lands after it, both name a revision that has
-- moved on, so they change nothing and the page reads again.
--
-- Both functions take one transaction-scoped advisory lock per resident, so
-- a save and a withdrawal of the same resident never interleave, whether or
-- not a row exists yet. A ballot reads voter_profiles without the lock: it
-- sees the row before a write or after it, never between.
--
-- Depends on 20261023000002 (voter_profiles).

-- ---------------------------------------------------------------------------
-- The revision
-- ---------------------------------------------------------------------------

CREATE TABLE public.voter_profile_revisions (
  user_id  UUID PRIMARY KEY REFERENCES public.users (id) ON DELETE CASCADE,
  -- Moves on with every save and every withdrawal; a resident with none is
  -- at revision 0.
  revision BIGINT NOT NULL CHECK (revision > 0)
);

COMMENT ON TABLE public.voter_profile_revisions IS
  'Each resident''s breakdown-questions revision (docs/LIVE_TALLY.md §4.2): moved on by every save_voter_profile and withdraw_voter_profile, and named by each save, so a save based on a read from before the last write changes nothing. Holds no answer and survives a withdrawal; erased with the account. Service-role only.';

ALTER TABLE public.voter_profile_revisions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.voter_profile_revisions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.voter_profile_revisions TO service_role;

-- One lock per resident for every write of their questions.
CREATE OR REPLACE FUNCTION public.voter_profile_lock(p_user_id UUID)
RETURNS VOID
LANGUAGE sql
VOLATILE
SET search_path = ''
AS $function$
  SELECT pg_advisory_xact_lock(hashtextextended('voter_profile:' || p_user_id::text, 0))
$function$;

REVOKE ALL ON FUNCTION public.voter_profile_lock(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.voter_profile_lock(UUID) TO service_role;

-- ---------------------------------------------------------------------------
-- A save
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.save_voter_profile(
  p_user_id         UUID,
  p_answers         JSONB,
  p_consent_version TEXT,
  p_revision        BIGINT
)
RETURNS TABLE (saved_revision BIGINT, saved_at TIMESTAMPTZ)
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_current BIGINT;
BEGIN
  PERFORM public.voter_profile_lock(p_user_id);

  SELECT r.revision INTO v_current
    FROM public.voter_profile_revisions AS r
   WHERE r.user_id = p_user_id;
  v_current := COALESCE(v_current, 0);

  -- A page that read another revision changes nothing: no row comes back.
  IF p_revision IS DISTINCT FROM v_current THEN
    RETURN;
  END IF;

  -- Each save is a consent, dated when it lands; the answers are replaced,
  -- never merged.
  INSERT INTO public.voter_profiles (user_id, answers, consent_version, consent_at, updated_at)
       VALUES (p_user_id, p_answers, p_consent_version, now(), now())
  ON CONFLICT (user_id) DO UPDATE
          SET answers         = EXCLUDED.answers,
              consent_version = EXCLUDED.consent_version,
              consent_at      = EXCLUDED.consent_at,
              updated_at      = EXCLUDED.updated_at;

  INSERT INTO public.voter_profile_revisions AS r (user_id, revision)
       VALUES (p_user_id, v_current + 1)
  ON CONFLICT (user_id) DO UPDATE SET revision = EXCLUDED.revision;

  RETURN QUERY SELECT v_current + 1, now();
END;
$function$;

COMMENT ON FUNCTION public.save_voter_profile(UUID, JSONB, TEXT, BIGINT) IS
  'A resident''s breakdown questions saved (docs/LIVE_TALLY.md §4.2): their answers replaced and their consent dated now, under the notice version the API checked, only while their revision is still p_revision. Returns one row, the new revision and the consent''s date, or none when the revision moved on (a save or a withdrawal since the page read). The API validates the answers against the dimension table first. Serialized per resident with withdraw_voter_profile. Service-role only.';

REVOKE ALL ON FUNCTION public.save_voter_profile(UUID, JSONB, TEXT, BIGINT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_voter_profile(UUID, JSONB, TEXT, BIGINT) TO service_role;

-- ---------------------------------------------------------------------------
-- A withdrawal
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.withdraw_voter_profile(p_user_id UUID)
RETURNS BIGINT
LANGUAGE plpgsql
VOLATILE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_next BIGINT;
BEGIN
  PERFORM public.voter_profile_lock(p_user_id);

  DELETE FROM public.voter_profiles WHERE user_id = p_user_id;

  INSERT INTO public.voter_profile_revisions AS r (user_id, revision)
       VALUES (p_user_id, 1)
  ON CONFLICT (user_id) DO UPDATE SET revision = r.revision + 1
  RETURNING r.revision INTO v_next;

  RETURN v_next;
END;
$function$;

COMMENT ON FUNCTION public.withdraw_voter_profile(UUID) IS
  'A resident''s breakdown consent withdrawn (docs/LIVE_TALLY.md §4.2): their voter_profiles row erased and their revision moved on, so no save read or sent before it can bring the row back. Unconditional: a withdrawal always lands. Returns the new revision. Serialized per resident with save_voter_profile. Service-role only.';

REVOKE ALL ON FUNCTION public.withdraw_voter_profile(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.withdraw_voter_profile(UUID) TO service_role;
