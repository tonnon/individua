import { useMutation, useQueryClient } from '@tanstack/react-query'

import { createTrelloWebhook, deleteTrelloWebhook } from '@/features/trello/api'
import { setBoardWebhook } from '@/lib/mock/api'
import type { BoardConfigRow } from '@/lib/database.types'

/** Endereço fictício do receptor de webhooks (não há servidor). */
export const WEBHOOK_CALLBACK_URL = 'mock://individua/trello-webhook'

/** Registra webhooks (simulados) para os boards gamificados que ainda não têm um. */
export function useEnableWebhooks(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      token,
      configs,
    }: {
      token: string
      configs: BoardConfigRow[]
    }): Promise<number> => {
      const pending = configs.filter((c) => c.active && c.done_list_id && !c.trello_webhook_id)
      for (const config of pending) {
        const webhook = await createTrelloWebhook(
          config.trello_board_id,
          WEBHOOK_CALLBACK_URL,
          token,
        )
        await setBoardWebhook(config.id, webhook.id)
      }
      return pending.length
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['board-configs', userId] })
    },
  })
}

export function useDisableWebhooks(userId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      token,
      configs,
    }: {
      token: string
      configs: BoardConfigRow[]
    }): Promise<number> => {
      const withWebhook = configs.filter((c) => c.trello_webhook_id)
      for (const config of withWebhook) {
        await deleteTrelloWebhook(config.trello_webhook_id!, token).catch(() => null)
        await setBoardWebhook(config.id, null)
      }
      return withWebhook.length
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['board-configs', userId] })
    },
  })
}
