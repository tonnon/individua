/**
 * "API do Trello" simulada: mesmas funções e formatos de resposta da
 * API REST real, servidas pelo estado mock local (mock-store.ts).
 * O token só simula a conexão — sem ele as chamadas falham como um 401.
 */

import {
  readTrello,
  trelloId,
  writeTrello,
  type MockCard,
  type TrelloMockState,
} from '@/features/trello/mock-store'
import { latency } from '@/lib/mock/db'

export interface TrelloMember {
  id: string
  username: string
  fullName: string
}

export interface TrelloBoard {
  id: string
  name: string
  closed: boolean
  url: string
}

export interface TrelloList {
  id: string
  name: string
}

export interface TrelloLabel {
  id: string
  name: string
  color: string | null
}

export interface TrelloCard {
  id: string
  name: string
  due: string | null
  labels: TrelloLabel[]
}

/** Card completo para o board view (espelho do board no app). */
export interface TrelloBoardCard {
  id: string
  name: string
  desc: string
  due: string | null
  idList: string
  pos: number
  labels: TrelloLabel[]
  badges: {
    checkItems: number
    checkItemsChecked: number
    comments: number
  }
}

export interface TrelloCheckItem {
  id: string
  name: string
  state: 'complete' | 'incomplete'
  pos: number
}

export interface TrelloChecklist {
  id: string
  name: string
  idCard: string
  pos: number
  checkItems: TrelloCheckItem[]
}

export interface TrelloComment {
  id: string
  date: string
  data: { text: string }
  memberCreator: { id: string; fullName: string; username: string }
}

/** Ações que geram XP: chegada na lista Concluído, item de checklist
 * marcado e card arquivado. */
export interface TrelloAction {
  id: string
  type: string
  date: string
  data: {
    card?: { id: string; name: string; closed?: boolean }
    list?: { id: string; name?: string }
    listBefore?: { id: string; name?: string }
    listAfter?: { id: string; name?: string }
    checkItem?: { id: string; name: string; state: 'complete' | 'incomplete' }
    old?: Record<string, unknown>
  }
}

export interface TrelloWebhook {
  id: string
  idModel: string
  callbackURL: string
}

/** Token entregue pelo "fluxo de autorização" simulado. */
export const MOCK_TRELLO_TOKEN = 'mock-trello-token'

/** Prepara uma chamada: exige conexão e simula a latência de rede. */
async function call(token: string): Promise<void> {
  if (!token) throw new Error('Trello respondeu 401 — conecte o Trello primeiro')
  await latency()
}

function notFound(what: string): never {
  throw new Error(`Trello respondeu 404 em ${what}`)
}

function labelsOf(s: TrelloMockState, card: MockCard): TrelloLabel[] {
  return s.labels
    .filter((l) => card.idLabels.includes(l.id))
    .map(({ id, name, color }) => ({ id, name, color }))
}

function toBoardCard(s: TrelloMockState, card: MockCard): TrelloBoardCard {
  const items = s.checklists.filter((c) => c.idCard === card.id).flatMap((c) => c.checkItems)
  return {
    id: card.id,
    name: card.name,
    desc: card.desc,
    due: card.due,
    idList: card.idList,
    pos: card.pos,
    labels: labelsOf(s, card),
    badges: {
      checkItems: items.length,
      checkItemsChecked: items.filter((i) => i.state === 'complete').length,
      comments: s.comments.filter((c) => c.idCard === card.id).length,
    },
  }
}

function findCard(s: TrelloMockState, cardId: string): MockCard {
  return s.cards.find((c) => c.id === cardId) ?? notFound(`/cards/${cardId}`)
}

function logAction(s: TrelloMockState, card: MockCard, type: string, data: TrelloAction['data']) {
  s.actions.push({
    id: trelloId(),
    idBoard: card.idBoard,
    type,
    date: new Date().toISOString(),
    data: { card: { id: card.id, name: card.name, closed: card.closed }, ...data },
  })
}

export async function getMe(token: string) {
  await call(token)
  return readTrello((s) => s.member)
}

export async function getMyBoards(token: string) {
  await call(token)
  return readTrello((s) => s.boards.filter((b) => !b.closed))
}

export async function getBoardLists(boardId: string, token: string): Promise<TrelloList[]> {
  await call(token)
  return readTrello((s) =>
    s.lists
      .filter((l) => l.idBoard === boardId)
      .sort((a, b) => a.pos - b.pos)
      .map(({ id, name }) => ({ id, name })),
  )
}

/** Últimas ações que podem gerar XP no board (mais recentes primeiro). */
export async function getBoardActions(boardId: string, token: string): Promise<TrelloAction[]> {
  await call(token)
  return readTrello((s) =>
    s.actions
      .filter((a) => a.idBoard === boardId)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 50)
      .map(({ id, type, date, data }) => ({ id, type, date, data })),
  )
}

export async function getCard(cardId: string, token: string): Promise<TrelloCard> {
  await call(token)
  return readTrello((s) => {
    const card = findCard(s, cardId)
    return { id: card.id, name: card.name, due: card.due, labels: labelsOf(s, card) }
  })
}

// ————— board view: gestão de cards dentro do app —————

export async function getBoard(boardId: string, token: string) {
  await call(token)
  return readTrello((s) => s.boards.find((b) => b.id === boardId) ?? notFound(`/boards/${boardId}`))
}

export async function getBoardCards(boardId: string, token: string) {
  await call(token)
  return readTrello((s) =>
    s.cards.filter((c) => c.idBoard === boardId && !c.closed).map((c) => toBoardCard(s, c)),
  )
}

export async function getBoardLabels(boardId: string, token: string): Promise<TrelloLabel[]> {
  await call(token)
  return readTrello((s) =>
    s.labels
      .filter((l) => l.idBoard === boardId)
      .map(({ id, name, color }) => ({ id, name, color })),
  )
}

/** PUT genérico no card (mover, renomear, prazo, labels, arquivar…). */
export async function updateCard(cardId: string, token: string, params: Record<string, string>) {
  await call(token)
  return writeTrello((s) => {
    const card = findCard(s, cardId)

    if (params.name !== undefined) card.name = params.name
    if (params.desc !== undefined) card.desc = params.desc
    if (params.due !== undefined) card.due = params.due || null
    if (params.idLabels !== undefined) card.idLabels = params.idLabels.split(',').filter(Boolean)
    if (params.pos !== undefined) card.pos = Number(params.pos)

    if (params.idList !== undefined && params.idList !== card.idList) {
      const before = card.idList
      card.idList = params.idList
      logAction(s, card, 'updateCard', {
        listBefore: { id: before },
        listAfter: { id: card.idList },
        old: { idList: before },
      })
    }

    if (params.closed !== undefined) {
      const closed = params.closed === 'true'
      if (closed !== card.closed) {
        card.closed = closed
        logAction(s, card, 'updateCard', { old: { closed: !closed } })
      }
    }

    return toBoardCard(s, card)
  })
}

export async function createCard(listId: string, name: string, token: string) {
  await call(token)
  return writeTrello((s) => {
    const list = s.lists.find((l) => l.id === listId) ?? notFound(`/lists/${listId}`)
    const lastPos = Math.max(0, ...s.cards.filter((c) => c.idList === listId).map((c) => c.pos))
    const card: MockCard = {
      id: trelloId(),
      idBoard: list.idBoard,
      idList: listId,
      name,
      desc: '',
      due: null,
      pos: lastPos + 65536,
      idLabels: [],
      closed: false,
    }
    s.cards.push(card)
    logAction(s, card, 'createCard', { list: { id: listId, name: list.name } })
    return toBoardCard(s, card)
  })
}

// ————— checklists —————

export async function getCardChecklists(cardId: string, token: string) {
  await call(token)
  return readTrello((s) =>
    s.checklists.filter((c) => c.idCard === cardId).sort((a, b) => a.pos - b.pos),
  )
}

/** TODAS as checklists do board numa chamada — base da varredura de
 * estado (pontua itens marcados antes mesmo de conectar o board). */
export async function getBoardChecklists(boardId: string, token: string) {
  await call(token)
  return readTrello((s) => {
    const cardIds = new Set(s.cards.filter((c) => c.idBoard === boardId).map((c) => c.id))
    return s.checklists.filter((c) => cardIds.has(c.idCard))
  })
}

/** Cards arquivados do board (para XP retroativo de arquivamento). */
export async function getClosedCards(boardId: string, token: string): Promise<TrelloCard[]> {
  await call(token)
  return readTrello((s) =>
    s.cards
      .filter((c) => c.idBoard === boardId && c.closed)
      .map((c) => ({ id: c.id, name: c.name, due: c.due, labels: labelsOf(s, c) })),
  )
}

function findChecklist(s: TrelloMockState, checklistId: string) {
  return s.checklists.find((c) => c.id === checklistId) ?? notFound(`/checklists/${checklistId}`)
}

export async function setCheckItemState(
  cardId: string,
  checkItemId: string,
  state: 'complete' | 'incomplete',
  token: string,
) {
  await call(token)
  return writeTrello((s) => {
    const card = findCard(s, cardId)
    const item =
      s.checklists
        .filter((c) => c.idCard === cardId)
        .flatMap((c) => c.checkItems)
        .find((i) => i.id === checkItemId) ?? notFound(`/checkItem/${checkItemId}`)
    item.state = state
    logAction(s, card, 'updateCheckItemStateOnCard', {
      checkItem: { id: item.id, name: item.name, state },
    })
    return item
  })
}

export async function addCheckItem(checklistId: string, name: string, token: string) {
  await call(token)
  return writeTrello((s) => {
    const checklist = findChecklist(s, checklistId)
    const lastPos = Math.max(0, ...checklist.checkItems.map((i) => i.pos))
    const item: TrelloCheckItem = {
      id: trelloId(),
      name,
      state: 'incomplete',
      pos: lastPos + 65536,
    }
    checklist.checkItems.push(item)
    return item
  })
}

export async function deleteCheckItem(checklistId: string, checkItemId: string, token: string) {
  await call(token)
  writeTrello((s) => {
    const checklist = findChecklist(s, checklistId)
    checklist.checkItems = checklist.checkItems.filter((i) => i.id !== checkItemId)
  })
}

export async function createChecklist(cardId: string, name: string, token: string) {
  await call(token)
  return writeTrello((s) => {
    findCard(s, cardId)
    const lastPos = Math.max(
      0,
      ...s.checklists.filter((c) => c.idCard === cardId).map((c) => c.pos),
    )
    const checklist: TrelloChecklist = {
      id: trelloId(),
      idCard: cardId,
      name,
      pos: lastPos + 65536,
      checkItems: [],
    }
    s.checklists.push(checklist)
    return checklist
  })
}

export async function deleteChecklist(checklistId: string, token: string) {
  await call(token)
  writeTrello((s) => {
    s.checklists = s.checklists.filter((c) => c.id !== checklistId)
  })
}

// ————— comentários —————

export async function getCardComments(cardId: string, token: string): Promise<TrelloComment[]> {
  await call(token)
  return readTrello((s) =>
    s.comments
      .filter((c) => c.idCard === cardId)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(({ id, date, data, memberCreator }) => ({ id, date, data, memberCreator })),
  )
}

export async function addCardComment(cardId: string, text: string, token: string) {
  await call(token)
  return writeTrello((s) => {
    findCard(s, cardId)
    const comment: TrelloComment = {
      id: trelloId(),
      date: new Date().toISOString(),
      data: { text },
      memberCreator: s.member,
    }
    s.comments.push({ ...comment, idCard: cardId })
    return comment
  })
}

// ————— webhooks (simulados: o polling local já cobre o "tempo real") —————

export async function createTrelloWebhook(
  boardId: string,
  callbackUrl: string,
  token: string,
): Promise<TrelloWebhook> {
  await call(token)
  return { id: trelloId(), idModel: boardId, callbackURL: callbackUrl }
}

export async function deleteTrelloWebhook(_webhookId: string, token: string): Promise<void> {
  await call(token)
}
