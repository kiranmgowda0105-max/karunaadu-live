import { useSyncExternalStore } from 'react'
import { prepared } from '../server.ts'
import { ENGLISH, type TextKey } from './english.ts'

export type Values = Record<string, string | number>
/** One language file. Everything in it may be missing. */
export type Texts = {
  ui?: Partial<Record<TextKey, string>>
  /** The meanings of the Kannada lines. */
  lines?: Record<string, string>
  situations?: Record<string, { title: string; goal: string }>
  missions?: Record<string, { title: string; goal: string; know?: string[] }>
}

let texts: Texts = {}
const listeners = new Set<() => void>()
const loaded = new Map<string, Promise<Texts>>()
let wanted = ''

/** Changes every text on the screen to this language. */
export function showLanguage(code: string) {
  wanted = code
  let file = loaded.get(code)
  if (!file) {
    // English is part of the page, so it has no file.
    file = code === 'en-IN' ? Promise.resolve({}) : fetch(prepared(`texts/${code}`, `/api/texts/${code}`)).then((reply) => (reply.ok ? reply.json() : Promise.reject(new Error('No texts'))))
    loaded.set(code, file)
    file.catch(() => loaded.delete(code)) // Ask again next time. Until then it is in English.
  }
  void file.catch(() => ({})).then((found) => {
    if (wanted !== code) return // Another language was chosen while this one was loading.
    texts = found
    document.documentElement.lang = code.slice(0, 2)
    listeners.forEach((listener) => listener())
  })
}

export function fill(text: string, values: Values = {}) {
  return text.replace(/\{(\w+)\}/g, (part, name) => String(values[name] ?? part))
}

/** For code outside React. */
export const text = (key: TextKey, values?: Values) => fill(texts.ui?.[key] ?? ENGLISH[key], values)

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** The texts of the player's language, for code outside React. */
export const currentTexts = () => texts

export const useTexts = () => useSyncExternalStore(subscribe, () => texts)

/** The name and goal of a talk or mission. English comes with the thing itself. */
type Titled = { title: string; goal: string; /** What is good to know before you do this in real life. */ know?: string[] }
export function titled(kind: 'situations' | 'missions', id: string, english: Titled): Titled {
  return texts[kind]?.[id] ?? english
}

/** t('yourName') gives the words in the player's language. The page is drawn again when the language changes. */
export function useText() {
  useTexts()
  return text
}
