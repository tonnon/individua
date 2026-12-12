import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { computeCompletion } from '@/features/gamification/engine/completion'
import { createMission, deleteMission, listPendingMissions, recordActivity } from '@/lib/mock/api'
import type { MissionRecurrence, MissionRow, VirtueMap } from '@/lib/database.types'

export function missionsQueryOptions(userId: string) {
  return queryOptions({
    queryKey: ['missions', userId],
    queryFn: () => listPendingMissions(userId),
  })
}

export function useMissions(userId: string) {
  return useQuery(missionsQueryOptions(userId))
}

export interface NewMissionInput {
  title: string
  description: string | null
  virtueWeights: VirtueMap
  xpBase: number
  coinBase: number
  recurrence: MissionRecurrence
  dueAt: string | null
}

export function useCreateMission(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewMissionInput) =>
      createMission(userId, {
        title: input.title,
        description: input.description,
        virtue_weights: input.virtueWeights,
        xp_base: input.xpBase,
        coin_base: input.coinBase,
        recurrence: input.recurrence,
        due_at: input.dueAt,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['missions', userId] })
    },
  })
}

export function useDeleteMission(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (missionId: string) => deleteMission(missionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['missions', userId] })
    },
  })
}

export interface CompleteMissionResult {
  alreadyCompleted: boolean
  xpAwarded: number
  coinsAwarded: number
}

export function useCompleteMission(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (mission: MissionRow): Promise<CompleteMissionResult> => {
      const completion = computeCompletion({
        xpBase: mission.xp_base,
        coinBase: mission.coin_base,
        virtueWeights: mission.virtue_weights,
        dueAt: mission.due_at,
        completedAt: new Date(),
      })
      const activity = await recordActivity({
        source: 'manual',
        trelloActionId: null,
        missionId: mission.id,
        trelloBoardId: null,
        cardId: mission.id,
        cardName: mission.title,
        type: 'mission_completed',
        xp: completion.xp,
        coins: completion.coins,
        virtueDeltas: completion.virtueDeltas,
      })
      return {
        alreadyCompleted: activity === null,
        xpAwarded: completion.xp,
        coinsAwarded: completion.coins,
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['missions', userId] })
      void queryClient.invalidateQueries({ queryKey: ['profile', userId] })
    },
  })
}
