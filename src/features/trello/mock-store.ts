/**
 * Estado do Trello simulado (boards, listas, cards, checklists,
 * comentários e o log de actions), persistido no localStorage.
 * Substitui a API real: nada sai do navegador.
 */

import type {
  TrelloAction,
  TrelloBoard,
  TrelloChecklist,
  TrelloComment,
  TrelloLabel,
  TrelloList,
  TrelloMember,
} from '@/features/trello/api'

export interface MockList extends TrelloList {
  idBoard: string
  pos: number
}

export interface MockLabel extends TrelloLabel {
  idBoard: string
}

export interface MockCard {
  id: string
  idBoard: string
  idList: string
  name: string
  desc: string
  due: string | null
  pos: number
  idLabels: string[]
  closed: boolean
}

export interface MockComment extends TrelloComment {
  idCard: string
}

export interface MockAction extends TrelloAction {
  idBoard: string
}

export interface TrelloMockState {
  version: number
  member: TrelloMember
  boards: TrelloBoard[]
  lists: MockList[]
  labels: MockLabel[]
  cards: MockCard[]
  checklists: TrelloChecklist[]
  comments: MockComment[]
  actions: MockAction[]
}

const STORAGE_KEY = 'individua-mock-trello'
const VERSION = 1
const DAY_MS = 24 * 60 * 60 * 1000

/** Id no formato do Trello (24 hex). */
export function trelloId(): string {
  let id = ''
  for (let i = 0; i < 24; i++) id += Math.floor(Math.random() * 16).toString(16)
  return id
}

interface SeedCard {
  name: string
  list: 0 | 1 | 2
  desc?: string
  /** dias a partir de hoje (negativo = atrasado) */
  dueInDays?: number
  labels?: string[]
  checklist?: { name: string; items: [string, boolean][] }
  comment?: string
}

interface SeedBoard {
  name: string
  cards: SeedCard[]
}

const SEED_BOARDS: SeedBoard[] = [
  {
    name: 'Projeto Pessoal',
    cards: [
      {
        name: 'Definir escopo do app de hábitos',
        list: 0,
        desc: 'Listar as 3 funcionalidades essenciais do MVP.',
        labels: ['Importante'],
        dueInDays: 3,
      },
      {
        name: 'Criar protótipo das telas',
        list: 1,
        labels: ['Prioridade alta'],
        dueInDays: 1,
        checklist: {
          name: 'Telas',
          items: [
            ['Login', true],
            ['Painel', false],
            ['Configurações', false],
          ],
        },
        comment: 'Usar a paleta neon do Individua como referência.',
      },
      { name: 'Pesquisar concorrentes', list: 0, labels: ['Ideia'] },
      { name: 'Escrever README', list: 2, labels: ['Rápido'] },
    ],
  },
  {
    name: 'Estudos',
    cards: [
      {
        name: 'Curso de TypeScript — módulo 4',
        list: 1,
        dueInDays: 2,
        labels: ['Importante'],
        checklist: {
          name: 'Aulas',
          items: [
            ['Generics', true],
            ['Utility types', false],
            ['Exercícios', false],
          ],
        },
      },
      { name: 'Resumo do livro "Hábitos Atômicos"', list: 0, labels: ['Rápido'] },
      {
        name: 'Revisar anotações de inglês',
        list: 0,
        dueInDays: -1,
        labels: ['Prioridade alta'],
      },
      { name: 'Assistir palestra sobre foco', list: 2, labels: ['Ideia'] },
    ],
  },
  {
    name: 'Casa',
    cards: [
      {
        name: 'Organizar o guarda-roupa',
        list: 0,
        checklist: {
          name: 'Etapas',
          items: [
            ['Separar doações', false],
            ['Dobrar e guardar', false],
          ],
        },
      },
      { name: 'Pagar conta de luz', list: 0, dueInDays: 4, labels: ['Prioridade alta'] },
      { name: 'Comprar plantas para a sala', list: 1, labels: ['Ideia'] },
    ],
  },
]

const SEED_LISTS = ['A Fazer', 'Fazendo', 'Concluído']

const SEED_LABELS: Omit<TrelloLabel, 'id'>[] = [
  { name: 'Rápido', color: 'green' },
  { name: 'Importante', color: 'yellow' },
  { name: 'Prioridade alta', color: 'red' },
  { name: 'Ideia', color: 'blue' },
]

function createTrelloSeed(now = new Date()): TrelloMockState {
  const member: TrelloMember = { id: trelloId(), username: 'jogador', fullName: 'Jogador' }
  const state: TrelloMockState = {
    version: VERSION,
    member,
    boards: [],
    lists: [],
    labels: [],
    cards: [],
    checklists: [],
    comments: [],
    actions: [],
  }

  for (const seedBoard of SEED_BOARDS) {
    const board: TrelloBoard = {
      id: trelloId(),
      name: seedBoard.name,
      closed: false,
      url: 'https://trello.com/',
    }
    state.boards.push(board)

    const lists = SEED_LISTS.map((name, i) => ({
      id: trelloId(),
      idBoard: board.id,
      name,
      pos: (i + 1) * 65536,
    }))
    state.lists.push(...lists)

    const labels = SEED_LABELS.map((label) => ({ ...label, id: trelloId(), idBoard: board.id }))
    state.labels.push(...labels)

    seedBoard.cards.forEach((seedCard, i) => {
      const due =
        seedCard.dueInDays === undefined
          ? null
          : new Date(now.getTime() + seedCard.dueInDays * DAY_MS).toISOString()
      const card: MockCard = {
        id: trelloId(),
        idBoard: board.id,
        idList: lists[seedCard.list]!.id,
        name: seedCard.name,
        desc: seedCard.desc ?? '',
        due,
        pos: (i + 1) * 65536,
        idLabels: labels.filter((l) => seedCard.labels?.includes(l.name)).map((l) => l.id),
        closed: false,
      }
      state.cards.push(card)

      if (seedCard.checklist) {
        state.checklists.push({
          id: trelloId(),
          idCard: card.id,
          name: seedCard.checklist.name,
          pos: 65536,
          checkItems: seedCard.checklist.items.map(([name, done], j) => ({
            id: trelloId(),
            name,
            state: done ? 'complete' : 'incomplete',
            pos: (j + 1) * 65536,
          })),
        })
      }

      if (seedCard.comment) {
        state.comments.push({
          id: trelloId(),
          idCard: card.id,
          date: new Date(now.getTime() - DAY_MS).toISOString(),
          data: { text: seedCard.comment },
          memberCreator: member,
        })
      }
    })
  }

  return state
}

let state: TrelloMockState | null = null

function load(): TrelloMockState {
  if (state) return state
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as TrelloMockState
      if (parsed.version === VERSION) state = parsed
    }
  } catch {
    // recomeça do seed
  }
  if (!state) {
    state = createTrelloSeed()
    persist()
  }
  return state
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // segue só em memória
  }
}

export function readTrello<T>(select: (s: TrelloMockState) => T): T {
  return structuredClone(select(load()))
}

export function writeTrello<T>(mutate: (s: TrelloMockState) => T): T {
  const result = mutate(load())
  persist()
  return structuredClone(result)
}

export function resetTrello() {
  state = null
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
