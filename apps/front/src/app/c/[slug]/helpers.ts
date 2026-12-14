import type { Player, CompetitionConfig, Constraint } from "@/lib/types";

export const RELATION_LABELS: Record<string, string> = {
  doit: "doit jouer avec",
  veut: "veut jouer avec",
  ne_veut_pas: "ne veut pas jouer avec",
  ne_doit_pas: "ne doit pas jouer avec",
};

export const RELATION_KIND: Record<string, "hard" | "soft"> = {
  doit: "hard",
  veut: "soft",
  ne_veut_pas: "soft",
  ne_doit_pas: "hard",
};

export const CRITERIA_LABELS: Record<string, string> = {
  beginner: "Plafond débutants",
  level: "Équilibre du niveau moyen",
  friends: "Relations entre joueurs (contraintes)",
};

export function isBeginner(p: Player, cfg: CompetitionConfig): boolean {
  return p.level <= cfg.beginnerThreshold;
}

export function computeTeamStats(
  teamIndex: number,
  cfg: CompetitionConfig,
  players: Player[],
) {
  const members = players.filter((p) => p.team === teamIndex);
  const men = members.filter((p) => p.gender === "H").length;
  const women = members.filter((p) => p.gender === "F").length;
  const levels = members.map((p) => p.level).sort((a, b) => a - b);
  const avg = levels.length
    ? levels.reduce((a, b) => a + b, 0) / levels.length
    : 0;
  const beginners = members.filter((p) => isBeginner(p, cfg)).length;
  const captain = members.find((p) => p.isCaptain);
  return { members, men, women, avg, beginners, captain };
}

export type UnmetConstraint = { constraint: Constraint; other: Player };

// Contraintes où `player` est le demandeur (player1) et qui ne sont pas respectées
// (les deux joueurs doivent être assignés pour qu'une contrainte soit jugée non respectée).
export function unmetConstraintsAsRequester(
  player: Player,
  players: Player[],
  constraints: Constraint[],
): UnmetConstraint[] {
  return constraints
    .filter((c) => c.player1Id === player.id)
    .flatMap((c) => {
      const other = players.find((p) => p.id === c.player2Id);
      if (!other || player.team === null || other.team === null) return [];
      const sameTeam = player.team === other.team;
      const wantSame = c.type === "doit" || c.type === "veut";
      const satisfied = wantSame ? sameTeam : !sameTeam;
      return satisfied ? [] : [{ constraint: c, other }];
    });
}

export function fullName(p: { firstName: string; lastName: string }): string {
  return `${p.firstName} ${p.lastName}`;
}

export function initials(p: { firstName: string; lastName: string }): string {
  return [p.firstName[0], p.lastName[0]].filter(Boolean).join("").toUpperCase();
}

export function bestTeamForPlayerFront(
  player: { gender: string; level: number; id?: string },
  cfg: CompetitionConfig,
  existingPlayers: Player[],
  constraints: Constraint[],
): number {
  // Simple scoring: prefer team with gender need and closest average level
  let best = 0;
  let bestScore = -Infinity;
  for (let t = 0; t < cfg.numTeams; t++) {
    const stats = computeTeamStats(t, cfg, existingPlayers);
    const target = player.gender === "H" ? cfg.targetMen : cfg.targetWomen;
    const current = player.gender === "H" ? stats.men : stats.women;
    const gScore = target > 0 ? (target - current) / target : -50;
    const avgDiff =
      stats.members.length > 0 ? Math.abs(stats.avg - player.level) : 0;
    const score = gScore * 3 - avgDiff;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}
