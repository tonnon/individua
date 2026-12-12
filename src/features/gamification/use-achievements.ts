import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { listAchievements, listUserAchievements, syncAchievements } from '@/lib/mock/api'

/** Catálogo global de conquistas (estático). */
export function achievementsCatalogQueryOptions() {
  return queryOptions({
    queryKey: ['achievements-catalog'],
    queryFn: listAchievements,
    staleTime: Infinity, // catálogo fixo no código
  })
}

export function userAchievementsQueryOptions(userId: string) {
  return queryOptions({
    queryKey: ['user-achievements', userId],
    queryFn: () => listUserAchievements(userId),
  })
}

export function useAchievementsCatalog() {
  return useQuery(achievementsCatalogQueryOptions())
}

export function useUserAchievements(userId: string) {
  return useQuery(userAchievementsQueryOptions(userId))
}

/**
 * Reavalia as condições e devolve os codes recém-desbloqueados.
 * Chamar após conclusões de missão e ao abrir a galeria — é
 * idempotente e barato.
 */
export function useSyncAchievements(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: syncAchievements,
    onSuccess: (newCodes) => {
      if (newCodes.length > 0) {
        void queryClient.invalidateQueries({ queryKey: ['user-achievements', userId] })
        void queryClient.invalidateQueries({ queryKey: ['profile', userId] }) // XP bônus
      }
    },
  })
}
