-- Attendance is measured over the sittings a member could vote in.
--
-- knesset_roster_public() measured every current member's participation
-- against every roll call of the term. A minister who resigned the Knesset
-- seat, or a person with no seat this term, cannot vote in the plenum, so
-- each printed as absent from every sitting: participation -100, and with
-- no other axis measured, an overall civic score of -100 resting on nothing
-- they could have done. On 2026-10-08 that was 20 of the 139 current
-- people, against 78 mirrored roll calls.
--
-- The denominator is now per member: the term's roll calls held while the
-- member held a seat (knesset_positions, office 'mk', by its dates, which
-- keep past seats). No such sitting leaves participation NULL, unmeasured,
-- and the overall renormalises over the axes that exist, as it already
-- does. roll_calls in the result is that per-member count. The function's
-- signature and grants are unchanged.

CREATE OR REPLACE FUNCTION public.knesset_roster_public()
RETURNS TABLE (
  person_id      BIGINT,
  slug           TEXT,
  full_name      TEXT,
  first_name     TEXT,
  last_name      TEXT,
  faction_name   TEXT,
  knesset_num    INTEGER,
  source_name    TEXT,
  source_url     TEXT,
  as_of          DATE,
  positions      JSONB,
  matched_votes  BIGINT,
  agreed_votes   BIGINT,
  roll_calls     BIGINT,
  recorded_votes BIGINT,
  review_count   BIGINT,
  rating_average NUMERIC,
  alignment_score    INTEGER,
  participation_score INTEGER,
  trust_score    INTEGER,
  overall_score  INTEGER
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH term AS (
    -- The current term, taken from the roster rather than from a constant:
    -- an election changes this number and nothing here should need editing.
    SELECT max(p.knesset_num) AS knesset_num
    FROM public.knesset_persons p
    WHERE p.is_current
  ),
  seat_calls AS (
    -- The participation denominator, per member: the roll calls of this term
    -- the mirror holds that were held while the member held a seat. A
    -- minister who resigned the seat, or a member sworn in mid-term, could
    -- not vote in the sittings outside it, and is never marked absent from
    -- them; a member who held no seat at any of them is unmeasured, never
    -- -100. Seat dates are Israeli calendar dates, so the sitting's date is
    -- read in Israel's time. Overlapping seat rows count a sitting once.
    SELECT DISTINCT seat.person_id, rc.roll_call_id
    FROM public.knesset_roll_calls rc
    CROSS JOIN term t
    JOIN public.knesset_positions seat
      ON seat.office = 'mk'
     AND (seat.start_date IS NULL
          OR seat.start_date <= (rc.vote_date AT TIME ZONE 'Asia/Jerusalem')::date)
     AND (seat.end_date IS NULL
          OR seat.end_date >= (rc.vote_date AT TIME ZONE 'Asia/Jerusalem')::date)
    WHERE rc.vote_date IS NOT NULL
      AND (t.knesset_num IS NULL OR rc.knesset_num = t.knesset_num)
  ),
  alignment AS (
    SELECT
      s.person_id,
      count(*)::bigint                                              AS matched,
      count(*) FILTER (WHERE s.stance = mv.public_side)::bigint     AS agreed
    FROM public.knesset_matched_votes mv
    JOIN public.knesset_roll_call_stances s ON s.roll_call_id = mv.roll_call_id
    WHERE mv.public_side IS NOT NULL
      AND s.person_id IS NOT NULL
      -- Only a side taken can agree or disagree with the public. An
      -- abstention is not a vote against them and an absence is a fact about
      -- attendance; both are measured elsewhere, and counting either here
      -- would print a member as opposing a public they never voted against.
      AND s.stance IN ('for', 'against')
    GROUP BY s.person_id
  ),
  presence AS (
    -- Each member's seat sittings, and the ones they cast a vote or an
    -- abstention in. A stance outside the member's seat counts for nothing.
    SELECT
      sc.person_id,
      count(DISTINCT sc.roll_call_id)::bigint AS eligible,
      count(DISTINCT s.roll_call_id)
        FILTER (WHERE s.stance IN ('for', 'against', 'abstain'))::bigint
        AS recorded
    FROM seat_calls sc
    LEFT JOIN public.knesset_roll_call_stances s
      ON s.roll_call_id = sc.roll_call_id
     AND s.person_id = sc.person_id
    GROUP BY sc.person_id
  ),
  reviews AS (
    SELECT r.person_id, count(*)::bigint AS n, round(avg(r.rating), 2) AS avg_rating
    FROM public.knesset_member_reviews r
    WHERE r.status = 'published'
    GROUP BY r.person_id
  ),
  offices AS (
    SELECT
      pos.person_id,
      jsonb_agg(
        jsonb_build_object(
          'office',      pos.office,
          'title',       pos.title,
          'portfolio',   pos.portfolio,
          'factionName', pos.faction_name,
          'knessetNum',  pos.knesset_num,
          'startDate',   pos.start_date,
          'endDate',     pos.end_date
        )
        ORDER BY array_position(
          ARRAY['pm','alternate_pm','deputy_pm','minister','deputy_minister',
                'speaker','deputy_speaker','opposition_leader','coalition_chair',
                'faction_chair','committee_chair','committee_member','mk'],
          pos.office
        ), pos.title
      ) AS positions
    FROM public.knesset_positions pos
    WHERE pos.is_current
    GROUP BY pos.person_id
  ),
  scored AS (
    SELECT
      p.person_id,
      p.slug,
      p.full_name,
      p.first_name,
      p.last_name,
      p.faction_name,
      p.knesset_num,
      p.source_name,
      p.source_url,
      p.as_of,
      coalesce(o.positions, '[]'::jsonb)      AS positions,
      coalesce(a.matched, 0)                  AS matched_votes,
      coalesce(a.agreed, 0)                   AS agreed_votes,
      coalesce(pr.eligible, 0)               AS roll_calls,
      coalesce(pr.recorded, 0)                AS recorded_votes,
      coalesce(rv.n, 0)                       AS review_count,
      rv.avg_rating                           AS rating_average,
      -- Each 0..1 index maps onto the shared signed scale by x * 200 - 100.
      CASE WHEN coalesce(a.matched, 0) = 0 THEN NULL
           ELSE round((a.agreed::numeric / a.matched) * 200 - 100)::int END
        AS alignment_score,
      CASE WHEN coalesce(pr.eligible, 0) = 0 THEN NULL
           ELSE round(
             (least(pr.recorded::numeric / pr.eligible, 1)) * 200 - 100
           )::int END
        AS participation_score,
      CASE WHEN rv.avg_rating IS NULL THEN NULL
           ELSE round(((rv.avg_rating - 1) / 4) * 200 - 100)::int END
        AS trust_score
    FROM public.knesset_persons p
    LEFT JOIN offices   o  ON o.person_id  = p.person_id
    LEFT JOIN alignment a  ON a.person_id  = p.person_id
    LEFT JOIN presence  pr ON pr.person_id = p.person_id
    LEFT JOIN reviews   rv ON rv.person_id = p.person_id
    WHERE p.is_current
  ),
  -- The overall score gets its own CTE rather than being computed in the
  -- final select list, because the ordering below reads it: a select-list
  -- expression is not in scope for its own ORDER BY qualified by the source
  -- alias, and ordering the roster by score is the whole point of it.
  weighted AS (
    SELECT
      s.*,
      -- The weights renormalise over whichever axes exist, so an unmeasured
      -- axis costs a member nothing rather than dragging them toward zero.
      CASE
        WHEN (
               CASE WHEN s.alignment_score     IS NULL THEN 0 ELSE 0.45 END +
               CASE WHEN s.participation_score IS NULL THEN 0 ELSE 0.25 END +
               CASE WHEN s.trust_score         IS NULL THEN 0 ELSE 0.30 END
             ) = 0
          THEN NULL
        ELSE round(
          (coalesce(s.alignment_score     * 0.45, 0) +
           coalesce(s.participation_score * 0.25, 0) +
           coalesce(s.trust_score         * 0.30, 0))
          / (
            CASE WHEN s.alignment_score     IS NULL THEN 0 ELSE 0.45 END +
            CASE WHEN s.participation_score IS NULL THEN 0 ELSE 0.25 END +
            CASE WHEN s.trust_score         IS NULL THEN 0 ELSE 0.30 END
          )
        )::int
      END AS overall_score
    FROM scored s
  )
  SELECT
    w.person_id, w.slug, w.full_name, w.first_name, w.last_name,
    w.faction_name, w.knesset_num, w.source_name, w.source_url, w.as_of,
    w.positions, w.matched_votes, w.agreed_votes, w.roll_calls,
    w.recorded_votes, w.review_count, w.rating_average,
    w.alignment_score, w.participation_score, w.trust_score, w.overall_score
  FROM weighted w
  ORDER BY w.overall_score DESC NULLS LAST, w.last_name, w.first_name;
$$;

COMMENT ON FUNCTION public.knesset_roster_public() IS
  'The sitting Knesset with every member''s civic scores, attendance measured over the roll calls held while each held a seat. Never returns reviewer identity.';

