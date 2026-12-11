-- Schéma Supabase pour FairTeams
-- Toutes les tables sont dans le schéma PostgreSQL "fairteams" (configuré dans apps/api/src/lib/supabase.ts).
-- Un seul utilisateur pour l'instant : pas de RLS strict, juste des policies permissives.
-- Si un jour plusieurs organisateurs partagent l'accès, ajouter l'auth Supabase et scoper les policies par user_id.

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
-- Migration vers une base de joueurs globale (à appliquer une fois dans l'éditeur SQL Supabase) :
-- avant : players.competition_id scope chaque joueur à une seule compétition.
-- après : players est une table globale (réutilisable entre compétitions) ; competition_players
--         porte ce qui est propre à une compétition (équipe, capitaine).
-- Les lignes existantes sont fusionnées par prénom+nom (insensible à la casse/espaces), le niveau
-- devenant la moyenne arrondie des niveaux fusionnés. Si deux joueurs différents partagent
-- exactement le même prénom+nom, ils seront fusionnés à tort : à corriger manuellement après coup.
-- Les noms de contraintes FK ci-dessous supposent la convention Postgres par défaut
-- (<table>_<colonne>_fkey) ; vérifier avec \d fairteams.constraints si une étape échoue.
--
--
-- Pour ajouter une nouvelle organisation plus tard :
--   insert into fairteams.organizations (label) values ('Nom de la nouvelle org');

create schema if not exists fairteams;
set search_path = fairteams;

create table organizations (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  created_at timestamptz not null default now()
);

create table competitions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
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

-- Table globale : un joueur existe indépendamment des compétitions, ses caractéristiques
-- (nom, genre, niveau) sont donc partagées entre toutes les compétitions où il apparaît.
create table players (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  external_id text, -- identifiant optionnel venant d'un autre système (ex. colonne "id" d'un CSV d'import), sert à relier un joueur déjà connu plutôt que d'en recréer un ; unique seulement au sein d'une organisation (cf. contrainte ci-dessous)
  first_name text not null,
  last_name text not null,
  gender text not null check (gender in ('H','F')),
  level int not null check (level between 1 and 100),
  created_at timestamptz not null default now(),
  unique (organization_id, external_id)
);

-- Table de jointure : ce qui est propre à une compétition donnée pour un joueur (équipe, capitaine).
create table competition_players (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references competitions(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  is_captain boolean not null default false,
  team int, -- null = non assigné, sinon index 0-based de l'équipe
  created_at timestamptz not null default now(),
  unique (competition_id, player_id)
);

create table constraints (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references competitions(id) on delete cascade,
  player1_id uuid not null references players(id) on delete cascade,
  player2_id uuid not null references players(id) on delete cascade,
  type text not null check (type in ('doit','veut','ne_veut_pas','ne_doit_pas')),
  created_at timestamptz not null default now()
);

create index on competitions (organization_id);
create index on players (organization_id);
create index on competition_players (competition_id);
create index on competition_players (player_id);
create index on constraints (competition_id);

-- Policies permissives (pas d'auth pour l'instant) — à resserrer si l'app devient multi-utilisateur
alter table organizations enable row level security;
alter table competitions enable row level security;
alter table players enable row level security;
alter table competition_players enable row level security;
alter table constraints enable row level security;

create policy "allow all - organizations" on organizations for all using (true) with check (true);
create policy "allow all - competitions" on competitions for all using (true) with check (true);
create policy "allow all - players" on players for all using (true) with check (true);
create policy "allow all - competition_players" on competition_players for all using (true) with check (true);
create policy "allow all - constraints" on constraints for all using (true) with check (true);
