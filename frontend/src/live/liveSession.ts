import type { Claim } from '../game/garage.ts'
import type { PlayerState } from '../game/playerState.ts'
import { Connection } from './connection.ts'
import type { JoinDetails, Lesson, Rewards, ServerMessage } from './messages.ts'
import type { Language } from '../text/languages.ts'
import { keepRewards, rewardCard } from './rewards.ts'
import { Roster } from './roster.ts'
import { Speaker } from './speaker.ts'
import { clipToWav } from './wav.ts'

const MOVES_EVERY_MS = 100
const TAKE_WAIT_MS = 4000

export type Person = { id: string; name: string; language: Language }
export type Line = { id: string; mine: boolean; original: string; translated?: string; voice?: string; spoken?: string }

/** What the page shows. A new object each time something changes, so React notices. */
export type LiveState = {
  stage: 'out' | 'joining' | 'in'
  online: boolean
  room: string
  people: number
  /** A request on its way: we asked them, or they asked us. */
  request: { person: Person; iAsked: boolean } | null
  partner: Person | null
  lines: Line[]
  /** Learning three phrases from a local, during a talk. voice is what the other person said last. */
  lesson: (Lesson & { iTeach: boolean; voice: string }) | null
  rewards: Rewards
  /** Our own last message is still being translated. */
  sending: boolean
  notice: string
}

const START: LiveState = { stage: 'out', online: false, room: '', people: 0, request: null, partner: null, lines: [], lesson: null, rewards: {}, sending: false, notice: '' }

/** Random letters that prove who we are to the server. Works without HTTPS too. */
function secret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('')
}

/** Stays the same for this browser. The server uses it for the daily limits. */
export function deviceId() {
  try {
    const old = localStorage.getItem('karunaadu-device')
    if (old) return old
    const made = secret()
    localStorage.setItem('karunaadu-device', made)
    return made
  } catch {
    return secret() // Storage is turned off in some private windows.
  }
}

/** What the session needs from the game. */
export type Body = {
  player: () => PlayerState | null
  /** The vehicle we drive now. */
  driving: () => Claim | null
  /** Someone else has our vehicle, for example after a long time without a connection. */
  getOut: () => void
}

/** Our side of the live city: joins the room, keeps the list of players and runs the talk. */
export class LiveSession {
  readonly roster = new Roster()
  state = START
  private readonly listeners = new Set<() => void>()
  private readonly speaker = new Speaker((message) => this.notify(message))
  private readonly ticket = secret()
  private readonly device = deviceId()
  private connection: Connection | null = null
  private me: { id: string; details: JoinDetails } | null = null
  private body: Body = { player: () => null, driving: () => null, getOut: () => {} }
  /** Waiting for the server to say if we get this vehicle. */
  private taking: { id: string; answer: (yes: boolean) => void } | null = null
  private lastMove = ''
  private noticeTimer = 0

  constructor() {
    setInterval(() => this.sendMove(), MOVES_EVERY_MS)
    // Closing or reloading the page counts as leaving. Going back to it joins again.
    window.addEventListener('pagehide', () => this.disconnect())
    window.addEventListener('pageshow', (event) => {
      if (event.persisted && this.me) this.connect(this.me.details)
    })
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  readonly snapshot = () => this.state

  get language() {
    return this.me?.details.language
  }

  /** The session outlives the 3D game, which is built again when the quality changes. */
  follow(body: Body) {
    this.body = body
  }

  /** Asks the server for a vehicle. Two players may press F at the same moment, and only the server knows who was first. */
  async take(claim: Claim) {
    if (this.state.stage !== 'in') return true // Alone in the city, everything is free.
    if (!this.state.online) return false
    this.taking?.answer(false)
    const { id, kind: vehicle, paint, x, z, heading } = claim
    this.connection?.send({ type: 'take', id, vehicle, paint, x, z, heading })
    const answer = await new Promise<boolean>((resolve) => {
      this.taking = { id, answer: resolve }
      setTimeout(() => resolve(false), TAKE_WAIT_MS)
    })
    if (this.taking?.id === id) this.taking = null
    return answer
  }

  /** We got out here. Anyone may take it now. */
  park({ id, x, z, heading }: Claim) {
    this.connection?.send({ type: 'park', id, x, z, heading })
  }

  /** Call this from a tap: phones only allow sound that starts with one. */
  join(details: JoinDetails) {
    this.speaker.unlock()
    this.set({ ...START, stage: 'joining', room: details.room })
    this.connect(details)
  }

  leaveRoom() {
    this.disconnect()
    this.me = null
    this.speaker.stop()
    this.roster.reset([])
    this.roster.bubbles.clear()
    this.set(START)
  }

  ask(id: string) {
    this.connection?.send({ type: 'ask', id })
  }

  answer(yes: boolean) {
    this.speaker.unlock()
    this.connection?.send({ type: 'answer', yes })
    if (!yes) this.set({ request: null })
  }

  /** The server translates into the new language from the next message on. */
  changeLanguage(language: Language) {
    if (!this.me) return
    this.me.details.language = language
    this.connection?.send({ type: 'language', language })
  }

  /** Ends a talk, or takes back a request. */
  end() {
    this.connection?.send({ type: 'end' })
  }

  startLesson() {
    this.speaker.unlock()
    this.connection?.send({ type: 'lesson' })
  }

  /** The local decides if the phrase was said well. The server also checks the words. */
  judge(yes: boolean) {
    this.connection?.send({ type: 'judge', yes })
  }

  stopLesson() {
    this.connection?.send({ type: 'stop-lesson' })
  }

  block(id: string, report: boolean) {
    this.connection?.send({ type: report ? 'report' : 'block', id })
    this.notify(report ? 'Reported and blocked. Thank you for telling us.' : 'Blocked. They can’t ask you again.')
  }

  say(text: string) {
    if (!this.connection || !this.state.online) return false
    this.connection.send({ type: 'say', text })
    this.startSending()
    return true
  }

  async sendClip(clip: Blob) {
    this.startSending()
    // If this browser can't convert it, send the recording as it is.
    const wav = await clipToWav(clip).catch(() => clip)
    if (!this.connection?.sendClip(wav)) this.stopSending('No connection. Please say it again in a moment.')
  }

  replay(source: string) {
    this.speaker.stop()
    this.speaker.play(source)
  }

  notify(notice: string) {
    clearTimeout(this.noticeTimer)
    this.set({ notice })
    if (notice) this.noticeTimer = window.setTimeout(() => this.set({ notice: '' }), Math.max(5000, notice.length * 70))
  }

  private connect(details: JoinDetails) {
    this.disconnect()
    this.connection = new Connection(
      () => ({ type: 'join', ticket: this.ticket, device: this.device, card: rewardCard(), ...details, ...this.moveNow() }),
      (message) => this.receive(message, details),
      () => {
        this.stopSending()
        this.set({ online: false })
      },
    )
  }

  private disconnect() {
    this.connection?.close()
    this.connection = null
  }

  private moveNow() {
    const player = this.body.player()
    if (!player) return { x: 0, z: 0, heading: 0, speed: 0, mode: 'walking' }
    const { x, z, heading, speed, mode, vehicle } = player
    return { x, z, heading, speed, mode, vehicle }
  }

  /** Nothing is sent while standing still. */
  private sendMove() {
    if (!this.state.online) return
    const move = this.moveNow()
    const text = JSON.stringify(move)
    if (text === this.lastMove) return
    this.lastMove = text
    this.connection?.send({ type: 'move', ...move })
  }

  private receive(message: ServerMessage, details: JoinDetails) {
    switch (message.type) {
      case 'joined': {
        this.me = { id: message.you, details }
        this.lastMove = ''
        this.roster.reset(message.players, message.you, message.vehicles)
        const asked = message.asking ?? message.askedBy
        const person = asked ? this.person(asked) : null
        const partner = message.talkingTo ? this.person(message.talkingTo) : null
        this.set({
          stage: 'in', online: true, partner,
          request: person && { person, iAsked: message.asking !== undefined },
          lines: partner ? this.state.lines : [],
          lesson: null, // If there is one, it comes next.
          rewards: message.rewards ?? {},
        })
        const mine = this.body.driving()
        if (mine) void this.take(mine).then((yes) => yes || this.body.getOut())
        break
      }
      case 'player':
        this.roster.put(message.player)
        // They may have chosen another language during our talk.
        if (message.player.id === this.state.partner?.id) this.set({ partner: this.person(message.player.id) })
        break
      case 'player-left':
        this.roster.remove(message.id)
        break
      case 'vehicle':
        this.roster.vehicles.set(message.vehicle.id, message.vehicle)
        if (message.vehicle.driver === this.me?.id && this.taking?.id === message.vehicle.id) this.taking.answer(true)
        return
      case 'vehicle-gone':
        this.roster.vehicles.delete(message.id)
        this.roster.goneVehicles.push(message.id)
        return
      case 'take-refused':
        if (this.taking?.id === message.id) this.taking.answer(false)
        this.notify(message.message)
        return
      case 'moves':
        this.roster.move(message.spots)
        return // Too often to re-draw the page.
      case 'asking':
      case 'asked': {
        const person = this.person(message.id)
        if (person) this.set({ request: { person, iAsked: message.type === 'asking' } })
        break
      }
      case 'ask-ended':
        this.set({ request: null })
        if (message.reason) this.notify(message.reason)
        break
      case 'talk-started':
        this.set({ request: null, partner: this.person(message.id), lines: [], lesson: null, sending: false })
        break
      case 'talk-ended':
        this.speaker.stop()
        this.roster.bubbles.clear()
        this.set({ partner: null, lines: [], lesson: null, sending: false })
        if (message.reason) this.notify(message.reason)
        break
      case 'translating':
        if (this.state.partner) this.roster.wait(this.state.partner.id)
        break
      case 'idle':
        if (this.state.partner) this.roster.stopWaiting(this.state.partner.id)
        break
      case 'line': {
        const mine = message.by === this.me?.id
        const line: Line = { id: message.line, mine, original: message.original, voice: message.voice }
        this.set({ lines: [...this.state.lines, line].slice(-30) })
        this.roster.say(mine ? 'me' : message.by, message.original)
        // The real voice always plays first: hearing a real person is how you learn.
        if (message.voice) this.speaker.play(message.voice)
        break
      }
      case 'line-translated': {
        const line = this.change(message.line, { translated: message.translated })
        if (!line) break
        // Each reader sees their own language big.
        if (line.mine) this.roster.say('me', line.original, message.translated)
        else if (this.state.partner) this.roster.say(this.state.partner.id, message.translated, line.original)
        break
      }
      case 'line-spoken':
        this.change(message.line, { spoken: message.voice })
        this.speaker.play(message.voice)
        break
      case 'lesson': {
        const { teacher, phrases, number, stage, heard, match } = message
        // A new phrase starts without the last one's voice.
        const voice = this.state.lesson?.number === number ? this.state.lesson.voice : ''
        this.set({ lesson: { teacher, phrases, number, stage, heard, match, voice, iTeach: teacher === this.me?.id } })
        break
      }
      case 'lesson-ended':
        this.speaker.stop()
        this.set({ lesson: null })
        break
      case 'lesson-voice':
        if (this.state.lesson) this.set({ lesson: { ...this.state.lesson, voice: message.voice } })
        this.speaker.play(message.voice)
        break
      case 'lesson-meaning':
        this.speaker.play(message.voice)
        break
      case 'rewards':
        keepRewards(message.card)
        this.set({ rewards: message.rewards })
        break
      case 'done':
        this.stopSending()
        break
      case 'failed':
        this.stopSending(message.message)
        break
      case 'error':
        if (this.state.stage === 'joining') this.leaveRoom()
        this.notify(message.message)
        break
    }
    const people = this.roster.players.size + 1
    if (this.state.stage === 'in' && people !== this.state.people) this.set({ people })
  }

  private person(id: string): Person | null {
    const other = this.roster.players.get(id)
    return other ? { id, name: other.name, language: other.language } : null
  }

  private change(id: string, part: Partial<Line>) {
    const lines = this.state.lines.map((line) => (line.id === id ? { ...line, ...part } : line))
    this.set({ lines })
    return lines.find((line) => line.id === id)
  }

  private startSending() {
    this.roster.wait('me')
    this.set({ sending: true })
  }

  private stopSending(problem = '') {
    this.roster.stopWaiting('me')
    if (this.state.sending) this.set({ sending: false })
    if (problem) this.notify(problem)
  }

  private set(part: Partial<LiveState>) {
    this.state = { ...this.state, ...part }
    this.listeners.forEach((listener) => listener())
  }
}
