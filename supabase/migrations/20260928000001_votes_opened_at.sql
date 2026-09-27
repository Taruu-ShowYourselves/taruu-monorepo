-- votes.opened_at - the moment a topic became open to residents.
--
-- `start_date` is the schedule as submitted, and it stays that: approval,
-- the lifecycle sweep (sync_vote_lifecycle), the pilot and discovery ingest
-- each publish on their own clock, and none of them is obliged to rewrite
-- the submitted date. "What opened since I was last here" needs the fact, not
-- the plan, so it is recorded where every publication path meets - the row's
-- first transition into 'active' - by a trigger, and nothing else writes it.
-- A topic that leaves 'active' and returns keeps its first opening.
--
-- Rows published before this column existed carry their start_date: the
-- earliest they could have opened (the sweep opens nothing before it). They
-- are not re-stamped.

alter table public.votes
  add column if not exists opened_at timestamptz;

comment on column public.votes.opened_at is
  'When the topic first became open (status ''active''), stamped by votes_stamp_opened_at; for rows published before the column existed, their start_date. Never written by application code.';

create or replace function public.votes_stamp_opened_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
begin
  if new.status = 'active'
     and new.opened_at is null
     and (tg_op = 'INSERT' or old.status is distinct from 'active') then
    new.opened_at := now();
  end if;
  return new;
end;
$function$;

comment on function public.votes_stamp_opened_at() is
  'Stamps votes.opened_at on a row''s first transition into ''active'', from any path.';

drop trigger if exists votes_stamp_opened_at on public.votes;

create trigger votes_stamp_opened_at
  before insert or update of status on public.votes
  for each row
  execute function public.votes_stamp_opened_at();

-- The backfill records a past fact; it is not an edit of the topic, so the
-- rows keep their updated_at.
alter table public.votes disable trigger update_votes_updated_at;

update public.votes
   set opened_at = coalesce(start_date, created_at)
 where opened_at is null
   and status in ('active', 'ended', 'resolving', 'resolved', 'failed');

alter table public.votes enable trigger update_votes_updated_at;
