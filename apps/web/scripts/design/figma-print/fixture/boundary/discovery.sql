-- The discovery schema as this repository meets it (docs/FIGMA_PRINT.md §3.5).
--
-- `discovery` belongs to taruu-agents and its own migration ledger
-- (docs/DATA-ACCESS.md, "Two schemas, one database"), so nothing in this
-- repository creates it. Two things here still need it: the repository's own
-- migration 20260816122612_0052_admin_analytics_private_group_crm.sql builds
-- on its tables and role helpers, and the site reads `discovery.sources` and
-- `discovery.topics` through the API (apps/web/src/lib/supabase/types.ts,
-- `discovery`). The print backend creates this stand-in before the
-- repository's migrations, so they replay unchanged on an empty database, and
-- exposes the schema to the API as production does.
--
-- Each table carries the columns of the discovery ledger that those two
-- readers name, with that ledger's types, defaults and checks (taruu-agents
-- discovery/supabase/migrations 0001, 0002, 0004, 0007, 0012, 0023); a
-- column neither reader names is left out.

create schema if not exists discovery;
grant usage on schema discovery to service_role, authenticated;

create or replace function discovery.touch_updated_at() returns trigger
language plpgsql as $$
begin
    new.updated_at = now();
    return new;
end $$;

create table discovery.municipalities (
    slug        text primary key,
    name_he     text not null,
    name_en     text,
    district    text,
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now()
);

create table discovery.groups (
    id                 uuid primary key default gen_random_uuid(),
    municipality_slug  text not null references discovery.municipalities(slug) on delete cascade,
    name               text not null,
    url                text not null unique,
    kind               text not null default 'other',
    member_count       integer check (member_count is null or member_count >= 0),
    is_public          boolean,
    relevance          real not null default 0 check (relevance between 0 and 1),
    why                text not null default '',
    posts_per_week     real,
    hotness            real not null default 0 check (hotness between 0 and 1),
    first_seen         timestamptz not null default now(),
    last_seen          timestamptz not null default now()
);

create table discovery.topics (
    id                 uuid primary key default gen_random_uuid(),
    municipality_slug  text not null references discovery.municipalities(slug) on delete cascade,
    title_he           text not null,
    category           text not null default 'other',
    urgency            real not null default 0 check (urgency between 0 and 1),
    summary            text not null default '',
    source_group_url   text,
    evidence_excerpt   text not null default '',
    sample_size        integer not null default 0 check (sample_size >= 0),
    discussion_count   integer not null default 0 check (discussion_count >= 0),
    post_count         integer not null default 0,
    comments_count     integer not null default 0,
    reactions          jsonb not null default '{}'::jsonb,
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now(),
    unique (municipality_slug, title_he)
);

create table discovery.municipality_activity (
    municipality_slug  text primary key references discovery.municipalities(slug) on delete cascade,
    groups_found       integer not null default 0,
    posts_sampled      integer not null default 0,
    activity_score     real not null default 0 check (activity_score between 0 and 1),
    computed_at        timestamptz not null default now()
);

create table discovery.sources (
    id                 uuid primary key default gen_random_uuid(),
    municipality_slug  text not null references discovery.municipalities(slug) on delete cascade,
    type               text not null check (type in ('facebook_page', 'facebook_group', 'municipality')),
    url                text not null unique,
    name               text not null default '',
    enabled            boolean not null default true,
    status             text not null default 'idle' check (status in ('idle', 'ok', 'error', 'checkpoint_abort')),
    last_run_at        timestamptz,
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now()
);

create table discovery.group_municipalities (
    group_url          text not null references discovery.groups(url) on delete cascade,
    municipality_slug  text not null references discovery.municipalities(slug) on delete cascade,
    first_seen         timestamptz not null default now(),
    last_seen          timestamptz not null default now(),
    primary key (group_url, municipality_slug)
);

create table discovery.fleet_teams (
    id            uuid primary key default gen_random_uuid(),
    slug          text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{0,62}$'),
    display_name  text not null,
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now()
);

create table discovery.fleet_members (
    team_id     uuid not null references discovery.fleet_teams(id) on delete cascade,
    user_id     uuid not null,
    role        text not null default 'worker' check (role in ('viewer', 'worker', 'operator', 'admin')),
    created_at  timestamptz not null default now(),
    primary key (team_id, user_id)
);

create table discovery.fleet_jobs (
    id            uuid primary key default gen_random_uuid(),
    team_id       uuid not null references discovery.fleet_teams(id) on delete cascade,
    status        text not null default 'queued'
        check (status in ('queued', 'leased', 'running', 'retry_wait', 'succeeded', 'failed', 'cancelled')),
    completed_at  timestamptz,
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now()
);

create table discovery.fleet_group_sample_state (
    team_id                 uuid not null references discovery.fleet_teams(id) on delete cascade,
    group_url               text not null,
    coverage_disposition    text not null default 'untouched',
    first_usable_sample_at  timestamptz,
    last_attempt_at         timestamptz,
    last_usable_sample_at   timestamptz,
    updated_at              timestamptz not null default now(),
    primary key (team_id, group_url)
);

create or replace function discovery.fleet_is_member(p_team_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from discovery.fleet_members m
        where m.team_id = p_team_id and m.user_id = auth.uid()
    );
$$;

create or replace function discovery.fleet_is_operator(p_team_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from discovery.fleet_members m
        where m.team_id = p_team_id and m.user_id = auth.uid() and m.role in ('operator', 'admin')
    );
$$;

-- The site reads through the service role only.
grant select on all tables in schema discovery to service_role;
