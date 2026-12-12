import { supabase } from "./supabase";
import { generateUniqueSlug } from "./slug";
import type {
  Competition,
  CompetitionConfig,
  Organization,
  OrganizationPlayer,
  Player,
  NewPlayerInput,
  Constraint,
  Gender,
  ConstraintType,
  Criterion,
  LevelLabel,
} from "../domain/types";

const PLAYER_SELECT = "id, is_captain, team, player:players(*)";
const COMPETITION_SELECT = "*, organization:organizations(label)";

// ---------- helpers camelCase <-> snake_case ----------

function toComp(row: Record<string, unknown>): Competition {
  const organization = row.organization as Record<string, unknown>;
  return {
    id: row.id as string,
    organizationId: row.organization_id as string,
    organizationLabel: organization.label as string,
    slug: row.slug as string,
    name: row.name as string,
    numTeams: row.num_teams as number,
    targetMen: row.target_men as number,
    targetWomen: row.target_women as number,
    beginnerThreshold: row.beginner_threshold as number,
    beginnerCap: row.beginner_cap as number,
    levelLabels: row.level_labels as LevelLabel[],
    weights: row.weights as Record<Criterion, number>,
  };
}

// `row` is a competition_players row joined with its global player (player:players(*))
function toPlayer(row: Record<string, unknown>): Player {
  const player = row.player as Record<string, unknown>;
  return {
    id: player.id as string,
    competitionId: row.competition_id as string,
    externalId: (player.external_id as string | null) ?? null,
    firstName: player.first_name as string,
    lastName: player.last_name as string,
    gender: player.gender as Gender,
    level: player.level as number,
    isCaptain: row.is_captain as boolean,
    team: row.team as number | null,
  };
}

function toConstraint(row: Record<string, unknown>): Constraint {
  return {
    id: row.id as string,
    competitionId: row.competition_id as string,
    player1Id: row.player1_id as string,
    player2Id: row.player2_id as string,
    type: row.type as ConstraintType,
  };
}

function defaultConfig(): Omit<CompetitionConfig, never> {
  return {
    numTeams: 6,
    targetMen: 6,
    targetWomen: 5,
    beginnerThreshold: 20,
    beginnerCap: 2,
    levelLabels: [],
    weights: { beginner: 5, level: 5, friends: 5 },
  };
}

// ---------- organizations ----------

export async function listOrganizations(): Promise<Organization[]> {
  const { data, error } = await supabase
    .from("organizations")
    .select("id, label")
    .order("label");
  if (error) throw error;
  return (data ?? []).map((row) => ({ id: row.id as string, label: row.label as string }));
}

// Tous les joueurs de l'organisation, toutes compétitions confondues (gestion des niveaux).
export async function listPlayersByOrganization(
  organizationId: string,
): Promise<OrganizationPlayer[]> {
  const { data, error } = await supabase
    .from("players")
    .select("id, external_id, first_name, last_name, gender, level")
    .eq("organization_id", organizationId)
    .order("first_name");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id as string,
    externalId: (row.external_id as string | null) ?? null,
    firstName: row.first_name as string,
    lastName: row.last_name as string,
    gender: row.gender as Gender,
    level: row.level as number,
  }));
}

export async function updatePlayerGlobalFields(
  playerId: string,
  patch: Partial<Pick<OrganizationPlayer, "firstName" | "lastName" | "gender" | "level">>,
): Promise<void> {
  const update: Record<string, unknown> = {};
  if (patch.firstName !== undefined) update.first_name = patch.firstName;
  if (patch.lastName !== undefined) update.last_name = patch.lastName;
  if (patch.gender !== undefined) update.gender = patch.gender;
  if (patch.level !== undefined) update.level = patch.level;
  if (!Object.keys(update).length) return;
  const { error } = await supabase.from("players").update(update).eq("id", playerId);
  if (error) throw error;
}

// ---------- competitions ----------

export async function createCompetition(
  name: string,
  organizationId: string,
  cfg?: Partial<CompetitionConfig>,
): Promise<Competition> {
  const slug = await generateUniqueSlug();
  const merged = { ...defaultConfig(), ...cfg };
  const { data, error } = await supabase
    .from("competitions")
    .insert({
      organization_id: organizationId,
      slug,
      name,
      num_teams: merged.numTeams,
      target_men: merged.targetMen,
      target_women: merged.targetWomen,
      beginner_threshold: merged.beginnerThreshold,
      beginner_cap: merged.beginnerCap,
      level_labels: merged.levelLabels,
      weights: merged.weights,
    })
    .select(COMPETITION_SELECT)
    .single();
  if (error) throw error;
  return toComp(data);
}

export async function getCompetitionBySlug(
  slug: string,
): Promise<Competition | null> {
  const { data, error } = await supabase
    .from("competitions")
    .select(COMPETITION_SELECT)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  return data ? toComp(data) : null;
}

export async function updateCompetitionConfig(
  slug: string,
  cfg: CompetitionConfig,
): Promise<Competition> {
  const { data, error } = await supabase
    .from("competitions")
    .update({
      num_teams: cfg.numTeams,
      target_men: cfg.targetMen,
      target_women: cfg.targetWomen,
      beginner_threshold: cfg.beginnerThreshold,
      beginner_cap: cfg.beginnerCap,
      level_labels: cfg.levelLabels,
      weights: cfg.weights,
    })
    .eq("slug", slug)
    .select(COMPETITION_SELECT)
    .single();
  if (error) throw error;
  return toComp(data);
}

// ---------- players ----------

export async function listPlayers(competitionId: string): Promise<Player[]> {
  const { data, error } = await supabase
    .from("competition_players")
    .select(PLAYER_SELECT)
    .eq("competition_id", competitionId)
    .order("created_at");
  if (error) throw error;
  return (data ?? []).map((row) => toPlayer({ ...row, competition_id: competitionId }));
}

export async function getCompetitionPlayer(
  competitionId: string,
  playerId: string,
): Promise<Player | null> {
  const { data, error } = await supabase
    .from("competition_players")
    .select(PLAYER_SELECT)
    .eq("competition_id", competitionId)
    .eq("player_id", playerId)
    .maybeSingle();
  if (error) throw error;
  return data ? toPlayer({ ...data, competition_id: competitionId }) : null;
}

export async function addPlayersToCompetition(
  competitionId: string,
  organizationId: string,
  inputs: NewPlayerInput[],
): Promise<Player[]> {
  if (!inputs.length) return [];

  const externalIds = inputs
    .map((p) => p.externalId)
    .filter((id): id is string => !!id);
  const existingByExternalId = new Map<string, Record<string, unknown>>();
  if (externalIds.length) {
    const { data, error } = await supabase
      .from("players")
      .select("*")
      .eq("organization_id", organizationId)
      .in("external_id", externalIds);
    if (error) throw error;
    for (const row of data ?? []) {
      existingByExternalId.set(row.external_id as string, row);
    }
  }

  const toCreate = inputs.filter(
    (p) => !p.externalId || !existingByExternalId.has(p.externalId),
  );
  let created: Record<string, unknown>[] = [];
  if (toCreate.length) {
    const rows = toCreate.map((p) => ({
      organization_id: organizationId,
      external_id: p.externalId ?? null,
      first_name: p.firstName,
      last_name: p.lastName,
      gender: p.gender,
      level: p.level,
    }));
    const { data, error } = await supabase.from("players").insert(rows).select();
    if (error) throw error;
    created = data ?? [];
  }

  let createdIdx = 0;
  const resolvedPlayerIds = inputs.map((p) => {
    const existing = p.externalId ? existingByExternalId.get(p.externalId) : undefined;
    return existing ? (existing.id as string) : (created[createdIdx++].id as string);
  });

  // A resolved player may already be linked to this competition (e.g. re-importing a CSV
  // whose externalId was already added here) — skip those instead of violating the
  // (competition_id, player_id) unique constraint.
  const { data: already, error: alreadyErr } = await supabase
    .from("competition_players")
    .select("player_id")
    .eq("competition_id", competitionId)
    .in("player_id", resolvedPlayerIds);
  if (alreadyErr) throw alreadyErr;
  const alreadyLinked = new Set((already ?? []).map((r) => r.player_id as string));

  const joinRows = inputs
    .map((p, i) => ({
      competition_id: competitionId,
      player_id: resolvedPlayerIds[i],
      is_captain: p.isCaptain,
      team: p.team,
    }))
    .filter((row) => !alreadyLinked.has(row.player_id));

  if (joinRows.length) {
    const { error } = await supabase.from("competition_players").insert(joinRows);
    if (error) throw error;
  }

  const { data, error } = await supabase
    .from("competition_players")
    .select(PLAYER_SELECT)
    .eq("competition_id", competitionId)
    .in("player_id", resolvedPlayerIds);
  if (error) throw error;
  return (data ?? []).map((row) => toPlayer({ ...row, competition_id: competitionId }));
}

// Rattache des joueurs globaux déjà existants (d'une autre compétition de l'organisation)
// à cette compétition, sans créer de nouvelle ligne dans `players`.
export async function linkExistingPlayersToCompetition(
  competitionId: string,
  entries: { playerId: string; isCaptain: boolean; team: number | null }[],
): Promise<Player[]> {
  if (!entries.length) return [];

  const playerIds = entries.map((e) => e.playerId);
  const { data: already, error: alreadyErr } = await supabase
    .from("competition_players")
    .select("player_id")
    .eq("competition_id", competitionId)
    .in("player_id", playerIds);
  if (alreadyErr) throw alreadyErr;
  const alreadyLinked = new Set((already ?? []).map((r) => r.player_id as string));

  const joinRows = entries
    .filter((e) => !alreadyLinked.has(e.playerId))
    .map((e) => ({
      competition_id: competitionId,
      player_id: e.playerId,
      is_captain: e.isCaptain,
      team: e.team,
    }));

  if (joinRows.length) {
    const { error } = await supabase.from("competition_players").insert(joinRows);
    if (error) throw error;
  }

  const { data, error } = await supabase
    .from("competition_players")
    .select(PLAYER_SELECT)
    .eq("competition_id", competitionId)
    .in("player_id", playerIds);
  if (error) throw error;
  return (data ?? []).map((row) => toPlayer({ ...row, competition_id: competitionId }));
}

export async function updatePlayer(
  competitionId: string,
  playerId: string,
  patch: Partial<Player>,
): Promise<Player> {
  const globalUpdate: Record<string, unknown> = {};
  if (patch.firstName !== undefined) globalUpdate.first_name = patch.firstName;
  if (patch.lastName !== undefined) globalUpdate.last_name = patch.lastName;
  if (patch.gender !== undefined) globalUpdate.gender = patch.gender;
  if (patch.level !== undefined) globalUpdate.level = patch.level;
  if (Object.keys(globalUpdate).length) {
    const { error } = await supabase
      .from("players")
      .update(globalUpdate)
      .eq("id", playerId);
    if (error) throw error;
  }

  const compUpdate: Record<string, unknown> = {};
  if (patch.isCaptain !== undefined) compUpdate.is_captain = patch.isCaptain;
  if ("team" in patch) compUpdate.team = patch.team;
  if (Object.keys(compUpdate).length) {
    const { error } = await supabase
      .from("competition_players")
      .update(compUpdate)
      .eq("competition_id", competitionId)
      .eq("player_id", playerId);
    if (error) throw error;
  }

  const updated = await getCompetitionPlayer(competitionId, playerId);
  if (!updated) throw new Error("player not found after update");
  return updated;
}

// Retire un joueur de cette compétition (son profil global et sa présence dans
// d'autres compétitions sont conservés) et supprime ses contraintes locales à celle-ci.
export async function removePlayerFromCompetition(
  competitionId: string,
  playerId: string,
): Promise<void> {
  const { error: e1 } = await supabase
    .from("constraints")
    .delete()
    .eq("competition_id", competitionId)
    .or(`player1_id.eq.${playerId},player2_id.eq.${playerId}`);
  if (e1) throw e1;
  const { error: e2 } = await supabase
    .from("competition_players")
    .delete()
    .eq("competition_id", competitionId)
    .eq("player_id", playerId);
  if (e2) throw e2;
}

export async function deleteAllPlayersAndConstraints(
  competitionId: string,
): Promise<void> {
  const { error: e1 } = await supabase
    .from("constraints")
    .delete()
    .eq("competition_id", competitionId);
  if (e1) throw e1;
  // only removes this competition's roster link — global players survive for reuse elsewhere
  const { error: e2 } = await supabase
    .from("competition_players")
    .delete()
    .eq("competition_id", competitionId);
  if (e2) throw e2;
}

// ---------- constraints ----------

export async function listConstraints(
  competitionId: string,
): Promise<Constraint[]> {
  const { data, error } = await supabase
    .from("constraints")
    .select("*")
    .eq("competition_id", competitionId)
    .order("created_at");
  if (error) throw error;
  return (data ?? []).map(toConstraint);
}

export async function createConstraint(
  competitionId: string,
  input: Omit<Constraint, "id" | "competitionId">,
): Promise<Constraint> {
  const { data, error } = await supabase
    .from("constraints")
    .insert({
      competition_id: competitionId,
      player1_id: input.player1Id,
      player2_id: input.player2Id,
      type: input.type,
    })
    .select()
    .single();
  if (error) throw error;
  return toConstraint(data);
}

export async function updateConstraint(
  id: string,
  type: ConstraintType,
): Promise<Constraint> {
  const { data, error } = await supabase
    .from("constraints")
    .update({ type })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return toConstraint(data);
}

export async function deleteConstraint(id: string): Promise<void> {
  const { error } = await supabase.from("constraints").delete().eq("id", id);
  if (error) throw error;
}
