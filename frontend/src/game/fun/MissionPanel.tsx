import { useState, type FormEvent } from 'react'
import HoldToTalk from '../../live/HoldToTalk.tsx'
import { titled, useText } from '../../text/text.ts'
import type { Status } from '../cityGame.ts'
import { playVoice } from './lines.ts'
import { pickPhrase, sendMissionVoice, sendMissionWords } from './missionApi.ts'
import type { Direction } from './missionPlace.ts'
import PhraseRow from './PhraseRow.tsx'
import type { Missions } from './useMissions.ts'

/** The list of missions, or the card of the one being played. */
export default function MissionPanel({ missions, status, onWay }: { missions: Missions; status: Status; /** Only without 3D: buttons to choose the way. */ onWay?: (way: Direction) => void }) {
  const { run, infos } = missions
  if (!run) return <MissionList missions={missions} />
  const info = infos[run.mission]
  const { title, know } = titled('missions', run.mission, info)
  if (run.step.done) return <MissionDone missions={missions} title={title} know={know} />
  if (missions.talking) return <MissionTalk key={run.step.number} missions={missions} title={title} name={info.person} />
  return <MissionWay missions={missions} status={status} title={title} name={info.person} know={know} onWay={onWay} />
}

/** What is good to know before you do this in real life, such as renting a room in a PG. */
function Know({ list }: { list?: string[] }) {
  return list && <ul className="mission-know">{list.map((each) => <li key={each}>{each}</li>)}</ul>
}

function MissionList({ missions: { infos, best, start, toggle, load, busy, problem } }: { missions: Missions }) {
  const t = useText()
  const total = Object.values(best).reduce((sum, points) => sum + points, 0)
  return (
    <section className="phrase-book missions" aria-label={t('missions')}>
      <header>
        <strong>{t('chooseMission')}</strong>
        <button type="button" onClick={toggle}>{t('close')}</button>
      </header>
      <p className="mission-total">⭐ {t('score', { points: total })}</p>
      {problem && <p className="ai-problem" role="status">{problem}</p>}
      {problem && Object.keys(infos).length === 0 && <button type="button" onClick={() => void load()}>{t('tryAgain')}</button>}
      {Object.entries(infos).map(([id, info]) => {
        const { title, goal } = titled('missions', id, info)
        const points = best[id]
        return (
          <article key={id} className="phrase">
            <p>
              <strong>{points ? '✓ ' : ''}{title}</strong>
              <span>{goal}</span>
              <em>{t('phrases', { count: info.steps.length })} · {t('minutes', { count: 2 })}{points ? ` · ${t('best', { points })}` : ''}</em>
            </p>
            <div className="lesson-buttons">
              <button type="button" className="yes" disabled={busy} onClick={() => void start(id)}>{points ? t('playAgain') : t('start')}</button>
            </div>
          </article>
        )
      })}
    </section>
  )
}

type CardProps = { missions: Missions; title: string; name: string }

function Feedback({ missions: { feedback, problem } }: { missions: Missions }) {
  const t = useText()
  return (
    <>
      {feedback && (
        <p className={`mission-result ${feedback.result}`} role="status">
          <b>{t(RESULTS[feedback.result === 'wrong' && !feedback.heard ? 'picked' : feedback.result])}{feedback.gained ? ` +${feedback.gained}` : ''}</b>
          {feedback.heard && <span>{t('heard', { words: feedback.heard })}</span>}
        </p>
      )}
      {problem && <p className="ai-problem" role="status">{problem}</p>}
    </>
  )
}
const RESULTS = { right: 'right', close: 'notYet', wrong: 'tryAgain', picked: 'wrongPick', 'wrong-way': 'wrongWay' } as const

const WAYS: [Direction, string, string][] = [['dir-left', '⬅', 'Left'], ['dir-straight', '⬆', 'Straight'], ['dir-right', '➡', 'Right']]

/** On the way to the person, or following the directions they gave. */
function MissionWay({ missions, status, title, name, know, onWay }: CardProps & { status: Status; know?: string[]; onWay?: (way: Direction) => void }) {
  const t = useText()
  const [hint, setHint] = useState(false)
  const { step } = missions.run!
  const { distance = 'far', metres = 0 } = status.mission ?? {}
  const line = step.follow && step.hear ? missions.phrase(step.hear) : null
  return (
    <section className="ride-card" aria-label={title} aria-live="polite">
      <p className="ride-who">🎯 {title}</p>
      {line ? (
        <>
          <p>{t('whichWay')}</p>
          <p className="ride-line">
            <strong lang="kn">{line.kannada}</strong>
            <span>{line.say}</span>
            {hint && <em>{line.meaning}</em>}
          </p>
          <div className="lesson-buttons">
            <button type="button" onClick={() => void playVoice(line.voice!)}>🔊 {t('listen')}</button>
            <button type="button" onClick={() => setHint(true)}>{t('hint')}</button>
          </div>
          {onWay && (
            <div className="mission-ways">
              {WAYS.map(([way, arrow, name]) => (
                <button key={way} type="button" aria-label={name} disabled={missions.busy} onClick={() => onWay(way)}>{arrow}</button>
              ))}
            </div>
          )}
        </>
      ) : (
        <p>{distance === 'near' && status.mode === 'driving' ? t('comeCloser', { name }) : `${t('goTo', { name })}${metres ? ` ${metres} m` : ''}`}</p>
      )}
      <Know list={know} />
      <Feedback missions={missions} />
      <button type="button" className="ride-cancel" onClick={missions.leave}>{t('stopMission')}</button>
    </section>
  )
}

/** Face to face: they say a line, and you answer in Kannada. */
function MissionTalk({ missions, title, name }: CardProps) {
  const t = useText()
  const { run, busy, answer, phrase, setProblem, feedback } = missions
  const { step } = run!
  const [picking, setPicking] = useState(false)
  const [draft, setDraft] = useState('')
  const theirs = step.hear ? phrase(step.hear) : null
  const mine = step.say ? phrase(step.say) : null

  function sendText(event: FormEvent) {
    event.preventDefault()
    const words = draft.trim()
    if (!words || busy) return
    setDraft('')
    void answer((id) => sendMissionWords(id, words))
  }

  return (
    <section className="talk-panel ai-talk mission-talk" aria-label={title}>
      <header>
        <strong>{name}</strong>
        <span><b className="ai-mark">AI</b> {step.number}/{step.of} · {t('score', { points: step.points })}</span>
        <button type="button" className="talk-leave" onClick={missions.leave}>{t('leave')}</button>
      </header>
      {/* The result of the last answer, above the next line. */}
      {feedback && <Feedback missions={{ ...missions, problem: '' }} />}
      {theirs && <PhraseRow phrase={theirs} />}
      {picking && mine ? (
        <>
          <p className="ai-goal">{t('pickRight', { meaning: mine.meaning })}</p>
          <div className="mission-choices">
            {step.choices.map((id) => {
              const choice = phrase(id)
              return choice && (
                <button key={id} type="button" disabled={busy} onClick={() => void answer((now) => pickPhrase(now, id))}>
                  <strong lang="kn">{choice.kannada}</strong> {choice.say}
                </button>
              )
            })}
          </div>
        </>
      ) : mine && (
        <>
          <p className="ai-goal">{t('sayThis')}</p>
          <PhraseRow phrase={mine} />
        </>
      )}
      <Feedback missions={{ ...missions, feedback: null }} />
      {!picking && (
        <div className="mission-actions">
          <HoldToTalk wait={busy ? t('waitAnswer') : null} onClip={(clip) => void answer((id) => sendMissionVoice(id, clip))} onProblem={setProblem} />
          <form onSubmit={sendText}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} placeholder={t('typeHere')} aria-label={t('typeHere')} enterKeyHint="send" autoCapitalize="none" />
            <button disabled={busy}>{t('send')}</button>
          </form>
          <button type="button" className="ride-cancel" onClick={() => setPicking(true)}>{t('pickInstead')}</button>
        </div>
      )}
      <small className="ai-note">{t('isComputer', { name })}</small>
    </section>
  )
}

function MissionDone({ missions, title, know }: { missions: Missions; title: string; know?: string[] }) {
  const t = useText()
  const { run, best, infos, phrase, start, leave, problem } = missions
  const ids = Object.keys(infos)
  // The next one that was never played, or simply the next one.
  const after = [...ids.slice(ids.indexOf(run!.mission) + 1), ...ids].filter((id) => id !== run!.mission)
  const next = after.find((id) => !best[id]) ?? after[0]
  return (
    <section className="phrase-book missions" aria-label={t('missionDone')}>
      <header>
        <strong>🎉 {t('missionDone')}</strong>
        <button type="button" onClick={leave}>{t('close')}</button>
      </header>
      <p>{title}</p>
      <p className="mission-total">⭐ {t('score', { points: run!.step.points })} · {t('best', { points: best[run!.mission] ?? 0 })}</p>
      {problem && <p className="ai-problem" role="status">{problem}</p>}
      <div className="lesson-buttons">
        <button type="button" className="yes" onClick={() => void start(next)}>{t('nextMission')}: {titled('missions', next, infos[next]).title}</button>
        <button type="button" onClick={() => void start(run!.mission)}>{t('playAgain')}</button>
        <button type="button" onClick={missions.toggle}>{t('freeRoam')}</button>
      </div>
      <Know list={know} />
      <h3>{t('youLearned')}</h3>
      {run!.learned.map((id) => {
        const line = phrase(id)
        return line && <PhraseRow key={id} phrase={line} />
      })}
    </section>
  )
}
