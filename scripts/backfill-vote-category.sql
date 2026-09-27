-- Backfill votes.category from the discovery pipeline's classification.
--
-- Audited, idempotent, and conservative:
--   * matches on municipality AND title (discovery.municipalities.name_he =
--     votes.municipality_id, topics.municipality_slug = municipalities.slug,
--     topics.title_he = votes.title);
--   * writes only votes whose matching topics agree on exactly one category;
--   * never overwrites a category that is already set.
-- Run the SELECT audit first; the UPDATE is the same set.
--
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f scripts/backfill-vote-category.sql

begin;

create temporary table vote_category_candidates on commit drop as
select v.id as vote_id,
       min(t.category) as category,
       count(distinct t.category) as distinct_categories
from public.votes v
join discovery.municipalities dm on dm.name_he = v.municipality_id
join discovery.topics t
  on t.municipality_slug = dm.slug
 and t.title_he = v.title
where v.category is null
group by v.id;

-- Audit: what will be written, and what is skipped as conflicting.
select count(*) filter (where distinct_categories = 1) as will_write,
       count(*) filter (where distinct_categories > 1) as conflicting_skipped
from vote_category_candidates;

update public.votes v
set category = c.category
from vote_category_candidates c
where c.vote_id = v.id
  and c.distinct_categories = 1
  and v.category is null;

-- Audit: coverage after the write.
select count(*) filter (where category is not null) as categorised,
       count(*) filter (where category is null and municipality_id <> 'כנסת ישראל') as municipal_uncategorised
from public.votes;

commit;
