import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { MOCK_TRELLO_TOKEN, getBoardLists, getMe, getMyBoards } from '@/features/trello/api'
import { listBoardConfigs, updateProfile, upsertBoardConfig } from '@/lib/mock/api'

/** Boards do usuário no Trello (requer token conectado). */
export function useTrelloBoards(token: string | null) {
  return useQuery({
    queryKey: ['trello-boards'],
    queryFn: () => getMyBoards(token!),
    enabled: Boolean(token),
    staleTime: 5 * 60_000,
  })
}

/** Listas de um board (para escolher a "Concluído"). */
export function useTrelloLists(boardId: string, token: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['trello-lists', boardId],
    queryFn: () => getBoardLists(boardId, token!),
    enabled: Boolean(token) && enabled,
    staleTime: 5 * 60_000,
  })
}

/** Conecta o Trello (simulado): valida o token e guarda no perfil. */
export function useConnectTrello(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (token?: string) => {
      token ??= MOCK_TRELLO_TOKEN
      const me = await getMe(token)
      await updateProfile(userId, { trello_token: token, trello_member_id: me.id })
      return me
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profile', userId] })
    },
  })
}

export function useDisconnectTrello(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => updateProfile(userId, { trello_token: null, trello_member_id: null }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['profile', userId] })
      void queryClient.removeQueries({ queryKey: ['trello-boards'] })
    },
  })
}

export function boardConfigsQueryOptions(userId: string) {
  return queryOptions({
    queryKey: ['board-configs', userId],
    queryFn: () => listBoardConfigs(userId),
  })
}

export function useBoardConfigs(userId: string) {
  return useQuery(boardConfigsQueryOptions(userId))
}

export interface SaveBoardConfigInput {
  trelloBoardId: string
  boardName: string
  doneListId: string | null
  xpMultiplier: number
  active: boolean
}

export function useSaveBoardConfig(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SaveBoardConfigInput) =>
      upsertBoardConfig(userId, {
        trello_board_id: input.trelloBoardId,
        board_name: input.boardName,
        done_list_id: input.doneListId,
        xp_multiplier: input.xpMultiplier,
        active: input.active,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['board-configs', userId] })
    },
  })
}
