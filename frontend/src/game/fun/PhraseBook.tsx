import { useEffect, useState } from 'react'
import { loadSituations, type Phrase, type Situation } from './aiTalk.ts'
import { meaningOf, stopLine, voiceOf, type LineBook } from './lines.ts'
import PhraseRow from './PhraseRow.tsx'
import type { TextKey } from '../../text/english.ts'
import { titled, useText } from '../../text/text.ts'
import { useSavedPhrases } from './savedPhrases.ts'

const FOR: { who: string; title: TextKey }[] = [
  { who: 'newcomer', title: 'forNewcomers' },
  { who: 'student', title: 'forStudents' },
  { who: 'office worker', title: 'forOffice' },
  { who: 'everyone', title: 'forEveryone' },
]

/** Useful phrases sorted by who needs them, and the ones the player saved. */
export default function PhraseBook({ book, onClose }: { book: LineBook; onClose: () => void }) {
  const t = useText()
  const saved = useSavedPhrases()
  const [situations, setSituations] = useState<(Situation & { id: string })[]>([])
  useEffect(() => {
    void loadSituations().then((found) => setSituations(Object.entries(found).map(([id, one]) => ({ ...one, id })))).catch(() => {})
    return stopLine
  }, [])

  const phrase = (id: string): Phrase => {
    const line = book.lines[id]
    return { kannada: line.kannada, say: line.say, meaning: meaningOf(line), voice: voiceOf(id) }
  }

  return (
    <section className="phrase-book" aria-label="Kannada phrases">
      <header>
        <strong>{t('myKannada')}</strong>
        <button type="button" onClick={onClose}>{t('close')}</button>
      </header>
      <details open>
        <summary>★ {t('saved')} ({saved.length})</summary>
        {saved.length === 0 && <p>{t('saveHint')}</p>}
        {saved.map((one) => <PhraseRow key={one.kannada} phrase={one} />)}
      </details>
      {FOR.map(({ who, title }) => (
        <details key={who}>
          <summary>{t(title)}</summary>
          {situations.filter((one) => one.who === who).map((one) => (
            <section key={one.id}>
              <h3>{titled('situations', one.id, one).title}</h3>
              {one.tips.map((id) => <PhraseRow key={id} phrase={phrase(id)} />)}
            </section>
          ))}
        </details>
      ))}
    </section>
  )
}
