import { prepared } from '../server.ts'

/** code is like "ta-IN". The list is in backend/src/main/resources/languages.json, for the server and the page. */
export type Language = string
export type LanguageChoice = { code: Language; name: string; english: string }

let languages: LanguageChoice[] = []

/** The page waits for this before it opens, so every other file can use the list directly. */
export async function loadLanguages() {
  const reply = await fetch(prepared('languages', '/api/languages'), { signal: AbortSignal.timeout(20_000), cache: 'no-store' })
  if (!reply.ok) throw new Error('The server is not ready')
  languages = await reply.json()
}

export const allLanguages = () => languages
export const languageName = (code: Language) => languages.find((one) => one.code === code)?.name ?? code

/** The first language of the device that we have. Otherwise English. */
export function guessLanguage(wanted: readonly string[] = navigator.languages, have = languages): Language {
  for (const each of wanted) {
    const short = each.slice(0, 2).toLowerCase()
    const found = have.find(({ code }) => code.slice(0, 2) === (short === 'or' ? 'od' : short))
    if (found) return found.code
  }
  return 'en-IN'
}
