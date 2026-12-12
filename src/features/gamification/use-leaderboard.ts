import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { getLeaderboard, getMyRank, updateProfile } from '@/lib/mock/api'

export function leaderboardQueryOptions(limit = 50) {
  return queryOptions({
    queryKey: ['leaderboard', limit],
    queryFn: () => getLeaderboard(limit, 0),
    staleTime: 60_000,
  })
}

export function myRankQueryOptions() {
  return queryOptions({
    queryKey: ['my-rank'],
    queryFn: getMyRank,
    staleTime: 60_000,
  })
}

export function useLeaderboard(limit?: number) {
  return useQuery(leaderboardQueryOptions(limit))
}

export function useMyRank() {
  return useQuery(myRankQueryOptions())
}

/** Entrar/sair do ranking público (leaderboard_opt_in). */
export function useSetLeaderboardOptIn(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (optIn: boolean) => updateProfile(userId, { leaderboard_opt_in: optIn }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profile', userId] })
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] })
      void queryClient.invalidateQueries({ queryKey: ['my-rank'] })
    },
  })
}
