import { useSyncExternalStore } from 'react'
import { clipToWav } from '../../live/wav.ts'
import { ask, post } from './aiTalk.ts'

/** What the server decided about one try. */
export type RecallAnswer = { result: 'right' | 'close' | 'wrong'; heard: string; earned: number; helped: boolean; points: number; card: string | null }

const CARD = 'karunaadu-said'
let points = 0
const listeners = new Set<() => void>()

/** The phrases said without help. Signed by the server, so a changed card is worth nothing. */
function card() {
  try {
    return localStorage.getItem(CARD)
  } catch {
    return null
  }
}

function show(next: number) {
  points = next
  listeners.forEach((listener) => listener())
}

/** Points for phrases said without help. The server counts them from the card. */
export function useRecallPoints() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }, () => points)
}

const send = <T>(address: string, body: object) => {
  const { options } = post(address, JSON.stringify(body), 'application/json')
  return ask<T>(address, options)
}

export const loadRecallPoints = () => send<{ points: number }>('/api/recall/points', { card: card() }).then((reply) => show(reply.points)).catch(() => {})
export const startRecall = (line: string) => send<{ id: string }>('/api/recall', { line, card: card() }).then(({ id }) => id)
export const askHelp = (id: string) => send<object>(`/api/recall/${id}/help`, {})

export async function sayRecall(id: string, clip: Blob) {
  const wav = await clipToWav(clip).catch(() => clip)
  const { address, options } = post(`/api/recall/${id}/voice`, await wav.arrayBuffer(), 'application/octet-stream')
  const answer = await ask<RecallAnswer>(address, options)
  if (answer.card) {
    try {
      localStorage.setItem(CARD, answer.card)
    } catch {
      // The points are then only for this visit.
    }
    show(answer.points)
  }
  return answer
}
