/**
 * Dados de exemplo do primeiro acesso: missões, recompensas e duas
 * semanas de histórico. O histórico passa pelas mesmas regras do app
 * (recordActivity/syncAchievements), então XP, moedas, atributos,
 * streak e conquistas ficam coerentes entre si.
 */

import { computeCompletion } from '@/features/gamification/engine/completion'
import {
  newId,
  recordActivity,
  syncAchievements,
  syncSpecialMissions,
  type MockDb,
} from '@/lib/mock/rules'
import type { MissionRow, RewardRow, VirtueMap } from '@/lib/database.types'

export const MOCK_USER_ID = '7f3c2a10-5b8e-4d21-9c6a-1e2f3a4b5c6d'
export const MOCK_USER_EMAIL = 'jogador@individua.app'

/** Versão do formato salvo: incrementar descarta dados antigos incompatíveis. */
export const MOCK_DB_VERSION = 1

const DAY_MS = 24 * 60 * 60 * 1000

/** Data local `daysAgo` dias atrás às hh:mm (negativo = no futuro). */
function at(now: Date, daysAgo: number, hour: number, minute = 0): Date {
  const date = new Date(now.getTime() - daysAgo * DAY_MS)
  date.setHours(hour, minute, 0, 0)
  return date
}

export function createSeed(now = new Date()): MockDb {
  const createdAt = at(now, 20, 9).toISOString()

  const mission = (
    title: string,
    description: string | null,
    virtueWeights: VirtueMap,
    xpBase: number,
    extra: Partial<MissionRow> = {},
  ): MissionRow => ({
    id: newId(),
    user_id: MOCK_USER_ID,
    title,
    description,
    virtue_weights: virtueWeights,
    xp_base: xpBase,
    coin_base: 0,
    recurrence: 'daily',
    due_at: null,
    status: 'pending',
    completed_at: null,
    created_at: createdAt,
    ...extra,
  })

  const treino = mission(
    'Treino de 30 minutos',
    'Musculação, corrida ou bike.',
    { forca: 2, vitalidade: 1 },
    40,
  )
  const leitura = mission('Ler 20 páginas', null, { sabedoria: 2, foco: 1 }, 30)
  const meditar = mission(
    'Meditar 10 minutos',
    'Respiração guiada, sem celular.',
    { foco: 2, disciplina: 1 },
    20,
  )
  const setup = mission(
    'Configurar o Individua',
    'Criar as primeiras missões e recompensas.',
    { disciplina: 1, sabedoria: 1 },
    30,
    {
      recurrence: 'none',
      coin_base: 10,
    },
  )

  const missions: MissionRow[] = [
    treino,
    leitura,
    meditar,
    setup,
    mission(
      'Revisar finanças da semana',
      'Conferir gastos e ajustar o orçamento.',
      { disciplina: 2, sabedoria: 1 },
      60,
      {
        recurrence: 'weekly',
        due_at: at(now, -3, 18).toISOString(),
      },
    ),
    mission('Ligar para um amigo', null, { carisma: 2 }, 25, { recurrence: 'none' }),
    mission(
      'Entregar relatório do projeto',
      'Versão final com os gráficos revisados.',
      { disciplina: 2, foco: 2 },
      80,
      {
        recurrence: 'none',
        coin_base: 30,
        due_at: at(now, -2, 18).toISOString(),
      },
    ),
  ]

  const reward = (title: string, description: string | null, cost: number): RewardRow => ({
    id: newId(),
    user_id: MOCK_USER_ID,
    title,
    description,
    cost_coins: cost,
    active: true,
    created_at: createdAt,
  })

  const db: MockDb = {
    version: MOCK_DB_VERSION,
    profile: {
      id: MOCK_USER_ID,
      username: 'Jogador',
      avatar_url: null,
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
      leaderboard_opt_in: true,
      trello_token: null,
      trello_member_id: null,
      ai_api_key: null,
      created_at: createdAt,
      updated_at: createdAt,
    },
    missions,
    activities: [],
    rewards: [
      reward('1 episódio de série', 'Sem culpa, depois das missões do dia.', 30),
      reward('Jogar videogame por 1h', null, 60),
      reward('Pedir comida no fim de semana', null, 120),
      reward('Comprar um livro novo', 'Qualquer um da lista de desejos.', 200),
    ],
    redemptions: [],
    userAchievements: [],
    userItems: [],
    specialMissions: [],
    boardsConfig: [],
  }

  // histórico em ordem cronológica: [dias atrás, missão, hora, minuto].
  // Horários até ~20h para a data local coincidir com a data em UTC.
  const history: [number, MissionRow, number, number][] = [
    [13, treino, 7, 40],
    [13, leitura, 20, 0],
    [11, meditar, 8, 15],
    [10, treino, 18, 30],
    [10, leitura, 20, 10],
    [8, meditar, 19, 0],
    [6, treino, 7, 50],
    [6, leitura, 20, 20],
    [5, meditar, 8, 5],
    [5, treino, 18, 0],
    [5, leitura, 20, 15],
    [4, leitura, 19, 45],
    [3, treino, 7, 30],
    [3, meditar, 8, 20],
    [3, setup, 10, 0],
    [2, treino, 18, 45],
    [2, leitura, 19, 40],
    [2, meditar, 20, 30],
    [1, meditar, 7, 55],
    [1, treino, 19, 10],
  ]

  for (const [daysAgo, m, hour, minute] of history) {
    const completedAt = at(now, daysAgo, hour, minute)
    const completion = computeCompletion({
      xpBase: m.xp_base,
      coinBase: m.coin_base,
      virtueWeights: m.virtue_weights,
      dueAt: m.due_at,
      completedAt,
    })
    recordActivity(
      db,
      {
        source: 'manual',
        trelloActionId: null,
        missionId: m.id,
        trelloBoardId: null,
        cardId: m.id,
        cardName: m.title,
        type: 'mission_completed',
        xp: completion.xp,
        coins: completion.coins,
        virtueDeltas: completion.virtueDeltas,
      },
      completedAt,
    )
  }

  syncAchievements(db, at(now, 1, 19, 15))
  syncSpecialMissions(db, now)

  return db
}
