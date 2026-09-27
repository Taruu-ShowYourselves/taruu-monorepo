-- votes.category - the civic topic taxonomy on the public ledger.
--
-- The discovery pipeline classifies every municipal topic before it publishes
-- the ballot; the ledger now keeps that classification so surfaces can group
-- topics without reaching into the pipeline's schema. Nullable: a vote the
-- pipeline did not classify stays unclassified rather than guessed.
--
-- The allowed values mirror CIVIC_CATEGORIES in
-- packages/shared/src/constants/civic-categories.ts (a unit test asserts the
-- two lists agree). Schema only - the data backfill is
-- scripts/backfill-vote-category.sql, run and audited separately.

alter table public.votes
  add column if not exists category text;

alter table public.votes
  drop constraint if exists votes_category_check;

alter table public.votes
  add constraint votes_category_check check (
    category is null or category in (
      'safety',
      'infrastructure',
      'governance',
      'sanitation',
      'traffic',
      'education',
      'green_space',
      'budget',
      'housing',
      'culture',
      'other'
    )
  );

comment on column public.votes.category is
  'Civic topic category assigned by the discovery pipeline at publish time; null when unclassified. Values: CIVIC_CATEGORIES.';
