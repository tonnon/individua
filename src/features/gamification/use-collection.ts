import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useCelebrationStore } from '@/features/gamification/celebration-store'
import {
  getActiveSpecialMission,
  listCollectionItems,
  listUserItems,
  syncSpecialMissions,
} from '@/lib/mock/api'

export function collectionCatalogQueryOptions() {
  return queryOptions({
    queryKey: ['collection-catalog'],
    queryFn: () => listCollectionItems(),
    staleTime: Infinity, // catálogo fixo no código
  })
}

export function useCollectionCatalog() {
  return useQuery(collectionCatalogQueryOptions())
}

export function useUserItems(userId: string) {
  return useQuery({
    queryKey: ['user-items', userId],
    queryFn: () => listUserItems(userId),
  })
}

/** Missão especial ativa do Arquiteto (no máximo uma por vez). */
export function useActiveSpecialMission(userId: string) {
  return useQuery({
    queryKey: ['special-mission', userId],
    queryFn: () => getActiveSpecialMission(userId),
  })
}

/**
 * Avalia a missão ativa (conclui/expira/emite a próxima) e celebra
 * itens recém-forjados. Idempotente — chamar ao abrir a coleção e no
 * botão de verificação.
 */
export function useSyncSpecialMissions(userId: string) {
  const queryClient = useQueryClient()
  const celebrate = useCelebrationStore((s) => s.celebrate)

  return useMutation({
    mutationFn: syncSpecialMissions,
    onSuccess: async (newCodes) => {
      void queryClient.invalidateQueries({ queryKey: ['special-mission', userId] })
      if (newCodes.length === 0) return
      void queryClient.invalidateQueries({ queryKey: ['user-items', userId] })
      void queryClient.invalidateQueries({ queryKey: ['profile', userId] }) // XP bônus
      const catalog = await listCollectionItems(newCodes)
      for (const code of newCodes) {
        const item = catalog.find((i) => i.code === code)
        celebrate({
          type: 'achievement',
          name: item?.name ?? code,
          xpReward: item?.xp_reward ?? 0,
        })
      }
    },
  })
}
