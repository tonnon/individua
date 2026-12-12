/**
 * Camada de dados do app (sem backend). Funções
 * assíncronas com a mesma semântica das antigas queries/RPCs, mas
 * servidas pelo banco mock local.
 */

import { ACHIEVEMENTS, COLLECTION_ITEMS } from '@/lib/mock/catalog'
import { latency, readDb, writeDb } from '@/lib/mock/db'
import * as rules from '@/lib/mock/rules'
import type { BoardConfigRow, MissionRecurrence, ProfileRow, VirtueMap } from '@/lib/database.types'

const byNewest = (a: { created_at: string }, b: { created_at: string }) =>
  b.created_at.localeCompare(a.created_at)

// ————— perfil —————

export type ProfileUpdate = Partial<
  Pick<
    ProfileRow,
    | 'username'
    | 'avatar_url'
    | 'leaderboard_opt_in'
    | 'trello_token'
    | 'trello_member_id'
    | 'ai_api_key'
  >
>

export async function getProfile(userId: string) {
  await latency()
  return readDb((db) => {
    if (db.profile.id !== userId) throw new Error('perfil não encontrado')
    return db.profile
  })
}

/** Só as colunas editáveis pelo usuário (XP/moedas mudam pelas regras). */
export async function updateProfile(userId: string, patch: ProfileUpdate) {
  await latency()
  return writeDb((db) => {
    if (db.profile.id !== userId) throw new Error('perfil não encontrado')
    Object.assign(db.profile, patch, { updated_at: new Date().toISOString() })
    return db.profile
  })
}

// ————— missões —————

export interface MissionInsert {
  title: string
  description: string | null
  virtue_weights: VirtueMap
  xp_base: number
  coin_base: number
  recurrence: MissionRecurrence
  due_at: string | null
}

export async function listPendingMissions(userId: string) {
  await latency()
  return readDb((db) =>
    db.missions.filter((m) => m.user_id === userId && m.status === 'pending').sort(byNewest),
  )
}

export async function createMission(userId: string, input: MissionInsert) {
  await latency()
  return writeDb((db) => {
    const mission = {
      ...input,
      id: rules.newId(),
      user_id: userId,
      status: 'pending' as const,
      completed_at: null,
      created_at: new Date().toISOString(),
    }
    db.missions.push(mission)
    return mission
  })
}

export async function deleteMission(missionId: string) {
  await latency()
  writeDb((db) => {
    db.missions = db.missions.filter((m) => m.id !== missionId)
  })
}

// ————— atividades —————

export async function listActivities(userId: string, limit = 300) {
  await latency()
  return readDb((db) =>
    db.activities
      .filter((a) => a.user_id === userId)
      .sort(byNewest)
      .slice(0, limit),
  )
}

/** Quais chaves de idempotência do Trello já foram registradas. */
export async function knownTrelloKeys(keys: string[]): Promise<Set<string>> {
  const wanted = new Set(keys)
  return new Set(
    readDb((db) =>
      db.activities
        .map((a) => a.trello_action_id)
        .filter((key): key is string => key !== null && wanted.has(key)),
    ),
  )
}

export async function recordActivity(input: rules.RecordActivityInput) {
  await latency()
  return writeDb((db) => rules.recordActivity(db, input))
}

// ————— conquistas —————

export async function listAchievements() {
  await latency()
  return structuredClone(ACHIEVEMENTS)
}

export async function listUserAchievements(userId: string) {
  await latency()
  return readDb((db) => db.userAchievements.filter((u) => u.user_id === userId))
}

export async function syncAchievements() {
  await latency()
  return writeDb((db) => rules.syncAchievements(db))
}

// ————— coleção —————

export async function listCollectionItems(codes?: string[]) {
  await latency()
  const items = codes ? COLLECTION_ITEMS.filter((i) => codes.includes(i.code)) : COLLECTION_ITEMS
  return structuredClone(items)
}

export async function listUserItems(userId: string) {
  await latency()
  return readDb((db) => db.userItems.filter((u) => u.user_id === userId))
}

export async function getActiveSpecialMission(userId: string) {
  await latency()
  return readDb(
    (db) =>
      db.specialMissions
        .filter((m) => m.user_id === userId && m.status === 'active')
        .sort(byNewest)[0] ?? null,
  )
}

export async function syncSpecialMissions() {
  await latency()
  return writeDb((db) => rules.syncSpecialMissions(db))
}

// ————— loja do tempo —————

export interface RewardInsert {
  title: string
  description: string | null
  cost_coins: number
}

export async function listActiveRewards(userId: string) {
  await latency()
  return readDb((db) =>
    db.rewards
      .filter((r) => r.user_id === userId && r.active)
      .sort((a, b) => a.cost_coins - b.cost_coins),
  )
}

export async function createReward(userId: string, input: RewardInsert) {
  await latency()
  return writeDb((db) => {
    const reward = {
      ...input,
      id: rules.newId(),
      user_id: userId,
      active: true,
      created_at: new Date().toISOString(),
    }
    db.rewards.push(reward)
    return reward
  })
}

export async function deleteReward(rewardId: string) {
  await latency()
  writeDb((db) => {
    db.rewards = db.rewards.filter((r) => r.id !== rewardId)
  })
}

export async function redeemReward(rewardId: string) {
  await latency()
  return writeDb((db) => rules.redeemReward(db, rewardId))
}

// ————— arena —————

export async function getLeaderboard(limit = 20, offset = 0) {
  await latency()
  return readDb((db) => rules.getLeaderboard(db, limit, offset))
}

export async function getMyRank() {
  await latency()
  return readDb((db) => rules.getMyRank(db))
}

// ————— boards do Trello gamificados —————

export interface BoardConfigUpsert {
  trello_board_id: string
  board_name: string
  done_list_id: string | null
  xp_multiplier: number
  active: boolean
}

export async function listBoardConfigs(userId: string) {
  await latency()
  return readDb((db) => db.boardsConfig.filter((c) => c.user_id === userId))
}

/** Upsert por (usuário, board) — mesmo onConflict de antes. */
export async function upsertBoardConfig(userId: string, input: BoardConfigUpsert) {
  await latency()
  return writeDb((db) => {
    const existing = db.boardsConfig.find(
      (c) => c.user_id === userId && c.trello_board_id === input.trello_board_id,
    )
    if (existing) {
      Object.assign(existing, input)
      return existing
    }
    const config: BoardConfigRow = {
      ...input,
      id: rules.newId(),
      user_id: userId,
      trello_webhook_id: null,
      created_at: new Date().toISOString(),
    }
    db.boardsConfig.push(config)
    return config
  })
}

export async function setBoardWebhook(configId: string, webhookId: string | null) {
  await latency()
  writeDb((db) => {
    const config = db.boardsConfig.find((c) => c.id === configId)
    if (config) config.trello_webhook_id = webhookId
  })
}
