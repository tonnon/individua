import { describe, expect, it } from 'vitest'

import { ACHIEVEMENTS, COLLECTION_ITEMS } from '@/lib/mock/catalog'
import {
  getLeaderboard,
  getMyRank,
  recordActivity,
  redeemReward,
  syncAchievements,
  syncSpecialMissions,
  type MockDb,
  type RecordActivityInput,
} from '@/lib/mock/rules'
import { createSeed } from '@/lib/mock/seed'

const DAY_MS = 24 * 60 * 60 * 1000
const NOW = new Date('2026-06-10T15:00:00Z')

/** Banco vazio (perfil zerado, sem histórico), a partir do seed. */
function emptyDb(): MockDb {
  const db = createSeed(NOW)
  db.activities = []
  db.userAchievements = []
  db.userItems = []
  db.specialMissions = []
  Object.assign(db.profile, {
    xp: 0,
    coins: 0,
    forca: 0,
    vitalidade: 0,
    foco: 0,
    carisma: 0,
    disciplina: 0,
    sabedoria: 0,
    streak_count: 0,
    longest_streak: 0,
    last_activity_date: null,
  })
  return db
}

function missionInput(db: MockDb, title: string): RecordActivityInput {
  const mission = db.missions.find((m) => m.title === title)!
  return {
    source: 'manual',
    trelloActionId: null,
    missionId: mission.id,
    trelloBoardId: null,
    cardId: mission.id,
    cardName: mission.title,
    type: 'mission_completed',
    xp: 40,
    coins: 8,
    virtueDeltas: { forca: 2, vitalidade: 1 },
  }
}

describe('recordActivity', () => {
  it('aplica XP, moedas, atributos e streak no perfil', () => {
    const db = emptyDb()
    const activity = recordActivity(db, missionInput(db, 'Treino de 30 minutos'), NOW)

    expect(activity).not.toBeNull()
    expect(db.profile).toMatchObject({ xp: 40, coins: 8, forca: 2, vitalidade: 1, streak_count: 1 })
  })

  it('não conta a mesma missão duas vezes no mesmo dia', () => {
    const db = emptyDb()
    recordActivity(db, missionInput(db, 'Treino de 30 minutos'), NOW)
    const again = recordActivity(db, missionInput(db, 'Treino de 30 minutos'), NOW)

    expect(again).toBeNull()
    expect(db.profile.xp).toBe(40)
  })

  it('não conta a mesma action do Trello duas vezes', () => {
    const db = emptyDb()
    const input: RecordActivityInput = {
      ...missionInput(db, 'Treino de 30 minutos'),
      source: 'trello',
      missionId: null,
      trelloActionId: 'action-1',
    }
    recordActivity(db, input, NOW)
    expect(recordActivity(db, input, new Date(NOW.getTime() + DAY_MS))).toBeNull()
  })

  it('aumenta o streak em dias seguidos e reinicia depois de um dia sem atividade', () => {
    const db = emptyDb()
    const input = missionInput(db, 'Treino de 30 minutos')
    recordActivity(db, input, NOW)
    recordActivity(db, input, new Date(NOW.getTime() + DAY_MS))
    expect(db.profile.streak_count).toBe(2)

    recordActivity(db, input, new Date(NOW.getTime() + 3 * DAY_MS))
    expect(db.profile.streak_count).toBe(1)
    expect(db.profile.longest_streak).toBe(2)
  })

  it('marca como concluída a missão que não se repete', () => {
    const db = emptyDb()
    recordActivity(db, missionInput(db, 'Ligar para um amigo'), NOW)
    expect(db.missions.find((m) => m.title === 'Ligar para um amigo')?.status).toBe('completed')
  })
})

describe('redeemReward', () => {
  it('desconta as moedas e registra o resgate', () => {
    const db = emptyDb()
    db.profile.coins = 100
    const reward = db.rewards.find((r) => r.cost_coins === 60)!

    redeemReward(db, reward.id, NOW)

    expect(db.profile.coins).toBe(40)
    expect(db.redemptions).toHaveLength(1)
  })

  it('recusa quando o saldo não é suficiente', () => {
    const db = emptyDb()
    db.profile.coins = 10
    expect(() => redeemReward(db, db.rewards[0]!.id, NOW)).toThrow('saldo insuficiente')
    expect(db.profile.coins).toBe(10)
  })
})

describe('syncAchievements', () => {
  it('desbloqueia uma conquista uma única vez e credita o XP bônus', () => {
    const db = emptyDb()
    recordActivity(db, missionInput(db, 'Treino de 30 minutos'), NOW)

    expect(syncAchievements(db, NOW)).toContain('first-mission')
    expect(syncAchievements(db, NOW)).toEqual([])
    const bonus = ACHIEVEMENTS.find((a) => a.code === 'first-mission')!.xp_reward
    expect(db.profile.xp).toBeGreaterThanOrEqual(40 + bonus)
  })
})

describe('syncSpecialMissions', () => {
  it('emite a primeira missão pela raridade mais baixa e entrega o item ao bater a meta', () => {
    const db = emptyDb()
    syncSpecialMissions(db, NOW)
    const mission = db.specialMissions[0]!
    expect(mission.item_code).toBe('brasao-iniciante')

    const input = missionInput(db, 'Treino de 30 minutos')
    for (let i = 0; i < mission.goal_count; i++) {
      recordActivity(db, { ...input, missionId: null, cardId: `card-${i}` }, NOW)
    }

    expect(syncSpecialMissions(db, NOW)).toEqual(['brasao-iniciante'])
    expect(db.userItems.map((u) => u.item_code)).toContain('brasao-iniciante')
    // já emite a próxima
    expect(db.specialMissions.filter((m) => m.status === 'active')).toHaveLength(1)
  })

  it('expira a missão quando o prazo passa sem bater a meta', () => {
    const db = emptyDb()
    syncSpecialMissions(db, NOW)
    syncSpecialMissions(db, new Date(NOW.getTime() + 30 * DAY_MS))
    expect(db.specialMissions[0]!.status).toBe('expired')
  })
})

describe('leaderboard', () => {
  it('inclui o jogador só quando ele aceita aparecer no ranking', () => {
    const db = emptyDb()
    db.profile.xp = 5000
    expect(getLeaderboard(db, 50).some((e) => e.user_id === db.profile.id)).toBe(true)
    expect(getMyRank(db)).toBe(5)

    db.profile.leaderboard_opt_in = false
    expect(getLeaderboard(db, 50).some((e) => e.user_id === db.profile.id)).toBe(false)
  })
})

describe('createSeed', () => {
  it('gera um histórico coerente com o perfil', () => {
    const db = createSeed(NOW)
    const achievementXp = db.userAchievements
      .map((u) => ACHIEVEMENTS.find((a) => a.code === u.achievement_code)!.xp_reward)
      .reduce((sum, xp) => sum + xp, 0)
    const activityXp = db.activities.reduce((sum, a) => sum + a.xp_awarded, 0)

    expect(db.profile.xp).toBe(activityXp + achievementXp)
    expect(db.profile.streak_count).toBe(6)
    expect(db.specialMissions.filter((m) => m.status === 'active')).toHaveLength(1)
    expect(COLLECTION_ITEMS.length).toBeGreaterThan(0)
  })
})
