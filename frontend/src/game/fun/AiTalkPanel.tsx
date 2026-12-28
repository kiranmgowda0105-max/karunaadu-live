import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import HoldToTalk from '../../live/HoldToTalk.tsx'
import { text as word, titled, useText } from '../../text/text.ts'
import type { Language } from '../../text/languages.ts'
import { loadSituations, sendVoice, sendWords, startTalk, type Local, type Opening, type Phrase, type Reply, type Situation } from './aiTalk.ts'
import { playVoice, stopLine } from './lines.ts'
import PhraseRow from './PhraseRow.tsx'

type Said = { mine: true; text: string } | { mine: false; phrase: Phrase }
type Props = { local: Local; language: Language; shop: boolean; onSay: (phrase: Phrase | null) => void; onClose: () => void }

/** A real conversation with one of the AI people. They answer what you say, and always have something to answer. */
export default function AiTalkPanel({ local, language, shop, onSay, onClose }: Props) {
  const t = useText()
  const [situation, setSituation] = useState(local.situation)
  const [choices, setChoices] = useState<Record<string, Situation>>({})
  const [opening, setOpening] = useState<Opening | null>(null)
  const [said, setSaid] = useState<Said[]>([])
  const [ideas, setIdeas] = useState<Phrase[]>([])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [draft, setDraft] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const saying = useRef(onSay)
  useEffect(() => {
    saying.current = onSay
  })

  const speak = useCallback(async (phrase: Phrase) => {
    saying.current(phrase)
    setSaid((before) => [...before, { mine: false, phrase }])
    if (phrase.voice && !(await playVoice(phrase.voice))) setProblem(word('noVoice'))
  }, [])

  const begin = useCallback(async (chosen: string, stillHere: () => boolean = () => true) => {
    setOpening(null)
    setProblem('')
    setSaid([])
    try {
      const started = await startTalk({ ...local, situation: chosen }, language)
      if (!stillHere()) return
      setOpening(started)
      setIdeas(started.tips)
      await speak(started.line)
    } catch (e) {
      if (stillHere()) setProblem((e as Error).message)
    }
  }, [local, language, speak])

  useEffect(() => {
    let here = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- The talk starts when the panel opens.
    void begin(situation, () => here)
    void loadSituations().then((found) => here && setChoices(found)).catch(() => {})
    return () => {
      here = false
      stopLine()
    }
  }, [begin, situation])

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [said, busy])

  async function send(work: (talk: string) => Promise<Reply>, text: string | null) {
    if (!opening || busy) return
    setBusy(true)
    setProblem('')
    if (text) setSaid((before) => [...before, { mine: true, text }])
    try {
      const reply = await work(opening.talk)
      const { heard } = reply
      if (!text && heard) setSaid((before) => [...before, { mine: true, text: heard }])
      if (reply.problem) setProblem(reply.problem)
      if (reply.next) setIdeas([reply.next, ...opening.tips.filter((tip) => tip.kannada !== reply.next!.kannada)])
      void speak(reply.line)
    } catch (e) {
      setProblem((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function sendText(event: FormEvent) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || busy || !opening) return
    setDraft('')
    void send((talk) => sendWords(talk, text), text)
  }

  return (
    <section className="talk-panel ai-talk" aria-label={`Talking with ${local.name}, an AI person`}>
      <header>
        <strong>{local.name}</strong>
        <span><b className="ai-mark">AI</b> {local.job}</span>
        <button type="button" className="talk-leave" onClick={onClose}>{t('leave')}</button>
      </header>
      {!shop && Object.keys(choices).length > 0 && (
        <label className="ai-topic">
          {t('practise')}
          <select value={situation} onChange={(e) => setSituation(e.target.value)} disabled={busy}>
            {STREET_TALKS.filter((id) => choices[id]).map((id) => <option key={id} value={id}>{titled('situations', id, choices[id]).title}</option>)}
          </select>
        </label>
      )}
      {opening && <p className="ai-goal">🎯 {titled('situations', situation, opening).goal}</p>}
      <div className="ai-lines" ref={listRef} aria-live="polite">
        {said.map((one, i) => one.mine
          ? <p key={i} className="ai-mine">{one.text}</p>
          : <PhraseRow key={i} phrase={one.phrase} />)}
        {busy && <p className="ai-thinking">{t('thinking', { name: local.name })}</p>}
      </div>
      {problem && <p className="ai-problem" role="status">{problem}</p>}
      {opening ? (
        <>
          <HoldToTalk
            wait={busy ? t('waitAnswer') : null}
            onClip={(clip) => void send((talk) => sendVoice(talk, clip), null)}
            onProblem={setProblem}
          />
          <form onSubmit={sendText}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} placeholder={t('typeHere')} aria-label={t('typeHere')} enterKeyHint="send" />
            <button disabled={busy}>{t('send')}</button>
          </form>
          <details className="ai-ideas">
            <summary>{t('whatToSay')} {ideas[0] && <b>{ideas[0].say}</b>}</summary>
            {ideas.map((idea) => (
              <PhraseRow key={idea.kannada} phrase={idea} onUse={() => void send((talk) => sendWords(talk, idea.kannada), idea.kannada)} />
            ))}
          </details>
        </>
      ) : problem && (
        <button type="button" className="talk-hold" onClick={() => void begin(situation)}>{t('tryAgain')}</button>
      )}
      <small className="ai-note">{t('isComputer', { name: local.name })}</small>
    </section>
  )
}

/** Shopkeepers talk about their shop. With anyone else you choose what to practise. */
const STREET_TALKS = ['chat', 'way', 'room', 'office', 'college', 'doctor']
