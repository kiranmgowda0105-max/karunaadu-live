import { clipToWav } from '../../live/wav.ts'
import { ask, post } from './aiTalk.ts'
import type { MissionInfo } from './mission.ts'

/** Where the mission is now. hear and say are ids of Kannada lines. The server decides all of it. */
export type Step = { number: number; of: number; hear: string | null; say: string | null; choices: string[]; points: number; follow: boolean; done: boolean }
export type Answer = { result: 'right' | 'close' | 'wrong'; heard: string | null; gained: number; step: Step; card: string | null; best: Record<string, number> | null }

const CARD = 'karunaadu-score'

/** The score card. It has a stamp of the server on it, so changing it here does not help. */
function card() {
  try {
    return localStorage.getItem(CARD)
  } catch {
    return null
  }
}

export function keepCard(next: string) {
  try {
    localStorage.setItem(CARD, next)
  } catch {
    // Scores are then only for this visit.
  }
}

const send = <T>(address: string, body: object) => {
  const { options } = post(address, JSON.stringify(body), 'application/json')
  return ask<T>(address, options)
}

export const loadMissions = () => ask<Record<string, MissionInfo>>('/api/missions')
export const loadBest = () => send<Record<string, number>>('/api/missions/scores', { text: card() })
export const startMission = (id: string, ways: string[]) => send<{ run: string; step: Step }>(`/api/missions/${id}/runs`, { ways, card: card() })
export const sendMissionWords = (run: string, text: string) => send<Answer>(`/api/mission-runs/${run}/text`, { text })
export const pickPhrase = (run: string, line: string) => send<Answer>(`/api/mission-runs/${run}/pick`, { text: line })
export const goWay = (run: string, way: string) => send<Answer>(`/api/mission-runs/${run}/way`, { text: way })

export async function sendMissionVoice(run: string, clip: Blob) {
  const wav = await clipToWav(clip).catch(() => clip)
  const { address, options } = post(`/api/mission-runs/${run}/voice`, await wav.arrayBuffer(), 'application/octet-stream')
  return ask<Answer>(address, options)
}
