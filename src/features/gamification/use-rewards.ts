import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { createReward, deleteReward, listActiveRewards, redeemReward } from '@/lib/mock/api'

export function rewardsQueryOptions(userId: string) {
  return queryOptions({
    queryKey: ['rewards', userId],
    queryFn: () => listActiveRewards(userId),
  })
}

export function useRewards(userId: string) {
  return useQuery(rewardsQueryOptions(userId))
}

export interface NewRewardInput {
  title: string
  description: string | null
  costCoins: number
}

export function useCreateReward(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: NewRewardInput) =>
      createReward(userId, {
        title: input.title,
        description: input.description,
        cost_coins: input.costCoins,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rewards', userId] })
    },
  })
}

export function useDeleteReward(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (rewardId: string) => deleteReward(rewardId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['rewards', userId] })
    },
  })
}

export function useRedeemReward(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (rewardId: string) => redeemReward(rewardId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profile', userId] })
    },
  })
}
