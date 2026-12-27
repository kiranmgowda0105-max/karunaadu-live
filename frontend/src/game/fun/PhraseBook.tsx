import { useEffect, useState } from 'react'
import type { Language } from '../../live/messages.ts'
import { loadSituations, type Phrase, type Situation } from './aiTalk.ts'
import { meaningOf, stopLine, voiceOf, type LineBook } from './lines.ts'
import PhraseRow from './PhraseRow.tsx'
import { useSavedPhrases } from './savedPhrases.ts'

const FOR = [
  { who: 'newcomer', title: 'New in the city' },
  { who: 'student', title: 'Students' },
  { who: 'office worker', title: 'Office workers' },
  { who: 'everyone', title: 'Every day' },
]

/** Useful phrases sorted by who needs them, and the ones the player saved. */
export default function PhraseBook({ book, language, onClose }: { book: LineBook; language: Language; onClose: () => void }) {
  const saved = useSavedPhrases()
  const [situations, setSituations] = useState<Situation[]>([])
  useEffect(() => {
    void loadSituations().then((found) => setSituations(Object.values(found))).catch(() => {})
    return stopLine
  }, [])

  const phrase = (id: string): Phrase => {
    const line = book.lines[id]
    return { kannada: line.kannada, say: line.say, meaning: meaningOf(line, language), voice: voiceOf(id) }
  }

  return (
    <section className="phrase-book" aria-label="Kannada phrases">
      <header>
        <strong>My Kannada</strong>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      <details open>
        <summary>★ Saved ({saved.length})</summary>
        {saved.length === 0 && <p>Press ☆ next to a phrase to keep it here.</p>}
        {saved.map((one) => <PhraseRow key={one.kannada} phrase={one} />)}
      </details>
      {FOR.map(({ who, title }) => (
        <details key={who}>
          <summary>{title}</summary>
          {situations.filter((one) => one.who === who).map((one) => (
            <section key={one.title}>
              <h3>{one.title}</h3>
              {one.tips.map((id) => <PhraseRow key={id} phrase={phrase(id)} />)}
            </section>
          ))}
        </details>
      ))}
    </section>
  )
}
