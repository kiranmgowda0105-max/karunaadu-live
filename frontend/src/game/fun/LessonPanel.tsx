import { useEffect, useState } from 'react'
import type { Language } from '../../live/messages.ts'
import { meaningOf, sayLine, stopLine, type Line, type LineBook } from './lines.ts'

export type Lesson = { id: string; name: string; job: string; topic: string }
type Props = { lesson: Lesson; book: LineBook; language: Language; onSay: (line: Line | null) => void; onClose: () => void }

/** Three short phrases from one of the AI people. For real practice you talk to a real person. */
export default function LessonPanel({ lesson, book, language, onSay, onClose }: Props) {
  const ids = book.lessons[lesson.topic] ?? book.lessons.street
  const [step, setStep] = useState(0)
  const [silent, setSilent] = useState(false)
  const line = book.lines[ids[step]] as Line | undefined

  async function say(id: string, slowly = false) {
    onSay(book.lines[id])
    setSilent(!(await sayLine(id, slowly)))
  }

  // The first phrase is said at once. The panel opens with a tap or a key, so browsers allow the sound.
  useEffect(() => {
    onSay(book.lines[ids[0]])
    void sayLine(ids[0]).then((heard) => setSilent(!heard))
    return stopLine
    // Only once, when the panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <section className="talk-panel lesson" aria-label="Learn Kannada">
      <header>
        <strong>{lesson.name}</strong>
        <span><b className="ai-mark">AI</b> {lesson.job}</span>
        <button type="button" className="talk-leave" onClick={onClose}>Leave</button>
      </header>
      {line ? (
        <>
          <p className="lesson-step">Phrase {step + 1} of {ids.length}</p>
          <p className="lesson-line">
            <strong lang="kn">{line.kannada}</strong>
            <span>{line.say}</span>
            <em lang={language === 'hi-IN' ? 'hi' : 'en'}>{meaningOf(line, language)}</em>
          </p>
          {silent && <p className="lesson-step">The voice is not ready now. Read it aloud instead.</p>}
          <div className="lesson-buttons">
            <button type="button" onClick={() => say(ids[step])}>🔊 Listen</button>
            <button type="button" onClick={() => say(ids[step], true)}>Slowly</button>
            <button
              type="button"
              className="yes"
              onClick={() => {
                setStep(step + 1)
                if (step + 1 < ids.length) void say(ids[step + 1])
                else onSay(null)
              }}
            >
              {step + 1 < ids.length ? 'Next phrase' : 'Finish'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="lesson-line">
            <strong>Well done!</strong>
            <span>Now try these phrases on a real Kannadiga. Look for a green dot near a name.</span>
          </p>
          <div className="lesson-buttons">
            <button type="button" onClick={() => { setStep(0); void say(ids[0]) }}>Again</button>
            <button type="button" className="yes" onClick={onClose}>Close</button>
          </div>
        </>
      )}
    </section>
  )
}
