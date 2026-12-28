import type { VehicleKind } from '../game/driving.ts'
import type { Language } from '../text/languages.ts'

/** id, x, z, heading, speed, mode, vehicle. A list, because it is sent 10 times a second. */
export type SpotList = [string, number, number, number, number, 'walking' | 'driving', VehicleKind | '']

/** What the server tells us about another player. */
export type PlayerCard = {
  id: string
  name: string
  language: Language
  look: number
  /** Already talking to someone, or answering a request. */
  busy: boolean
  /** Their connection dropped a moment ago. They may come back. */
  away: boolean
  spot: SpotList
}

/** The server's whole view of a lesson. It is sent again after every change. */
export type Lesson = {
  /** The player id of the local who teaches. */
  teacher: string
  /** Ids from kannada-lines.json. */
  phrases: string[]
  number: number
  stage: 'say' | 'repeat' | 'judge' | 'done'
  /** What speech-to-text heard from the learner. Empty before the first try. */
  heard: string
  match: boolean
}

export type Rewards = { stamps?: number; guru?: number }

export type ServerMessage =
  | { type: 'joined'; you: string; players: PlayerCard[]; talkingTo?: string; asking?: string; askedBy?: string; rewards?: Rewards }
  | { type: 'player'; player: PlayerCard }
  | { type: 'player-left'; id: string }
  | { type: 'moves'; spots: SpotList[] }
  | { type: 'asking'; id: string }
  | { type: 'asked'; id: string }
  | { type: 'ask-ended'; reason: string }
  | { type: 'talk-started'; id: string }
  | { type: 'talk-ended'; reason: string }
  | { type: 'blocked'; id: string }
  | { type: 'translating' }
  | { type: 'idle' }
  | { type: 'line'; line: string; by: string; language: Language; original: string; voice?: string }
  | { type: 'line-translated'; line: string; translated: string }
  | { type: 'line-spoken'; line: string; voice: string }
  | { type: 'done' }
  | { type: 'failed'; message: string }
  | { type: 'error'; message: string }
  | ({ type: 'lesson' } & Lesson)
  | { type: 'lesson-ended' }
  | { type: 'lesson-voice'; voice: string }
  | { type: 'lesson-meaning'; voice: string }
  | { type: 'rewards'; rewards: Rewards; card: string }
  | { type: 'pong' }

export type JoinDetails = { name: string; language: Language; room: string; look: number }
