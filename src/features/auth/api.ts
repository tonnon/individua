/**
 * Autenticação simulada (sem backend): "Entrar com Google" cria uma
 * sessão local para o jogador de demonstração. A sessão fica no
 * localStorage, então sobrevive a recarregar a página.
 */

import { MOCK_USER_EMAIL, MOCK_USER_ID } from '@/lib/mock/seed'

export interface AuthUser {
  id: string
  email: string
}

export interface Session {
  user: AuthUser
}

const SESSION_KEY = 'individua-session'

type AuthListener = (event: 'SIGNED_IN' | 'SIGNED_OUT') => void
const listeners = new Set<AuthListener>()

/** Avisado a cada login/logout (usado para limpar o cache e revalidar rotas). */
export function onAuthChange(listener: AuthListener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function getSession(): Promise<Session | null> {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

export async function signInWithGoogle(): Promise<Session> {
  const session: Session = { user: { id: MOCK_USER_ID, email: MOCK_USER_EMAIL } }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  listeners.forEach((listener) => listener('SIGNED_IN'))
  return session
}

export async function signOut(): Promise<void> {
  localStorage.removeItem(SESSION_KEY)
  listeners.forEach((listener) => listener('SIGNED_OUT'))
}
