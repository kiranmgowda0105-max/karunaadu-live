import { useSyncExternalStore } from 'react'
import type { Phrase } from './aiTalk.ts'

const STORED = 'karunaadu-phrases'
const MOST = 100

let saved: Phrase[] = load()
const listeners = new Set<() => void>()

function load(): Phrase[] {
  try {
    const found = JSON.parse(localStorage.getItem(STORED) ?? '[]')
    return Array.isArray(found) ? found : []
  } catch {
    return []
  }
}

/** The player's own list. It stays in this browser and is never sent anywhere. */
export function useSavedPhrases() {
  return useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }, () => saved)
}

/** Adds a phrase, or removes it if it is already there. */
export function toggleSaved(phrase: Phrase) {
  const there = saved.some((one) => one.kannada === phrase.kannada)
  // The AI's own sentences lose their sound when the talk ends. Prepared lines keep theirs.
  const voice = phrase.voice?.startsWith('/api/lines/') ? phrase.voice : null
  saved = there ? saved.filter((one) => one.kannada !== phrase.kannada) : [{ ...phrase, voice }, ...saved].slice(0, MOST)
  try {
    localStorage.setItem(STORED, JSON.stringify(saved))
  } catch {
    // It will be forgotten when the page closes.
  }
  listeners.forEach((listener) => listener())
}
