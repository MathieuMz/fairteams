// si un troisième client consomme les mêmes types, extraire dans apps/shared

export type Gender = 'H' | 'F'
export type ConstraintType = 'doit' | 'veut' | 'ne_veut_pas' | 'ne_doit_pas'
export type Criterion = 'beginner' | 'level' | 'friends'

export type LevelLabel = { label: string; level: number }

export type CompetitionConfig = {
  numTeams: number
  targetMen: number
  targetWomen: number
  beginnerThreshold: number
  beginnerCap: number
  levelLabels: LevelLabel[]
  weights: Record<Criterion, number>
}

export type Organization = {
  id: string
  label: string
}

export type Competition = {
  id: string
  organizationId: string
  organizationLabel: string
  slug: string
  name: string
} & CompetitionConfig

export type OrganizationPlayer = {
  id: string
  externalId: string | null
  firstName: string
  lastName: string
  gender: Gender
  level: number
}

export type Player = {
  id: string
  competitionId: string
  externalId: string | null
  firstName: string
  lastName: string
  gender: Gender
  level: number
  isCaptain: boolean
  team: number | null
}

export type Constraint = {
  id: string
  competitionId: string
  player1Id: string
  player2Id: string
  type: ConstraintType
}

export type RebalanceProposal = {
  playerId: string
  from: number
  to: number
  reason: string
}

export type CompetitionData = {
  competition: Competition
  players: Player[]
  constraints: Constraint[]
}
