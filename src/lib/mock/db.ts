/**
 * "Banco de dados" do app: um único objeto em memória, persistido no
 * localStorage do navegador. Não há backend — cada navegador tem os
 * seus próprios dados, criados a partir do seed no primeiro acesso.
 */

import type { MockDb } from '@/lib/mock/rules'
import { MOCK_DB_VERSION, createSeed } from '@/lib/mock/seed'

const STORAGE_KEY = 'individua-mock-db'

let state: MockDb | null = null

function load(): MockDb {
  if (state) return state
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as MockDb
      if (parsed.version === MOCK_DB_VERSION) state = parsed
    }
  } catch {
    // dado corrompido ou storage indisponível: recomeça do seed
  }
  if (!state) {
    state = createSeed()
    persist()
  }
  return state
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // modo privado / cota cheia: segue só em memória
  }
}

/** Leitura: devolve uma cópia (o cache do React Query nunca aponta pro estado). */
export function readDb<T>(select: (db: MockDb) => T): T {
  return structuredClone(select(load()))
}

/** Escrita: aplica a mudança, persiste e devolve uma cópia do resultado. */
export function writeDb<T>(mutate: (db: MockDb) => T): T {
  const result = mutate(load())
  persist()
  return structuredClone(result)
}

/** Apaga tudo e volta aos dados de exemplo. */
export function resetDb() {
  state = null
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}

/** Latência artificial curta: mantém os estados de loading realistas. */
export function latency(ms = 120): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
