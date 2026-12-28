import { meaningOf, useLines } from '../game/fun/lines.ts'
import { useText } from '../text/text.ts'
import type { LiveSession, LiveState, Person } from './liveSession.ts'

type Props = { session: LiveSession; lesson: NonNullable<LiveState['lesson']>; rewards: LiveState['rewards']; partner: Person }

/** Three phrases from a local. The server decides every step; this only shows where we are. */
export default function LessonCard({ session, lesson, rewards, partner }: Props) {
  const t = useText()
  const book = useLines()
  const { iTeach, stage, number, phrases, heard, match, voice } = lesson
  const { name } = partner

  if (stage === 'done') {
    return (
      <div className="lesson lesson-done" role="status">
        <strong>{iTeach ? `🎓 ${t('guruWon', { name })}` : `🏅 ${t('stampWon', { name })}`}</strong>
        <span>{iTeach ? t('guruPoints', { count: rewards.guru ?? 0 }) : `${t('stamps', { count: rewards.stamps ?? 0 })} · ${t('kannadaPoints', { count: rewards.kannada ?? 0 })}`}</span>
        <ul>
          {phrases.map((id) => book?.lines[id] && (
            <li key={id}><span lang="kn">{book.lines[id].kannada}</span> {book.lines[id].say}</li>
          ))}
        </ul>
        <button type="button" onClick={() => session.stopLesson()}>{t('close')}</button>
      </div>
    )
  }

  const line = book?.lines[phrases[number]]
  const step = iTeach
    ? { say: t('teachSay', { name }), repeat: t('teachWait', { name }), judge: t('teachJudge', { name }) }[stage]
    : { say: t('learnWait', { name }), repeat: t('sayThis'), judge: t('learnJudge', { name }) }[stage]

  return (
    <div className="lesson">
      <p className="lesson-top">
        <span>{t('lesson')} {number + 1}/{phrases.length}</span>
        <button type="button" onClick={() => session.stopLesson()}>{t('stopLesson')}</button>
      </p>
      <p className="lesson-step" role="status">{step}</p>
      {line && (
        <p className="lesson-phrase">
          <strong lang="kn">{line.kannada}</strong>
          <span>{line.say}</span>
          <em>{meaningOf(line)}</em>
        </p>
      )}
      {heard && <p className="lesson-heard">{match ? '✓' : '✗'} {t('heard', { words: heard })}</p>}
      {stage === 'repeat' && heard && !iTeach && <p className="lesson-heard">{t('notYet')}</p>}
      {stage === 'judge' && iTeach && !match && <p className="lesson-heard">{t('wordsDiffer')}</p>}
      <p className="lesson-buttons">
        {voice && <button type="button" onClick={() => session.replay(voice)}>▶ {name}</button>}
        {stage === 'judge' && iTeach && <>
          <button type="button" className="yes" disabled={!match} onClick={() => session.judge(true)}>{t('correct')}</button>
          <button type="button" onClick={() => session.judge(false)}>{t('again')}</button>
        </>}
      </p>
    </div>
  )
}
