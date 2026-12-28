import type { Phrase } from './aiTalk.ts'
import type { LineBook } from './lines.ts'
import PhraseRow from './PhraseRow.tsx'
import { useText } from '../../text/text.ts'

/** Opens when you tap what someone says: the meaning, the voice, and a star that puts it in your phrases. */
export default function LineCard({ phrase, book, onClose }: { phrase: Phrase; book: LineBook | null; onClose: () => void }) {
  const t = useText()
  const line = book && phrase.id ? book.lines[phrase.id] : null
  return (
    <section className="line-card" role="dialog" aria-label={phrase.say}>
      <button type="button" className="line-close" aria-label={t('close')} onClick={onClose}>✕</button>
      <PhraseRow phrase={phrase} />
      {line?.who && <p className="line-who">{t('whoSays')}: {line.who}</p>}
    </section>
  )
}
