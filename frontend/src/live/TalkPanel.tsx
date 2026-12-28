import { useEffect, useRef, useState, type FormEvent } from 'react'
import HoldToTalk from './HoldToTalk.tsx'
import LessonCard from './LessonCard.tsx'
import type { LiveSession, LiveState, Person } from './liveSession.ts'
import { languageName } from '../text/languages.ts'
import { useText } from '../text/text.ts'

/** Shown while two people are connected. The game keeps running behind it. */
export default function TalkPanel({ session, state, partner }: { session: LiveSession; state: LiveState; partner: Person }) {
  const t = useText()
  const [draft, setDraft] = useState('')
  const [asking, setAsking] = useState<'block' | 'report' | null>(null)
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [state.lines])

  function sendText(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (text && !state.sending && session.say(text)) setDraft('')
  }

  const { lesson } = state
  const running = lesson !== null && lesson.stage !== 'done'
  // A learner speaks only when it is their turn. The local may say the phrase again at any time.
  const notMyTurn = running && !lesson.iTeach && lesson.stage !== 'repeat'
  const wait = !state.online ? t('reconnecting')
    : state.sending ? t(running ? 'checking' : 'translating')
    : notMyTurn ? t(lesson.stage === 'say' ? 'learnWait' : 'learnJudge', { name: partner.name })
    : null
  const iTeach = session.language === 'kn-IN'
  const canLearn = iTeach !== (partner.language === 'kn-IN')

  return (
    <section className="talk-panel" aria-label={`Talking with ${partner.name}`}>
      <header>
        <strong>{partner.name}</strong> <span>{languageName(partner.language)}</span>
        <button type="button" onClick={() => setAsking('block')}>{t('block')}</button>
        <button type="button" onClick={() => setAsking('report')}>{t('report')}</button>
        <button type="button" className="talk-leave" onClick={() => session.end()}>{t('leave')}</button>
      </header>
      {asking && (
        <p className="talk-confirm">
          {asking === 'block' ? t('sureBlock', { name: partner.name }) : t('sureReport', { name: partner.name })}
          <button type="button" onClick={() => session.block(partner.id, asking === 'report')}>{t('yes')}</button>
          <button type="button" onClick={() => setAsking(null)}>{t('no')}</button>
        </p>
      )}
      {lesson
        ? <LessonCard session={session} lesson={lesson} rewards={state.rewards} partner={partner} />
        : canLearn && (
          <button type="button" className="lesson-start" onClick={() => session.startLesson()}>
            🎓 {t(iTeach ? 'teachPhrases' : 'learnPhrases', { name: partner.name })}
          </button>
        )}
      <ul ref={listRef} aria-live="polite" hidden={running && state.lines.length === 0}>
        {state.lines.map((line) => (
          <li key={line.id} className={line.mine ? 'mine' : undefined}>
            <span>{line.mine ? line.original : (line.translated ?? line.original)}</span>
            {line.translated && <small>{line.mine ? line.translated : line.original}</small>}
            {(line.voice || line.spoken) && (
              <span className="talk-replay">
                {line.voice && <button type="button" onClick={() => session.replay(line.voice!)}>▶ {t('realVoice')}</button>}
                {line.spoken && <button type="button" onClick={() => session.replay(line.spoken!)}>▶ {t('translation')}</button>}
              </span>
            )}
          </li>
        ))}
      </ul>
      <HoldToTalk wait={wait} onClip={(clip) => void session.sendClip(clip)} onProblem={(message) => session.notify(message)} />
      <form onSubmit={sendText}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={300}
          placeholder={t('typeHere')}
          aria-label={t('typeHere')}
          enterKeyHint="send"
        />
        <button disabled={state.sending || !state.online}>{t('send')}</button>
      </form>
    </section>
  )
}
