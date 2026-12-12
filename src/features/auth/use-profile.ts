import { queryOptions, useQuery } from '@tanstack/react-query'

import { getProfile } from '@/lib/mock/api'

export function profileQueryOptions(userId: string) {
  return queryOptions({
    queryKey: ['profile', userId],
    queryFn: () => getProfile(userId),
  })
}

export function useProfile(userId: string) {
  return useQuery(profileQueryOptions(userId))
}
