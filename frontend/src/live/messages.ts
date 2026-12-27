import type { VehicleKind } from '../game/driving.ts'

export const LANGUAGES = { 'kn-IN': 'Kannada', 'hi-IN': 'Hindi', 'en-IN': 'English' } as const
export type Language = keyof typeof LANGUAGES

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

export type ServerMessage =
  | { type: 'joined'; you: string; players: PlayerCard[]; talkingTo?: string; asking?: string; askedBy?: string }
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
  | { type: 'pong' }

export type JoinDetails = { name: string; language: Language; room: string; look: number }
