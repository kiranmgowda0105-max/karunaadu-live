import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { text } from '../../text/text.ts'
import type { Status } from '../cityGame.ts'
import type { Game } from '../game.ts'
import type { Phrase } from './aiTalk.ts'
import { meaningOf, playVoice, stopLine, voiceOf, type LineBook } from './lines.ts'
import type { MissionInfo } from './mission.ts'
import { goWay, keepCard, loadBest, loadMissions, startMission, type Answer, type Step } from './missionApi.ts'

export type Run = { mission: string; run: string; step: Step; /** Lines answered so far. */ learned: string[] }
export type Feedback = { result: Answer['result'] | 'wrong-way'; heard: string | null; gained: number }

/** Everything about the missions that the page has to remember. The 3D part is in mission.ts, the rules are on the server. */
export function useMissions(gameRef: RefObject<Game | null>, built: number, status: Status, book: LineBook | null, paused: boolean) {
  const [open, setOpen] = useState(false)
  const [infos, setInfos] = useState<Record<string, MissionInfo>>({})
  const [best, setBest] = useState<Record<string, number>>({})
  const [run, setRun] = useState<Run | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const runRef = useRef(run)
  useEffect(() => {
    runRef.current = run
  })

  const { step = null, mission = '' } = run ?? {}
  const talking = !paused && step !== null && step.say !== null && status.mission?.distance === 'here'

  const phrase = useCallback((id: string): Phrase | null => {
    const line = book?.lines[id]
    return line ? { kannada: line.kannada, say: line.say, meaning: meaningOf(line), voice: voiceOf(id) } : null
  }, [book])

  const load = useCallback(async () => {
    setProblem('')
    try {
      const [found, points] = await Promise.all([loadMissions(), loadBest()])
      setInfos(found)
      setBest(points)
    } catch (e) {
      setProblem((e as Error).message)
    }
  }, [])

  const leave = useCallback(() => {
    gameRef.current?.closeMission()
    stopLine()
    setRun(null)
    setFeedback(null)
    setProblem('')
  }, [gameRef])

  function toggle() {
    if (open) leave()
    else void load()
    setOpen(!open)
  }

  async function start(id: string) {
    const game = gameRef.current
    if (!game || busy) return
    leave()
    setBusy(true)
    try {
      const ways = game.openMission(id, infos[id], null)
      setRun({ mission: id, ...(await startMission(id, ways)), learned: [] })
    } catch (e) {
      game.closeMission()
      setProblem((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  /** Sends one answer, and shows what the server decided. */
  const answer = useCallback(async (work: (run: string) => Promise<Answer>, walked = false) => {
    const now = runRef.current
    if (!now) return false
    setBusy(true)
    setProblem('')
    setFeedback(null)
    try {
      const reply = await work(now.run)
      if (runRef.current?.run !== now.run) return true // The player left meanwhile.
      const right = reply.result === 'right'
      setFeedback({ result: walked && !right ? 'wrong-way' : reply.result, heard: reply.heard, gained: reply.gained })
      const said = right && now.step.say
      setRun({ ...now, step: reply.step, learned: said ? [...now.learned, said] : now.learned })
      if (right) gameRef.current?.sound.bell()
      else if (walked && reply.step.hear) void playVoice(voiceOf(reply.step.hear))
      if (reply.card) keepCard(reply.card)
      if (reply.best) setBest(reply.best)
      return true
    } catch (e) {
      setProblem((e as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }, [gameRef])

  // Changing the quality or the view builds a new game, so the person needs a place in it again.
  const openedIn = useRef(built)
  useEffect(() => {
    const [game, now] = [gameRef.current, runRef.current]
    if (openedIn.current === built) return
    openedIn.current = built
    if (game && now && !now.step.done) game.openMission(now.mission, infos[now.mission], now.step.follow ? now.step.hear : null)
  }, [built, gameRef, infos])

  useEffect(() => {
    gameRef.current?.faceMission(talking)
  }, [talking, built, gameRef])

  // The player walks to one of the corners.
  const following = step?.follow === true
  useEffect(() => {
    const game = gameRef.current
    if (!following || !game) return
    game.followMission()
    game.mission.onWay = (way) => void answer((id) => goWay(id, way), true).then((sent) => {
      if (!sent) game.mission.forget(way)
    })
  }, [following, built, gameRef, answer])

  const done = step?.done === true
  useEffect(() => {
    if (done) gameRef.current?.mission.finish()
  }, [done, built, gameRef])

  // The person says their line when you arrive, and after every right answer.
  const hear = step?.hear ?? null
  const speaks = hear !== null && (talking || following || (done && Boolean(infos[mission]?.end)))
  useEffect(() => {
    if (!speaks) return
    const line = phrase(hear)
    gameRef.current?.sayInMission(line)
    const game = gameRef.current
    // A moment for the bell, so the two sounds don't mix.
    const timer = setTimeout(() => void playVoice(voiceOf(hear)).then((played) => {
      if (!played) setProblem(text('noVoice'))
    }), 500)
    return () => {
      clearTimeout(timer)
      game?.sayInMission(null)
    }
  }, [hear, speaks, phrase, gameRef])

  return { open, toggle, start, leave, load, infos, best, run, feedback, problem, setProblem, busy, talking, answer, phrase }
}

export type Missions = ReturnType<typeof useMissions>
