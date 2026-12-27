import { useEffect, useState } from 'react'
import type { Language } from '../../live/messages.ts'

/** The Kannada lines come from the server file kannada-lines.json, the only place where they are written. */
export type Line = { kannada: string; say: string; english: string; hindi: string }
export type LineBook = { lines: Record<string, Line>; lessons: Record<string, string[]> }

let loading: Promise<LineBook | null> | null = null

export function useLines() {
  const [book, setBook] = useState<LineBook | null>(null)
  useEffect(() => {
    loading ??= fetch('/api/lines').then((reply) => (reply.ok ? reply.json() : null)).catch(() => null)
    void loading.then((found) => {
      if (found) setBook(found)
      else loading = null // Try again next time.
    })
  }, [])
  return book
}

export const meaningOf = (line: Line, language: Language) => (language === 'hi-IN' ? line.hindi : line.english)

const voice = new Audio()

/** Plays a line. Resolves to false if the voice is not available, so the page can ask people to read it. */
export async function sayLine(id: string, slowly = false) {
  voice.src = `/api/lines/${id}/voice`
  voice.playbackRate = slowly ? 0.65 : 1
  try {
    await voice.play()
    return true
  } catch (problem) {
    // Another line started before this one, which is fine.
    return (problem as Error).name === 'AbortError'
  }
}

export function stopLine() {
  voice.pause()
}
