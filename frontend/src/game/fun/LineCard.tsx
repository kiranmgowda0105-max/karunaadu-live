import { useEffect, useRef, useState } from 'react'
import HoldToTalk from '../../live/HoldToTalk.tsx'
import type { Language } from '../../text/languages.ts'
import { useText } from '../../text/text.ts'
import type { Phrase } from './aiTalk.ts'
import type { LineBook } from './lines.ts'
import { askHelp, sayRecall, startRecall, type RecallAnswer } from './recall.ts'
import PhraseRow from './PhraseRow.tsx'

type Props = { phrase: Phrase; book: LineBook | null; language: Language; /** Starts with the test. */ test?: boolean; onClose: () => void }

/** Opens when you tap what someone says: the meaning, the voice, a star, and a test without help. */
export default function LineCard({ phrase, book, language, test = false, onClose }: Props) {
  const t = useText()
  const [testing, setTesting] = useState(test)
  const line = book && phrase.id ? book.lines[phrase.id] : null
  return (
    <section className="line-card" role="dialog" aria-label={testing ? phrase.meaning : phrase.say}>
      <button type="button" className="line-close" aria-label={t('close')} onClick={onClose}>✕</button>
      {testing && phrase.id ? <FromMemory phrase={phrase} id={phrase.id} /> : (
        <>
          <PhraseRow phrase={phrase} />
          {line?.who && <p className="line-who">{t('whoSays')}: {line.who}</p>}
          {/* People who already speak Kannada get their points for teaching. */}
          {phrase.id && language !== 'kn-IN' && <button type="button" className="line-test" onClick={() => setTesting(true)}>⭐ {t('fromMemory')}</button>}
        </>
      )}
    </section>
  )
}

/** Only the meaning is shown. The server listens, compares and counts. */
function FromMemory({ phrase, id }: { phrase: Phrase; id: string }) {
  const t = useText()
  const [shown, setShown] = useState(false)
  const [busy, setBusy] = useState(false)
  const [answer, setAnswer] = useState<RecallAnswer | null>(null)
  const [problem, setProblem] = useState('')
  const run = useRef<Promise<string> | null>(null)
  useEffect(() => {
    run.current = startRecall(id)
    run.current.catch((e: Error) => setProblem(e.message))
  }, [id])

  async function attempt(work: (run: string) => Promise<unknown>) {
    setBusy(true)
    setProblem('')
    try {
      await work(await run.current!)
    } catch (e) {
      setProblem((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const right = answer?.result === 'right'
  return (
    <div className="line-memory">
      <p>{t('memoryAsk', { meaning: phrase.meaning })}</p>
      {(shown || right) && <PhraseRow phrase={phrase} />}
      {answer && <p className="line-heard">{t('heard', { words: answer.heard })}</p>}
      {answer && (
        <p role="status" className={right ? 'line-right' : ''}>
          {!right ? t('notYet') : answer.earned ? `⭐ ${t('earned', { points: answer.earned })}` : t(answer.helped ? 'helpedRight' : 'alreadyEarned')}
        </p>
      )}
      {problem && <p role="status">{problem}</p>}
      {!right && <HoldToTalk wait={busy ? t('checking') : null} onProblem={setProblem} onClip={(clip) => void attempt(async (now) => setAnswer(await sayRecall(now, clip)))} />}
      {!right && !shown && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void attempt(async (now) => {
            await askHelp(now) // First the server knows, then the player sees it.
            setShown(true)
          })}
        >
          {t('showMe')}
        </button>
      )}
    </div>
  )
}
