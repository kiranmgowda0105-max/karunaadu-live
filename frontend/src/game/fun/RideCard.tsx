import { useEffect, useState } from 'react'
import type { Language } from '../../live/messages.ts'
import { AREAS } from '../world/plan.ts'
import { meaningOf, sayLine, type LineBook } from './lines.ts'
import type { RideStatus } from './ride.ts'

type Props = { ride: RideStatus; wrong: number; book: LineBook; language: Language; onMap: () => void; onCancel: () => void }

/** Which line the passenger says at this moment. */
const lineOf = ({ stage, to }: RideStatus) => (stage === 'asking' ? `ride-${to}` : stage === 'going' ? 'ride-go' : 'ride-stop')

export default function RideCard({ ride, wrong, book, language, onMap, onCancel }: Props) {
  const [hint, setHint] = useState(false)
  const id = lineOf(ride)
  const line = book.lines[id]
  const area = AREAS.find((each) => each.id === ride.to)!

  useEffect(() => {
    void sayLine(id)
  }, [id])
  useEffect(() => {
    if (wrong) void sayLine('ride-wrong')
  }, [wrong])

  return (
    <section className="ride-card" aria-label="Your passenger" aria-live="polite">
      <p className="ride-who"><b className="ai-mark">AI</b> {ride.name}, your passenger</p>
      {ride.stage === 'going' ? (
        <p className="ride-line">
          <strong>To <span lang="kn">{area.kannada}</span> · {area.english}</strong>
          <span>{ride.metres >= 1000 ? `${(ride.metres / 1000).toFixed(1)} km` : `${ride.metres} m`} left. Follow the yellow line on the map.</span>
        </p>
      ) : (
        <p className="ride-line">
          <strong lang="kn">{line.kannada}</strong>
          <span>{line.say}</span>
          {(hint || ride.stage === 'done') && <em>{meaningOf(line, language)}</em>}
        </p>
      )}
      {ride.stage === 'asking' && (
        <>
          {wrong > 0 && <p className="ride-wrong"><span lang="kn">{book.lines['ride-wrong'].kannada}</span> · {meaningOf(book.lines['ride-wrong'], language)}</p>}
          <div className="lesson-buttons">
            <button type="button" className="yes" onClick={onMap}>Pick the place on the map</button>
            <button type="button" onClick={() => sayLine(id)}>🔊 Listen</button>
            <button type="button" onClick={() => setHint(true)}>Hint</button>
          </div>
        </>
      )}
      {ride.stage === 'done' ? (
        <p className="ride-wrong">Trip done. <span lang="kn">{book.lines.thanks.kannada}</span>!</p>
      ) : (
        <button type="button" className="ride-cancel" onClick={onCancel}>End trip</button>
      )}
    </section>
  )
}
