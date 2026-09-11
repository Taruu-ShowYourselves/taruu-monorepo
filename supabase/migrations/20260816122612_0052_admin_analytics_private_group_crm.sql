-- taruu-discovery 0052 — admin analytics and private-group access tracking.
--
-- Canonical discovery facts stay on groups/topics; the tables below hold only
-- team-owned operational metadata for the legitimate private-group access
-- workflow.  Contact details are personal data, so every CRM read and write
-- is operator-gated: worker/member accounts (whose credentials live on remote
-- fleet VMs) can call the aggregate analytics RPC but can never read contacts,
-- interactions, notes, or case history.

-- ── tables ────────────────────────────────────────────────────────────────

create table discovery.private_group_cases (
    team_id uuid not null references discovery.fleet_teams(id) on delete cascade,
    group_url text not null references discovery.groups(url) on delete cascade,
    status text not null default 'needs_investigation' check (status in (
        'needs_investigation', 'admin_identified', 'contacted', 'join_requested',
        'waiting', 'approved', 'declined', 'expired', 'blocked', 'access_lost',
        'not_pursuing')),
    priority text not null default 'normal'
        check (priority in ('low', 'normal', 'high', 'urgent')),
    assignee_user_id uuid,
    next_action text,
    next_follow_up_at timestamptz,
    internal_notes text,
    first_contact_at timestamptz,
    latest_contact_at timestamptz,
    join_requested_at timestamptz,
    approved_at timestamptz,
    declined_at timestamptz,
    status_changed_at timestamptz not null default now(),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (team_id, group_url),
    check (length(coalesce(next_action, '')) <= 500),
    check (length(coalesce(internal_notes, '')) <= 10000)
);

create table discovery.private_group_contacts (
    id uuid primary key default gen_random_uuid(),
    team_id uuid not null,
    group_url text not null,
    name text not null check (length(btrim(name)) between 1 and 200),
    role text not null default 'administrator' check (length(role) <= 100),
    profile_url text,
    email text,
    phone text,
    notes text,
    is_primary boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    foreign key (team_id, group_url)
        references discovery.private_group_cases(team_id, group_url) on delete cascade,
    check (profile_url is null or profile_url ~ '^https://(www\.)?facebook\.com/'),
    check (length(coalesce(notes, '')) <= 5000)
);

create table discovery.private_group_interactions (
    id uuid primary key default gen_random_uuid(),
    team_id uuid not null,
    group_url text not null,
    contact_id uuid references discovery.private_group_contacts(id) on delete set null,
    method text not null check (method in (
        'facebook_dm', 'join_form', 'messenger', 'email', 'phone', 'offline', 'other')),
    direction text not null default 'outbound'
        check (direction in ('outbound', 'inbound', 'internal')),
    occurred_at timestamptz not null default now(),
    summary text not null check (length(btrim(summary)) between 1 and 500),
    notes text,
    outcome text,
    operator_user_id uuid not null default auth.uid(),
    created_at timestamptz not null default now(),
    foreign key (team_id, group_url)
        references discovery.private_group_cases(team_id, group_url) on delete cascade,
    check (length(coalesce(notes, '')) <= 5000),
    check (length(coalesce(outcome, '')) <= 500)
);

-- Append-only audit trail; there is deliberately no update/delete path.
create table discovery.private_group_case_events (
    id uuid primary key default gen_random_uuid(),
    team_id uuid not null,
    group_url text not null,
    event_type text not null check (event_type in (
        'created', 'status_changed', 'case_updated', 'contact_added',
        'interaction_logged')),
    from_status text,
    to_status text,
    detail jsonb not null default '{}'::jsonb
        check (jsonb_typeof(detail) = 'object' and octet_length(detail::text) <= 16384),
    operator_user_id uuid not null default auth.uid(),
    created_at timestamptz not null default now(),
    foreign key (team_id, group_url)
        references discovery.private_group_cases(team_id, group_url) on delete cascade
);

-- ── indexes ───────────────────────────────────────────────────────────────

create index idx_private_group_cases_queue on discovery.private_group_cases
    (team_id, status, next_follow_up_at nulls last, priority);
create index idx_private_group_cases_assignee
    on discovery.private_group_cases (team_id, assignee_user_id, status);
create index idx_private_group_contacts_group
    on discovery.private_group_contacts (team_id, group_url);
create unique index idx_private_group_contacts_one_primary
    on discovery.private_group_contacts (team_id, group_url) where is_primary;
create index idx_private_group_interactions_group
    on discovery.private_group_interactions (team_id, group_url, occurred_at desc);
create index idx_private_group_events_group
    on discovery.private_group_case_events (team_id, group_url, created_at desc);
-- Analytics/list lookups on existing tables (additive only).
create index if not exists idx_groups_privacy_muni
    on discovery.groups (is_public, municipality_slug);
create index if not exists idx_groups_last_seen on discovery.groups (last_seen);
create index if not exists idx_topics_updated on discovery.topics (updated_at desc);
create index if not exists idx_fleet_group_sample_state_group
    on discovery.fleet_group_sample_state (team_id, group_url);

-- ── row security and privileges ───────────────────────────────────────────
-- Reads are operator-gated (contact PII must not reach worker accounts);
-- all writes go through the operator-gated RPCs below.

alter table discovery.private_group_cases enable row level security;
alter table discovery.private_group_contacts enable row level security;
alter table discovery.private_group_interactions enable row level security;
alter table discovery.private_group_case_events enable row level security;
create policy private_group_cases_read on discovery.private_group_cases
    for select to authenticated using (discovery.fleet_is_operator(team_id));
create policy private_group_contacts_read on discovery.private_group_contacts
    for select to authenticated using (discovery.fleet_is_operator(team_id));
create policy private_group_interactions_read on discovery.private_group_interactions
    for select to authenticated using (discovery.fleet_is_operator(team_id));
create policy private_group_case_events_read on discovery.private_group_case_events
    for select to authenticated using (discovery.fleet_is_operator(team_id));
revoke all on discovery.private_group_cases, discovery.private_group_contacts,
    discovery.private_group_interactions, discovery.private_group_case_events
    from public, anon, authenticated;
grant select on discovery.private_group_cases, discovery.private_group_contacts,
    discovery.private_group_interactions, discovery.private_group_case_events
    to authenticated;

create trigger trg_private_group_cases_touch before update on discovery.private_group_cases
    for each row execute function discovery.touch_updated_at();
create trigger trg_private_group_contacts_touch before update on discovery.private_group_contacts
    for each row execute function discovery.touch_updated_at();

-- ── internal helper: create a case row on first touch ─────────────────────
-- Validates the group is explicitly private (is_public IS FALSE — unknown is
-- never treated as private) and logs the 'created' audit event exactly once.

create or replace function discovery.ensure_private_group_case(p_team_id uuid, p_group_url text)
returns void language plpgsql security definer set search_path = '' as $$
begin
    if not exists (
        select 1 from discovery.groups where url = p_group_url and is_public is false
    ) then
        raise exception 'known private group required' using errcode = '22023';
    end if;
    insert into discovery.private_group_cases (team_id, group_url)
    values (p_team_id, p_group_url)
    on conflict (team_id, group_url) do nothing;
    if found then
        insert into discovery.private_group_case_events
            (team_id, group_url, event_type, to_status)
        values (p_team_id, p_group_url, 'created', 'needs_investigation');
    end if;
end $$;

-- ── analytics ─────────────────────────────────────────────────────────────
-- Member-gated: aggregate counts only, no CRM contact data.  Unknown privacy,
-- membership, and rank stay explicitly unknown instead of being shown as zero.

create or replace function discovery.admin_dashboard_stats(p_team_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    if not discovery.fleet_is_member(p_team_id) then
        raise exception 'fleet membership required' using errcode = '42501';
    end if;
    return jsonb_build_object(
        'totals', (select jsonb_build_object(
            'municipalities', (select count(*) from discovery.municipalities),
            'groups', count(*),
            'public_groups', count(*) filter (where g.is_public is true),
            'private_groups', count(*) filter (where g.is_public is false),
            'unknown_groups', count(*) filter (where g.is_public is null),
            'scored_groups', count(*) filter (where nullif(g.why, '') is not null),
            'never_sampled', count(*) filter (where not exists (
                select 1 from discovery.fleet_group_sample_state st
                where st.team_id = p_team_id and st.group_url = g.url
                  and st.first_usable_sample_at is not null)),
            'stale_groups', count(*) filter (where g.last_seen < now() - interval '30 days'),
            'topics', (select count(*) from discovery.topics)
        ) from discovery.groups g),
        -- Per-municipality counts use the authoritative many-to-many edges
        -- (group_municipalities), not the primary slug, so shared groups count
        -- for every municipality they belong to.
        'municipalities', coalesce((
            select jsonb_agg(to_jsonb(x) order by x.groups_count desc, x.name_he)
            from (
                select m.slug, m.name_he,
                    count(distinct gm.group_url) as groups_count,
                    count(distinct gm.group_url) filter (where g.is_public is false)
                        as private_count,
                    count(distinct gm.group_url) filter (where g.is_public is null)
                        as unknown_count,
                    (select count(*) from discovery.topics t
                        where t.municipality_slug = m.slug) as topics_count,
                    a.activity_score
                from discovery.municipalities m
                left join discovery.group_municipalities gm on gm.municipality_slug = m.slug
                left join discovery.groups g on g.url = gm.group_url
                left join discovery.municipality_activity a on a.municipality_slug = m.slug
                group by m.slug, m.name_he, a.activity_score
            ) x), '[]'::jsonb),
        -- Ranked groups only — unranked groups carry relevance 0 by default and
        -- must not surface as a legitimate score.
        'top_groups', coalesce((
            select jsonb_agg(to_jsonb(x) order by x.relevance desc, x.hotness desc)
            from (
                select g.url, g.name, g.municipality_slug, g.member_count,
                       g.is_public, g.relevance, g.hotness, g.posts_per_week, g.last_seen
                from discovery.groups g
                where nullif(g.why, '') is not null
                order by g.relevance desc, g.hotness desc
                limit 10
            ) x), '[]'::jsonb),
        -- "Hottest" means current: only topics updated in the last 14 days,
        -- ranked by comments + reactions.
        'hot_topics', coalesce((
            select jsonb_agg(to_jsonb(x) order by x.engagement desc, x.updated_at desc)
            from (
                select t.id, t.title_he, t.municipality_slug, t.source_group_url,
                       t.comments_count, t.post_count, t.urgency, t.updated_at,
                       r.reactions_count,
                       (t.comments_count + r.reactions_count) as engagement
                from discovery.topics t
                cross join lateral (
                    select coalesce(sum(case when value ~ '^\d+$'
                        then value::bigint else 0 end), 0)::bigint as reactions_count
                    from jsonb_each_text(t.reactions)
                ) r
                where t.updated_at >= now() - interval '14 days'
                order by (t.comments_count + r.reactions_count) desc, t.updated_at desc
                limit 10
            ) x), '[]'::jsonb),
        'operations', (select jsonb_build_object(
            'jobs_succeeded_24h', count(*) filter (where status = 'succeeded'
                and completed_at >= now() - interval '24 hours'),
            'jobs_failed_24h', count(*) filter (where status = 'failed'
                and updated_at >= now() - interval '24 hours'),
            'jobs_running', count(*) filter (where status in ('leased', 'running'))
        ) from discovery.fleet_jobs where team_id = p_team_id),
        -- Coverage buckets count tracked sampling sources (per-source rows),
        -- while totals.never_sampled counts groups; the UI labels the units.
        'coverage', (select jsonb_build_object(
            'sampled', count(*) filter (where coverage_disposition = 'sampled'),
            'pending', count(*) filter (where coverage_disposition in ('untouched', 'pending')),
            'retry_wait', count(*) filter (where coverage_disposition = 'retry_wait'),
            'exhausted', count(*) filter (where coverage_disposition = 'exhausted')
        ) from discovery.fleet_group_sample_state where team_id = p_team_id),
        'follow_ups_due', (select count(*) from discovery.private_group_cases c
            where c.team_id = p_team_id and c.next_follow_up_at <= now()
              and c.status not in ('approved', 'declined', 'blocked', 'not_pursuing'))
    );
end $$;

-- ── private-group worklist ────────────────────────────────────────────────
-- Operator-gated (rows carry notes and contact names).  Derives strictly from
-- groups.is_public IS FALSE; relevance is NULL until the group is ranked.
-- p_action = 'due' means: uninvestigated groups plus overdue follow-ups.

create or replace function discovery.list_private_group_crm(
    p_team_id uuid,
    p_search text default null,
    p_status text default null,
    p_municipality text default null,
    p_action text default null,
    p_limit integer default 50,
    p_offset integer default 0)
returns table(
    group_url text, group_name text, municipality_slug text, municipalities jsonb,
    member_count integer, relevance real, hotness real, last_seen timestamptz,
    sample_status text, last_sample_attempt_at timestamptz, last_usable_sample_at timestamptz,
    case_status text, priority text, assignee_user_id uuid, next_action text,
    next_follow_up_at timestamptz, latest_contact_at timestamptz, internal_notes text,
    primary_contact_name text, contacts_count bigint, last_interaction_summary text,
    total_count bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
    if not discovery.fleet_is_operator(p_team_id) then
        raise exception 'fleet operator role required' using errcode = '42501';
    end if;
    return query with rows as (
        select g.url as group_url, g.name as group_name, g.municipality_slug,
            coalesce((
                select jsonb_agg(jsonb_build_object('slug', gm.municipality_slug,
                    'name', m.name_he) order by m.name_he)
                from discovery.group_municipalities gm
                join discovery.municipalities m on m.slug = gm.municipality_slug
                where gm.group_url = g.url),
                jsonb_build_array(jsonb_build_object('slug', g.municipality_slug,
                    'name', m0.name_he))) as municipalities,
            g.member_count,
            case when nullif(g.why, '') is null then null else g.relevance end as relevance,
            g.hotness, g.last_seen,
            coalesce(st.coverage_disposition, 'untouched') as sample_status,
            st.last_attempt_at as last_sample_attempt_at, st.last_usable_sample_at,
            coalesce(c.status, 'needs_investigation') as case_status,
            coalesce(c.priority, 'normal') as priority,
            c.assignee_user_id, c.next_action, c.next_follow_up_at, c.latest_contact_at,
            c.internal_notes,
            (select pc.name from discovery.private_group_contacts pc
                where pc.team_id = p_team_id and pc.group_url = g.url
                order by pc.is_primary desc, pc.created_at limit 1) as primary_contact_name,
            (select count(*) from discovery.private_group_contacts pc
                where pc.team_id = p_team_id and pc.group_url = g.url) as contacts_count,
            (select i.summary from discovery.private_group_interactions i
                where i.team_id = p_team_id and i.group_url = g.url
                order by i.occurred_at desc limit 1) as last_interaction_summary
        from discovery.groups g
        join discovery.municipalities m0 on m0.slug = g.municipality_slug
        left join discovery.private_group_cases c
            on c.team_id = p_team_id and c.group_url = g.url
        left join lateral (
            select s.coverage_disposition, s.last_attempt_at, s.last_usable_sample_at
            from discovery.fleet_group_sample_state s
            where s.team_id = p_team_id and s.group_url = g.url
            order by s.updated_at desc limit 1) st on true
        where g.is_public is false
          and (nullif(btrim(p_search), '') is null
              or g.name ilike '%' || btrim(p_search) || '%'
              or g.url ilike '%' || btrim(p_search) || '%')
          and (p_status is null or coalesce(c.status, 'needs_investigation') = p_status)
          and (p_municipality is null or g.municipality_slug = p_municipality
              or exists (select 1 from discovery.group_municipalities gm
                  where gm.group_url = g.url and gm.municipality_slug = p_municipality))
          and (p_action is null
              or (p_action = 'due'
                  and coalesce(c.status, 'needs_investigation')
                      not in ('approved', 'declined', 'blocked', 'not_pursuing')
                  and (coalesce(c.status, 'needs_investigation') = 'needs_investigation'
                      or c.next_follow_up_at <= now()))
              or (p_action = 'never_contacted' and c.latest_contact_at is null)
              or (p_action = 'waiting' and c.status = 'waiting'))
    )
    select r.*, count(*) over () from rows r
    order by
        case when r.next_follow_up_at <= now() then 0
             when r.case_status = 'needs_investigation' then 1
             else 2 end,
        case r.priority when 'urgent' then 0 when 'high' then 1
             when 'normal' then 2 else 3 end,
        r.relevance desc nulls last, r.group_name
    limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
end $$;

-- ── case detail (contacts, interactions, history) ─────────────────────────

create or replace function discovery.private_group_case_detail(p_team_id uuid, p_group_url text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
    if not discovery.fleet_is_operator(p_team_id) then
        raise exception 'fleet operator role required' using errcode = '42501';
    end if;
    return jsonb_build_object(
        'case', (select to_jsonb(c) from discovery.private_group_cases c
            where c.team_id = p_team_id and c.group_url = p_group_url),
        'contacts', coalesce((
            select jsonb_agg(to_jsonb(x) order by x.is_primary desc, x.created_at)
            from (
                select id, name, role, profile_url, email, phone, notes, is_primary, created_at
                from discovery.private_group_contacts
                where team_id = p_team_id and group_url = p_group_url
            ) x), '[]'::jsonb),
        'interactions', coalesce((
            select jsonb_agg(to_jsonb(x) order by x.occurred_at desc)
            from (
                select id, contact_id, method, direction, occurred_at, summary,
                       notes, outcome, created_at
                from discovery.private_group_interactions
                where team_id = p_team_id and group_url = p_group_url
                order by occurred_at desc limit 100
            ) x), '[]'::jsonb),
        'events', coalesce((
            select jsonb_agg(to_jsonb(x) order by x.created_at desc)
            from (
                select id, event_type, from_status, to_status, detail, created_at
                from discovery.private_group_case_events
                where team_id = p_team_id and group_url = p_group_url
                order by created_at desc limit 100
            ) x), '[]'::jsonb));
end $$;

-- ── mutations ─────────────────────────────────────────────────────────────
-- Merge semantics: NULL for next_action / internal_notes / assignee means
-- "keep the stored value"; an empty string clears the text fields; the
-- follow-up date is cleared only via p_clear_follow_up.  A case save can
-- therefore never silently erase notes or assignment.

create or replace function discovery.upsert_private_group_case(
    p_team_id uuid, p_group_url text, p_status text,
    p_priority text default 'normal',
    p_next_action text default null,
    p_next_follow_up_at timestamptz default null,
    p_clear_follow_up boolean default false,
    p_internal_notes text default null,
    p_assignee_user_id uuid default null)
returns discovery.private_group_cases
language plpgsql security definer set search_path = '' as $$
declare
    v_old text;
    v_row discovery.private_group_cases;
begin
    if not discovery.fleet_is_operator(p_team_id) then
        raise exception 'fleet operator role required' using errcode = '42501';
    end if;
    perform discovery.ensure_private_group_case(p_team_id, p_group_url);
    select c.status into v_old from discovery.private_group_cases c
        where c.team_id = p_team_id and c.group_url = p_group_url for update;
    update discovery.private_group_cases c set
        status = p_status,
        priority = p_priority,
        next_action = case when p_next_action is null then c.next_action
            else nullif(btrim(p_next_action), '') end,
        next_follow_up_at = case when p_clear_follow_up then null
            when p_next_follow_up_at is null then c.next_follow_up_at
            else p_next_follow_up_at end,
        internal_notes = case when p_internal_notes is null then c.internal_notes
            else nullif(btrim(p_internal_notes), '') end,
        assignee_user_id = coalesce(p_assignee_user_id, c.assignee_user_id),
        status_changed_at = case when c.status <> p_status then now()
            else c.status_changed_at end,
        join_requested_at = case when p_status = 'join_requested'
            then coalesce(c.join_requested_at, now()) else c.join_requested_at end,
        approved_at = case when p_status = 'approved'
            then coalesce(c.approved_at, now()) else c.approved_at end,
        declined_at = case when p_status = 'declined'
            then coalesce(c.declined_at, now()) else c.declined_at end
    where c.team_id = p_team_id and c.group_url = p_group_url
    returning * into v_row;
    if v_old is distinct from p_status then
        insert into discovery.private_group_case_events
            (team_id, group_url, event_type, from_status, to_status, detail)
        values (p_team_id, p_group_url, 'status_changed', v_old, p_status,
            jsonb_build_object('priority', p_priority));
    else
        insert into discovery.private_group_case_events
            (team_id, group_url, event_type, detail)
        values (p_team_id, p_group_url, 'case_updated',
            jsonb_build_object('priority', p_priority, 'next_action', v_row.next_action,
                'next_follow_up_at', v_row.next_follow_up_at));
    end if;
    return v_row;
end $$;

create or replace function discovery.add_private_group_contact(
    p_team_id uuid, p_group_url text, p_name text,
    p_role text default 'administrator',
    p_profile_url text default null,
    p_email text default null,
    p_phone text default null,
    p_notes text default null,
    p_is_primary boolean default false)
returns discovery.private_group_contacts
language plpgsql security definer set search_path = '' as $$
declare
    v_row discovery.private_group_contacts;
    v_old text;
begin
    if not discovery.fleet_is_operator(p_team_id) then
        raise exception 'fleet operator role required' using errcode = '42501';
    end if;
    perform discovery.ensure_private_group_case(p_team_id, p_group_url);
    if p_is_primary then
        update discovery.private_group_contacts set is_primary = false
        where team_id = p_team_id and group_url = p_group_url and is_primary;
    end if;
    insert into discovery.private_group_contacts
        (team_id, group_url, name, role, profile_url, email, phone, notes, is_primary)
    values (p_team_id, p_group_url, btrim(p_name), p_role,
        nullif(btrim(p_profile_url), ''), nullif(btrim(p_email), ''),
        nullif(btrim(p_phone), ''), nullif(btrim(p_notes), ''), p_is_primary)
    returning * into v_row;
    select c.status into v_old from discovery.private_group_cases c
        where c.team_id = p_team_id and c.group_url = p_group_url for update;
    update discovery.private_group_cases set
        status = 'admin_identified', status_changed_at = now()
    where team_id = p_team_id and group_url = p_group_url
      and status = 'needs_investigation';
    insert into discovery.private_group_case_events
        (team_id, group_url, event_type, detail)
    values (p_team_id, p_group_url, 'contact_added',
        jsonb_build_object('contact_id', v_row.id, 'name', v_row.name));
    if v_old = 'needs_investigation' then
        insert into discovery.private_group_case_events
            (team_id, group_url, event_type, from_status, to_status, detail)
        values (p_team_id, p_group_url, 'status_changed', v_old, 'admin_identified',
            jsonb_build_object('reason', 'contact_added'));
    end if;
    return v_row;
end $$;

create or replace function discovery.log_private_group_interaction(
    p_team_id uuid, p_group_url text, p_contact_id uuid,
    p_method text, p_direction text, p_occurred_at timestamptz,
    p_summary text, p_notes text default null, p_outcome text default null)
returns discovery.private_group_interactions
language plpgsql security definer set search_path = '' as $$
declare
    v_row discovery.private_group_interactions;
    v_old text;
begin
    if not discovery.fleet_is_operator(p_team_id) then
        raise exception 'fleet operator role required' using errcode = '42501';
    end if;
    perform discovery.ensure_private_group_case(p_team_id, p_group_url);
    if p_contact_id is not null and not exists (
        select 1 from discovery.private_group_contacts
        where id = p_contact_id and team_id = p_team_id and group_url = p_group_url
    ) then
        raise exception 'contact does not belong to case' using errcode = '22023';
    end if;
    insert into discovery.private_group_interactions
        (team_id, group_url, contact_id, method, direction, occurred_at,
         summary, notes, outcome)
    values (p_team_id, p_group_url, p_contact_id, p_method, p_direction,
        coalesce(p_occurred_at, now()), btrim(p_summary),
        nullif(btrim(p_notes), ''), nullif(btrim(p_outcome), ''))
    returning * into v_row;
    select c.status into v_old from discovery.private_group_cases c
        where c.team_id = p_team_id and c.group_url = p_group_url for update;
    update discovery.private_group_cases set
        first_contact_at = least(coalesce(first_contact_at, v_row.occurred_at),
            v_row.occurred_at),
        latest_contact_at = greatest(coalesce(latest_contact_at, v_row.occurred_at),
            v_row.occurred_at),
        status = case when status in ('needs_investigation', 'admin_identified')
            then 'contacted' else status end,
        status_changed_at = case when status in ('needs_investigation', 'admin_identified')
            then now() else status_changed_at end
    where team_id = p_team_id and group_url = p_group_url;
    insert into discovery.private_group_case_events
        (team_id, group_url, event_type, detail)
    values (p_team_id, p_group_url, 'interaction_logged',
        jsonb_build_object('interaction_id', v_row.id, 'method', p_method,
            'summary', v_row.summary));
    if v_old in ('needs_investigation', 'admin_identified') then
        insert into discovery.private_group_case_events
            (team_id, group_url, event_type, from_status, to_status, detail)
        values (p_team_id, p_group_url, 'status_changed', v_old, 'contacted',
            jsonb_build_object('reason', 'interaction_logged'));
    end if;
    return v_row;
end $$;

-- ── function privileges ───────────────────────────────────────────────────

revoke all on function
    discovery.ensure_private_group_case(uuid, text),
    discovery.admin_dashboard_stats(uuid),
    discovery.list_private_group_crm(uuid, text, text, text, text, integer, integer),
    discovery.private_group_case_detail(uuid, text),
    discovery.upsert_private_group_case(uuid, text, text, text, text, timestamptz, boolean, text, uuid),
    discovery.add_private_group_contact(uuid, text, text, text, text, text, text, text, boolean),
    discovery.log_private_group_interaction(uuid, text, uuid, text, text, timestamptz, text, text, text)
    from public, anon, authenticated;
grant execute on function
    discovery.admin_dashboard_stats(uuid),
    discovery.list_private_group_crm(uuid, text, text, text, text, integer, integer),
    discovery.private_group_case_detail(uuid, text),
    discovery.upsert_private_group_case(uuid, text, text, text, text, timestamptz, boolean, text, uuid),
    discovery.add_private_group_contact(uuid, text, text, text, text, text, text, text, boolean),
    discovery.log_private_group_interaction(uuid, text, uuid, text, text, timestamptz, text, text, text)
    to authenticated;

notify pgrst, 'reload schema';;
