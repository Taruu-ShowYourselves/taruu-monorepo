-- PROPOSAL, not a migration: nothing applies this file. It lands as a migration of the schema
-- that owns `discovery.topics` (the discovery ledger's migrations, beside 0001-0023), once agreed.
--
-- The listening ledger, counted where the topics are.
--
-- Context. The home's listening section and the explore page's town counts both read
-- `heardLedger` (apps/web/src/server/read/heard-topics.ts): a keyset walk over every row of
-- `discovery.topics`, newest first on (created_at, id), a thousand rows a page, tallied in the
-- worker by `tallyHeard` (packages/civic/src/living-consensus/claims.ts). The walk is exact (no
-- topic read twice or skipped while the fleet writes), but its cost grows with every topic ever
-- heard, and the home regenerates every 60 s: the page reads the whole table to print a few
-- dozen figures.
--
-- Proposal. One function, one value: the two rollups every figure of the ledger is a sum of.
--
--   * `towns`: topics by town and category, `[slug, category, topics]`. The total, each town,
--     each town's leading category and each category are sums over it. At most the towns
--     times the categories, however many topics are heard.
--   * `days`: topics by day, `[day, topics]`, the listening line. At most one per day.
--
-- It returns a single jsonb value, not a table: PostgREST caps the rows a table-returning
-- function gives (`db-max-rows`, 1,000 on this project) exactly as it caps a table, and a
-- capped rollup would undercount without saying so. One statement is one snapshot, so the
-- figures agree with each other by construction, with no paging at all.
--
--   * The day is the UTC calendar day, as `tallyHeard` cuts it today (`created_at` as
--     PostgREST prints it, `+00:00`).
--   * A category stays as the classifier wrote it, null included; the worker folds anything
--     outside the taxonomy into `other`, as `tallyHeard` does, so the taxonomy stays in one
--     place (`CIVIC_CATEGORIES`).
--   * The site reads it with the service role, as it reads the schema now; nobody else may.
--
-- How the read switches. `getHeardLedgerPage` and the walk give way to one call,
-- `supabaseAdmin.schema('discovery').rpc('heard_ledger')`, and `tallyHeard` takes the two
-- rollups in place of one row per topic; its outputs, tests and tie order are unchanged.
--
-- Open questions. Whether the ledger's owner prefers a view per rollup to one function (two
-- views need the same grants, and two reads are two snapshots); whether the explore page's
-- town counts should read `towns` alone (they are the ledger's towns today, so the two never
-- disagree).

create or replace function discovery.heard_ledger()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
    select jsonb_build_object(
        'towns', coalesce((
            select jsonb_agg(jsonb_build_array(g.municipality_slug, g.category, g.topics))
            from (
                select t.municipality_slug, t.category, count(*) as topics
                from discovery.topics t
                group by t.municipality_slug, t.category
            ) g
        ), '[]'::jsonb),
        'days', coalesce((
            select jsonb_agg(jsonb_build_array(d.day, d.topics) order by d.day)
            from (
                select (t.created_at at time zone 'UTC')::date as day, count(*) as topics
                from discovery.topics t
                group by 1
            ) d
        ), '[]'::jsonb)
    )
$$;

comment on function discovery.heard_ledger() is
    'The listening ledger as two rollups: topics by town and category, and by UTC day. Read by the site''s heardLedger.';

revoke all on function discovery.heard_ledger() from public, anon, authenticated;
grant execute on function discovery.heard_ledger() to service_role;

-- Until the function lands, the keyset walk pages on (created_at, id); this index serves it
-- (and the newest-first heard pages) without a sort over the whole table.
create index if not exists idx_topics_created_id on discovery.topics (created_at desc, id desc);
