/**
 * Tipos das entidades do app (perfil, missões, atividades, loja…).
 * Os dados vivem no banco mock local (src/lib/mock).
 */

/** Mapa de virtude → valor, ex.: `{ disciplina: 2, foco: 1 }`. Chaves são
 * os códigos canônicos de VIRTUE_CODES (src/features/gamification/engine). */
export type VirtueMap = Record<string, number>

export type ProfileRow = {
  id: string
  username: string | null
  avatar_url: string | null
  xp: number
  coins: number
  forca: number
  vitalidade: number
  foco: number
  carisma: number
  disciplina: number
  sabedoria: number
  streak_count: number
  longest_streak: number
  last_activity_date: string | null
  leaderboard_opt_in: boolean
  trello_token: string | null
  trello_member_id: string | null
  ai_api_key: string | null
  created_at: string
  updated_at: string
}

export type BoardConfigRow = {
  id: string
  user_id: string
  trello_board_id: string
  board_name: string
  done_list_id: string | null
  xp_multiplier: number
  active: boolean
  trello_webhook_id: string | null
  created_at: string
}

export type ActivitySource = 'trello' | 'manual'

export type ActivityRow = {
  id: string
  user_id: string
  source: ActivitySource
  trello_action_id: string | null
  mission_id: string | null
  trello_board_id: string | null
  card_id: string
  card_name: string
  type: string
  xp_awarded: number
  coins_awarded: number
  virtue_deltas: VirtueMap
  occurred_on: string
  created_at: string
}

export type AchievementRow = {
  code: string
  name: string
  description: string
  icon: string
  xp_reward: number
}

export type UserAchievementRow = {
  user_id: string
  achievement_code: string
  unlocked_at: string
}

export type MissionStatus = 'pending' | 'completed' | 'archived'
export type MissionRecurrence = 'none' | 'daily' | 'weekly'

export type MissionRow = {
  id: string
  user_id: string
  title: string
  description: string | null
  virtue_weights: VirtueMap
  xp_base: number
  coin_base: number
  recurrence: MissionRecurrence
  due_at: string | null
  status: MissionStatus
  completed_at: string | null
  created_at: string
}

export type RewardRow = {
  id: string
  user_id: string
  title: string
  description: string | null
  cost_coins: number
  active: boolean
  created_at: string
}

export type RewardRedemptionRow = {
  id: string
  user_id: string
  reward_id: string
  coins_spent: number
  redeemed_at: string
}

export type ItemRarity = 'comum' | 'incomum' | 'raro' | 'epico' | 'lendario' | 'mitico'
export type SpecialMissionStatus = 'active' | 'completed' | 'expired'

export type CollectionItemRow = {
  code: string
  name: string
  description: string
  icon: string
  rarity: ItemRarity
  xp_reward: number
}

export type UserItemRow = {
  user_id: string
  item_code: string
  unlocked_at: string
}

export type SpecialMissionRow = {
  id: string
  user_id: string
  item_code: string
  goal_count: number
  expires_at: string
  status: SpecialMissionStatus
  created_at: string
}

export type LeaderboardEntry = {
  user_id: string
  username: string | null
  avatar_url: string | null
  xp: number
  rnk: number
}
