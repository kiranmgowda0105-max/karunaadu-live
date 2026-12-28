import { useEffect, useState } from 'react'
import { loadSituations, type Phrase, type Situation } from './aiTalk.ts'
import { phraseOf, stopLine, type LineBook } from './lines.ts'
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

/** What people say on the street. The first part of the id says where. */
const STREET = /^(slang|cricket|wedding|fight|tea|cow|rally|driver)-|^meter$/

/** Useful phrases sorted by who needs them, and the ones the player saved. */
export default function PhraseBook({ book, onClose, onTest }: { book: LineBook; onClose: () => void; onTest?: (phrase: Phrase) => void }) {
  const t = useText()
  const saved = useSavedPhrases()
  const [situations, setSituations] = useState<(Situation & { id: string })[]>([])
  useEffect(() => {
    void loadSituations().then((found) => setSituations(Object.entries(found).map(([id, one]) => ({ ...one, id })))).catch(() => {})
    return stopLine
  }, [])

  const street = Object.values(book.lines).filter(({ id }) => STREET.test(id))

  return (
    <section className="phrase-book" aria-label="Kannada phrases">
      <header>
        <strong>{t('myKannada')}</strong>
        <button type="button" onClick={onClose}>{t('close')}</button>
      </header>
      <details open>
        <summary>★ {t('saved')} ({saved.length})</summary>
        {saved.length === 0 && <p>{t('saveHint')}</p>}
        {saved.map((one) => <PhraseRow key={one.kannada} phrase={one} onTest={onTest} />)}
      </details>
      <details>
        <summary>{t('streetKannada')}</summary>
        {street.map((line) => <PhraseRow key={line.id} phrase={phraseOf(line)} onTest={onTest} />)}
      </details>
      {FOR.map(({ who, title }) => (
        <details key={who}>
          <summary>{t(title)}</summary>
          {situations.filter((one) => one.who === who).map((one) => (
            <section key={one.id}>
              <h3>{titled('situations', one.id, one).title}</h3>
              {one.tips.map((id) => <PhraseRow key={id} phrase={phraseOf(book.lines[id])} onTest={onTest} />)}
            </section>
          ))}
        </details>
      ))}
    </section>
  )
}
