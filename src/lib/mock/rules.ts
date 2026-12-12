/**
 * Regras do "servidor", agora rodando no próprio navegador. Funções
 * puras sobre o estado do banco mock (mutam `db` e devolvem o
 * resultado) — mesmo comportamento dos antigos RPCs do Postgres:
 * idempotência, streak, saldo, conquistas e missões especiais.
 */

import { isoDate } from '@/features/gamification/engine/architect'
import { RARITY_META, RARITY_ORDER } from '@/features/gamification/engine/collection'
import { VIRTUE_CODES } from '@/features/gamification/engine/virtues'
import { xpForLevel } from '@/features/gamification/engine/xp-curve'
import { ACHIEVEMENTS, COLLECTION_ITEMS, LEADERBOARD_BOTS } from '@/lib/mock/catalog'
import type {
  ActivityRow,
  ActivitySource,
  BoardConfigRow,
  LeaderboardEntry,
  MissionRow,
  ProfileRow,
  RewardRedemptionRow,
  RewardRow,
  SpecialMissionRow,
  UserAchievementRow,
  UserItemRow,
  VirtueMap,
} from '@/lib/database.types'

export interface MockDb {
  version: number
  profile: ProfileRow
  missions: MissionRow[]
  activities: ActivityRow[]
  rewards: RewardRow[]
  redemptions: RewardRedemptionRow[]
  userAchievements: UserAchievementRow[]
  userItems: UserItemRow[]
  specialMissions: SpecialMissionRow[]
  boardsConfig: BoardConfigRow[]
}

const DAY_MS = 24 * 60 * 60 * 1000

export function newId(): string {
  return crypto.randomUUID()
}

export interface RecordActivityInput {
  source: ActivitySource
  trelloActionId: string | null
  missionId: string | null
  trelloBoardId: string | null
  cardId: string
  cardName: string
  type: string
  xp: number
  coins: number
  virtueDeltas: VirtueMap
}

/**
 * Registra uma conclusão e aplica os efeitos no perfil. Devolve null
 * quando já foi registrada (mesma action do Trello, ou missão já
 * concluída hoje) — nesse caso nada muda.
 */
export function recordActivity(
  db: MockDb,
  input: RecordActivityInput,
  now = new Date(),
): ActivityRow | null {
  const today = isoDate(now)

  const duplicate =
    input.source === 'trello'
      ? db.activities.some((a) => a.trello_action_id === input.trelloActionId)
      : input.missionId !== null &&
        db.activities.some((a) => a.mission_id === input.missionId && a.occurred_on === today)
  if (duplicate) return null

  const xp = Math.max(0, Math.round(input.xp))
  const coins = Math.max(0, Math.round(input.coins))

  const activity: ActivityRow = {
    id: newId(),
    user_id: db.profile.id,
    source: input.source,
    trello_action_id: input.source === 'trello' ? input.trelloActionId : null,
    mission_id: input.missionId,
    trello_board_id: input.trelloBoardId,
    card_id: input.cardId,
    card_name: input.cardName,
    type: input.type,
    xp_awarded: xp,
    coins_awarded: coins,
    virtue_deltas: { ...input.virtueDeltas },
    occurred_on: today,
    created_at: now.toISOString(),
  }
  db.activities.push(activity)

  const profile = db.profile
  const yesterday = isoDate(new Date(now.getTime() - DAY_MS))
  const streak =
    profile.last_activity_date === today
      ? profile.streak_count
      : profile.last_activity_date === yesterday
        ? profile.streak_count + 1
        : 1

  profile.xp += xp
  profile.coins += coins
  for (const code of VIRTUE_CODES) {
    profile[code] += Math.round(input.virtueDeltas[code] ?? 0)
  }
  profile.streak_count = streak
  profile.longest_streak = Math.max(profile.longest_streak, streak)
  profile.last_activity_date = today
  profile.updated_at = now.toISOString()

  if (input.missionId) {
    const mission = db.missions.find((m) => m.id === input.missionId)
    if (mission && mission.recurrence === 'none') {
      mission.status = 'completed'
      mission.completed_at = now.toISOString()
    }
  }

  return activity
}

/** Desconta as moedas e registra o resgate (erro se não houver saldo). */
export function redeemReward(db: MockDb, rewardId: string, now = new Date()): RewardRedemptionRow {
  const reward = db.rewards.find((r) => r.id === rewardId && r.active)
  if (!reward) throw new Error('recompensa não encontrada ou inativa')
  if (db.profile.coins < reward.cost_coins) throw new Error('saldo insuficiente')

  db.profile.coins -= reward.cost_coins
  const redemption: RewardRedemptionRow = {
    id: newId(),
    user_id: db.profile.id,
    reward_id: reward.id,
    coins_spent: reward.cost_coins,
    redeemed_at: now.toISOString(),
  }
  db.redemptions.push(redemption)
  return redemption
}

function rankedPlayers(db: MockDb) {
  const players = [...LEADERBOARD_BOTS.map((b) => ({ ...b, avatar_url: null as string | null }))]
  if (db.profile.leaderboard_opt_in) {
    players.push({
      user_id: db.profile.id,
      username: db.profile.username ?? 'Você',
      avatar_url: db.profile.avatar_url,
      xp: db.profile.xp,
    })
  }
  return players.sort((a, b) => b.xp - a.xp)
}

/** Ranking público com dense rank (empates dividem a posição). */
export function getLeaderboard(db: MockDb, limit = 20, offset = 0): LeaderboardEntry[] {
  let rank = 0
  let lastXp: number | null = null
  const entries = rankedPlayers(db).map((player) => {
    if (player.xp !== lastXp) {
      rank += 1
      lastXp = player.xp
    }
    return { ...player, rnk: rank }
  })
  return entries.slice(offset, offset + limit)
}

export function getMyRank(db: MockDb): number {
  return rankedPlayers(db).filter((p) => p.xp > db.profile.xp).length + 1
}

/** Conclusões em nível de card/missão (itens de checklist não contam). */
function cardLevel(activities: ActivityRow[]) {
  return activities.filter((a) => a.type !== 'trello_checkitem_done')
}

/**
 * Reavalia as condições das conquistas, desbloqueia as atingidas,
 * credita o XP bônus e devolve os codes recém-desbloqueados.
 */
export function syncAchievements(db: MockDb, now = new Date()): string[] {
  const cards = cardLevel(db.activities)
  const total = cards.length
  const hours = cards.map((a) => new Date(a.created_at).getHours())

  const perDay = new Map<string, number>()
  for (const a of cards) perDay.set(a.occurred_on, (perDay.get(a.occurred_on) ?? 0) + 1)

  const punctual = db.activities.filter((a) => {
    const mission = a.mission_id ? db.missions.find((m) => m.id === a.mission_id) : undefined
    return mission?.due_at != null && a.created_at <= mission.due_at
  }).length

  const boards = new Set(cards.map((a) => a.trello_board_id).filter(Boolean)).size

  const met: Record<string, boolean> = {
    'first-mission': total >= 1,
    'ten-cards': total >= 10,
    'fifty-cards': total >= 50,
    'hundred-cards': total >= 100,
    'streak-7': db.profile.longest_streak >= 7,
    'streak-30': db.profile.longest_streak >= 30,
    'early-bird': hours.some((h) => h < 9),
    'night-owl': hours.some((h) => h >= 23),
    marathon: [...perDay.values()].some((count) => count >= 5),
    punctual: punctual >= 10,
    'multi-board': boards >= 3,
    'level-10': db.profile.xp >= xpForLevel(10),
  }

  const unlocked = new Set(db.userAchievements.map((u) => u.achievement_code))
  const fresh = ACHIEVEMENTS.filter((a) => met[a.code] && !unlocked.has(a.code))

  for (const achievement of fresh) {
    db.userAchievements.push({
      user_id: db.profile.id,
      achievement_code: achievement.code,
      unlocked_at: now.toISOString(),
    })
    db.profile.xp += achievement.xp_reward
  }

  return fresh.map((a) => a.code)
}

/**
 * Avalia a missão especial ativa (conclui ou expira) e, sem missão
 * ativa, o Arquiteto emite a próxima: raridade crescente, depois code.
 * Devolve os codes de itens recém-desbloqueados.
 */
export function syncSpecialMissions(db: MockDb, now = new Date()): string[] {
  const unlocked: string[] = []
  const active = db.specialMissions
    .filter((m) => m.status === 'active')
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]

  if (active) {
    const windowEnd = Math.min(now.getTime(), new Date(active.expires_at).getTime())
    const progress = cardLevel(db.activities).filter((a) => {
      const at = new Date(a.created_at).getTime()
      return at >= new Date(active.created_at).getTime() && at <= windowEnd
    }).length

    if (progress >= active.goal_count) {
      active.status = 'completed'
      if (!db.userItems.some((u) => u.item_code === active.item_code)) {
        db.userItems.push({
          user_id: db.profile.id,
          item_code: active.item_code,
          unlocked_at: now.toISOString(),
        })
        const item = COLLECTION_ITEMS.find((i) => i.code === active.item_code)
        db.profile.xp += item?.xp_reward ?? 0
        unlocked.push(active.item_code)
      }
    } else if (now.getTime() > new Date(active.expires_at).getTime()) {
      active.status = 'expired'
    }
  }

  if (!db.specialMissions.some((m) => m.status === 'active')) {
    const owned = new Set(db.userItems.map((u) => u.item_code))
    const next = COLLECTION_ITEMS.filter((i) => !owned.has(i.code)).sort(
      (a, b) =>
        RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity) ||
        a.code.localeCompare(b.code),
    )[0]
    if (next) {
      const meta = RARITY_META[next.rarity]
      db.specialMissions.push({
        id: newId(),
        user_id: db.profile.id,
        item_code: next.code,
        goal_count: meta.goal,
        expires_at: new Date(now.getTime() + meta.hours * 60 * 60 * 1000).toISOString(),
        status: 'active',
        created_at: now.toISOString(),
      })
    }
  }

  return unlocked
}
