import { onServer } from '../../server.ts'
import type { Language } from '../../text/languages.ts'
import { deviceId } from '../../live/liveSession.ts'
import { clipToWav } from '../../live/wav.ts'

/** voice is the address of the sound, or null if there is none. */
export type Phrase = { kannada: string; say: string; meaning: string; voice: string | null; /** Only our own lines have one. */ id?: string }
export type Situation = { title: string; who: string; goal: string; opening: string; tips: string[] }
export type Opening = { talk: string; title: string; goal: string; line: Phrase; tips: Phrase[] }
export type Reply = { heard: string | null; line: Phrase; next: Phrase | null; problem: string | null }
/** The AI person the player is with. */
export type Local = { id: string; name: string; job: string; woman: boolean; situation: string }

/** Asks the server, and turns every kind of failure into a sentence for the player. */
export async function ask<T>(address: string, options?: RequestInit): Promise<T> {
  let reply: Response
  try {
    reply = await fetch(onServer(address), options)
  } catch {
    throw new Error('The game server is not answering. Check that it is running.')
  }
  const body = await reply.json().catch(() => null)
  if (reply.ok && body) return body
  throw new Error(reply.status === 400 && body?.message ? body.message : 'The game server is not answering. Check that it is running.')
}

export const post = (address: string, body: BodyInit, type: string) =>
  ({ address, options: { method: 'POST', body, headers: { 'Content-Type': type, 'X-Device': deviceId() } } })

export function loadSituations() {
  return ask<Record<string, Situation>>('/api/situations')
}

export function startTalk({ name, job, woman, situation }: Local, language: Language) {
  const { address, options } = post('/api/ai-talks', JSON.stringify({ device: deviceId(), language, situation, name, job, woman }), 'application/json')
  return ask<Opening>(address, options)
}

export function sendWords(talk: string, text: string) {
  const { address, options } = post(`/api/ai-talks/${talk}/text`, JSON.stringify({ text }), 'application/json')
  return ask<Reply>(address, options)
}

export async function sendVoice(talk: string, clip: Blob) {
  const wav = await clipToWav(clip).catch(() => clip)
  const { address, options } = post(`/api/ai-talks/${talk}/voice`, await wav.arrayBuffer(), 'application/octet-stream')
  return ask<Reply>(address, options)
}
