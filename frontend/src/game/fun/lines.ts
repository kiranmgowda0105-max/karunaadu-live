import { useEffect, useState } from 'react'
import type { Language } from '../../live/messages.ts'
import { silence } from '../../live/wav.ts'

/** The Kannada lines come from the server file kannada-lines.json, the only place where they are written. */
export type Line = { kannada: string; say: string; english: string; hindi: string }
export type LineBook = { lines: Record<string, Line> }

let loading: Promise<LineBook | null> | null = null

export function loadLines() {
  loading ??= fetch('/api/lines').then((reply) => (reply.ok ? reply.json() : null)).catch(() => null)
  void loading.then((found) => {
    if (!found) loading = null // Try again next time.
  })
  return loading
}

export function useLines() {
  const [book, setBook] = useState<LineBook | null>(null)
  useEffect(() => {
    void loadLines().then((found) => found && setBook(found))
  }, [])
  return book
}

export const meaningOf = (line: Line, language: Language) => (language === 'hi-IN' ? line.hindi : line.english)
export const voiceOf = (id: string) => `/api/lines/${id}/voice`

const voice = new Audio()
let unlocked = false

/** Phones only play sound from an element that was first played during a tap. Call this on every tap. */
export function unlockVoice() {
  if (unlocked || isSpeaking()) return
  voice.src = silence()
  voice.play().then(() => (unlocked = true)).catch(() => {})
}

/** Plays a voice. Resolves to false if it is not available, so the page can ask people to read it. */
export async function playVoice(address: string, slowly = false) {
  voice.src = address
  voice.playbackRate = slowly ? 0.65 : 1
  try {
    await voice.play()
    return true
  } catch (problem) {
    // Another line started before this one, which is fine.
    return (problem as Error).name === 'AbortError'
  }
}

export const sayLine = (id: string, slowly = false) => playVoice(voiceOf(id), slowly)

/** Is an important voice playing now? The street keeps quiet then. */
export const isSpeaking = () => !voice.paused && !voice.ended

export function stopLine() {
  voice.pause()
}
