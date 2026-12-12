import type { FastifyInstance } from 'fastify'
import * as repo from '../lib/repo'
import type { Player, NewPlayerInput, OrganizationPlayer } from '../domain/types'
import { bestTeamForPlayer } from '../domain/balancing'

export async function register(app: FastifyInstance) {
  // GET /organizations/:id/players — tous les joueurs de l'organisation, toutes compétitions confondues
  app.get('/organizations/:id/players', async (req) => {
    const { id } = req.params as { id: string }
    return repo.listPlayersByOrganization(id)
  })

  // PATCH /players/:id — modifie les caractéristiques globales d'un joueur (nom, genre, niveau)
  app.patch('/players/:id', async (req, reply) => {
    const { id } = req.params as { id: string }
    const patch = req.body as Partial<Pick<OrganizationPlayer, 'firstName' | 'lastName' | 'gender' | 'level'>>
    await repo.updatePlayerGlobalFields(id, patch)
    return reply.status(204).send()
  })

  // POST /competitions/:slug/players  (bulk import)
  app.post('/competitions/:slug/players', async (req, reply) => {
    const { slug } = req.params as { slug: string }
    const competition = await repo.getCompetitionBySlug(slug)
    if (!competition) return reply.status(404).send({ error: 'competition not found' })

    const { players: inputs } = req.body as { players: NewPlayerInput[] }
    if (!Array.isArray(inputs) || !inputs.length) return reply.status(400).send({ error: 'players array required' })

    // Assigner automatiquement une équipe via l'algo si team est null
    const existing = await repo.listPlayers(competition.id)
    const constraints = await repo.listConstraints(competition.id)

    const toInsert = inputs.map(p => {
      if (p.team !== null && p.team !== undefined) return p
      const all = [...existing]
      const asPlayer = { ...p, id: '', competitionId: competition.id, externalId: p.externalId ?? null }
      const team = bestTeamForPlayer(asPlayer, competition, all, constraints)
      const inserted = { ...p, team }
      existing.push({ ...asPlayer, team })
      return inserted
    })

    const created = await repo.addPlayersToCompetition(competition.id, competition.organizationId, toInsert)
    return reply.status(201).send(created)
  })

  // POST /competitions/:slug/players/existing — rattache des joueurs déjà connus de
  // l'organisation (ex. inscrits sur une autre compétition) à cette compétition
  app.post('/competitions/:slug/players/existing', async (req, reply) => {
    const { slug } = req.params as { slug: string }
    const competition = await repo.getCompetitionBySlug(slug)
    if (!competition) return reply.status(404).send({ error: 'competition not found' })

    const { playerIds } = req.body as { playerIds: string[] }
    if (!Array.isArray(playerIds) || !playerIds.length) {
      return reply.status(400).send({ error: 'playerIds array required' })
    }

    const orgPlayers = await repo.listPlayersByOrganization(competition.organizationId)
    const orgPlayerById = new Map(orgPlayers.map((p) => [p.id, p]))

    const existing = await repo.listPlayers(competition.id)
    const constraints = await repo.listConstraints(competition.id)

    const entries = playerIds.flatMap((id) => {
      const op = orgPlayerById.get(id)
      if (!op) return []
      const asPlayer: Player = {
        id,
        competitionId: competition.id,
        externalId: op.externalId,
        firstName: op.firstName,
        lastName: op.lastName,
        gender: op.gender,
        level: op.level,
        isCaptain: false,
        team: null,
      }
      const team = bestTeamForPlayer(asPlayer, competition, existing, constraints)
      existing.push({ ...asPlayer, team })
      return [{ playerId: id, isCaptain: false, team }]
    })

    const created = await repo.linkExistingPlayersToCompetition(competition.id, entries)
    return reply.status(201).send(created)
  })

  // PATCH /competitions/:slug/players/:id
  app.patch('/competitions/:slug/players/:id', async (req, reply) => {
    const { slug, id } = req.params as { slug: string; id: string }
    const patch = req.body as Partial<Player>

    const competition = await repo.getCompetitionBySlug(slug)
    if (!competition) return reply.status(404).send({ error: 'competition not found' })

    const current = await repo.getCompetitionPlayer(competition.id, id)
    if (!current) return reply.status(404).send({ error: 'player not found' })

    // Deux capitaines ne peuvent jamais partager la même équipe.
    const nextIsCaptain = patch.isCaptain ?? current.isCaptain
    const nextTeam = 'team' in patch ? patch.team : current.team
    if (nextIsCaptain && nextTeam !== null && nextTeam !== undefined) {
      const siblings = await repo.listPlayers(competition.id)
      const conflict = siblings.find(
        (p) => p.id !== id && p.isCaptain && p.team === nextTeam,
      )
      if (conflict) {
        return reply.status(409).send({
          error: `${conflict.firstName} ${conflict.lastName} est déjà capitaine de l'équipe ${nextTeam + 1}`,
        })
      }
    }

    const updated = await repo.updatePlayer(competition.id, id, patch)
    return updated
  })

  // DELETE /competitions/:slug/players/:id  — retire le joueur de cette compétition uniquement
  app.delete('/competitions/:slug/players/:id', async (req, reply) => {
    const { slug, id } = req.params as { slug: string; id: string }
    const competition = await repo.getCompetitionBySlug(slug)
    if (!competition) return reply.status(404).send({ error: 'competition not found' })
    const current = await repo.getCompetitionPlayer(competition.id, id)
    if (!current) return reply.status(404).send({ error: 'player not found' })
    await repo.removePlayerFromCompetition(competition.id, id)
    return reply.status(204).send()
  })

  // POST /competitions/:slug/reset  — efface joueurs + contraintes
  app.post('/competitions/:slug/reset', async (req, reply) => {
    const { slug } = req.params as { slug: string }
    const competition = await repo.getCompetitionBySlug(slug)
    if (!competition) return reply.status(404).send({ error: 'competition not found' })
    await repo.deleteAllPlayersAndConstraints(competition.id)
    return reply.status(204).send()
  })
}
