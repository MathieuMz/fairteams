-- Schéma Supabase pour FairTeams
-- Toutes les tables sont dans le schéma PostgreSQL "fairteams" (configuré dans apps/api/src/lib/supabase.ts).
-- Seule l'API parle à Supabase, avec la clé service-role, qui bypass toujours RLS.
-- Il n'y a donc aucune policy : RLS est activé pour satisfaire l'advisor Supabase
-- (deny-by-default pour anon/authenticated) mais n'a aucun effet sur l'API elle-même.
-- Si un jour plusieurs organisateurs partagent l'accès via un client anon/authenticated,
-- ajouter l'auth Supabase et des policies scopées par user_id à ce moment-là.

-- Migration depuis l'ancienne version (à appliquer dans l'éditeur SQL Supabase) :
--   ALTER TABLE fairteams.competitions DROP COLUMN IF EXISTS level_min;
--   ALTER TABLE fairteams.competitions DROP COLUMN IF EXISTS level_max;
--   ALTER TABLE fairteams.competitions ADD COLUMN IF NOT EXISTS beginner_threshold int NOT NULL DEFAULT 20 CHECK (beginner_threshold BETWEEN 1 AND 100);
--   ALTER TABLE fairteams.competitions ADD COLUMN IF NOT EXISTS level_labels jsonb NOT NULL DEFAULT '[]';
--   ALTER TABLE fairteams.players DROP COLUMN IF EXISTS declared_level;
--   ALTER TABLE fairteams.competitions ADD COLUMN IF NOT EXISTS weights jsonb NOT NULL DEFAULT '{"beginner":5,"level":5,"friends":5}';
--   ALTER TABLE fairteams.competitions DROP COLUMN IF EXISTS priority;
--   DROP TABLE IF EXISTS fairteams.snapshots; -- feature retirée au profit de l'export CSV
--
-- Fix advisor "RLS Disabled in Public" / "RLS Policy Always True" (à appliquer une fois,
-- dans l'éditeur SQL Supabase — couvre les deux schémas possibles selon SUPABASE_SCHEMA) :
--   do $$
--   declare
--     s text; t text;
--   begin
--     foreach s in array array['public', 'fairteams'] loop
--       foreach t in array array['competitions', 'players', 'constraints'] loop
--         if to_regclass(format('%I.%I', s, t)) is not null then
--           execute format('alter table %I.%I enable row level security', s, t);
--           execute format('drop policy if exists %I on %I.%I', 'allow all - ' || t, s, t);
--         end if;
--       end loop;
--     end loop;
--   end $$;

create schema if not exists fairteams;
set search_path = fairteams;

create table competitions (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  num_teams int not null default 6,
  target_men int not null default 6,
  target_women int not null default 5,
  beginner_threshold int not null default 20 check (beginner_threshold between 1 and 100),
  beginner_cap int not null default 2,
  level_labels jsonb not null default '[]',
  weights jsonb not null default '{"beginner":5,"level":5,"friends":5}',
  created_at timestamptz not null default now()
);

create table players (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references competitions(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  gender text not null check (gender in ('H','F')),
  level int not null check (level between 1 and 100),
  is_captain boolean not null default false,
  team int, -- null = non assigné, sinon index 0-based de l'équipe
  created_at timestamptz not null default now()
);

create table constraints (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references competitions(id) on delete cascade,
  player1_id uuid not null references players(id) on delete cascade,
  player2_id uuid not null references players(id) on delete cascade,
  type text not null check (type in ('doit','veut','ne_veut_pas','ne_doit_pas')),
  created_at timestamptz not null default now()
);

create index on players (competition_id);
create index on constraints (competition_id);

-- RLS activé, sans policy : deny-by-default pour anon/authenticated (satisfait l'advisor
-- Supabase), sans effet sur l'API qui utilise la clé service-role (bypass RLS).
alter table competitions enable row level security;
alter table players enable row level security;
alter table constraints enable row level security;
