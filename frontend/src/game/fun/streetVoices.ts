import type { Crowd, Member } from '../people/crowd.ts'
import type { Sound } from '../sound.ts'
import { isSpeaking, loadLines, voiceOf, type Line } from './lines.ts'

/** Small talks between two people on the street: which lines, and whether each speaker is a woman. */
const TALKS: [string, boolean, string, boolean][] = [
  ['talk-1a', true, 'talk-1b', false], ['talk-2a', false, 'talk-2b', true], ['talk-3a', false, 'talk-3b', true],
  ['talk-4a', false, 'talk-4b', false], ['talk-5a', true, 'talk-5b', false], ['talk-6a', false, 'talk-6b', true],
]
/** What sellers call out. */
const CALLS: Partial<Record<NonNullable<Member['trade']>, [string, boolean]>> = { fruit: ['call-fruit', false], flowers: ['call-flowers', true], tea: ['event-tea', false] }
const TALK_REACH = 13
const CALL_REACH = 20

type Turn = { who: Member; id: string }
export type Spoken = { who: Member; line: Line }

/** People of the city talk to each other, and sellers call out. You hear it when you are close, with the words above their heads. */
export class StreetVoices {
  /** Who is speaking now, for the bubble. */
  now: Spoken | null = null
  /** What was said last, so the player can still look it up. */
  last: Line | null = null
  /** A street scene is close, and its people do the talking. */
  hush = false
  private lines: Record<string, Line> | null = null
  private turns: Turn[] = []
  private crew: Member[] = []
  private until = 0
  private wait = 3
  private round = Math.floor(Math.random() * 6)
  private readonly rested = new Map<string, number>()
  private clock = 0
  private readonly crowd: Crowd
  private readonly sound: Sound

  constructor(crowd: Crowd, sound: Sound) {
    this.crowd = crowd
    this.sound = sound
    void loadLines().then((book) => (this.lines = book?.lines ?? null))
  }

  update(dt: number, player: { x: number; z: number; heading: number }, quiet: boolean) {
    this.clock += dt
    if (quiet || isSpeaking()) return this.stop()
    if (this.now) {
      const { who } = this.now
      if (who.hidden || far(who, player) > CALL_REACH + 6) return this.stop()
      this.sound.moveVoice(...this.placeOf(who, player))
    }
    if (this.clock < this.until) return
    if (this.turns.length) return this.speak(this.turns.shift()!, player)
    if (this.now) this.stop()
    this.wait -= dt
    if (this.wait > 0 || !this.lines || this.hush) return
    this.wait = 1
    this.choose(player)
  }

  stop() {
    if (!this.now && !this.turns.length) return
    for (const me of this.crew) if (!me.hidden && me.job === 'group') me.person.pose = 'listen'
    this.now = null
    this.turns = []
    this.crew = []
    this.until = 0
    this.wait = 2.5 + Math.random() * 3
    this.sound.stopVoice()
  }

  /** Someone has something to say right now. */
  say(who: Member, id: string, player: { x: number; z: number; heading: number }) {
    if (!this.lines?.[id]) return
    this.stop()
    this.crew = [who]
    this.speak({ who, id }, player)
  }

  private choose(player: { x: number; z: number }) {
    const ready = (me: Member) => (this.rested.get(me.id) ?? 0) < this.clock
    const seller = this.crowd.members
      .filter((me) => !me.hidden && me.trade && CALLS[me.trade]?.[1] === isWoman(me) && far(me, player) < CALL_REACH && ready(me))
      .sort((a, b) => far(a, player) - far(b, player))[0]
    const crew = this.crowd.standing()
      .filter((group) => group.every((me) => !me.hidden) && far(group[0], player) < TALK_REACH && ready(group[0]))
      .sort((a, b) => far(a[0], player) - far(b[0], player))[0]
    if (seller && (!crew || Math.random() < 0.4)) {
      this.rested.set(seller.id, this.clock + 22)
      this.crew = [seller]
      this.turns = [{ who: seller, id: CALLS[seller.trade!]![0] }]
      return
    }
    if (!crew) return
    this.rested.set(crew[0].id, this.clock + 16)
    for (let i = 0; i < TALKS.length; i++) {
      const [first, firstWoman, second, secondWoman] = TALKS[this.round++ % TALKS.length]
      const a = crew.find((me) => isWoman(me) === firstWoman)
      const b = crew.find((me) => me !== a && isWoman(me) === secondWoman)
      if (!a || !b) continue
      this.crew = crew
      this.turns = [{ who: a, id: first }, { who: b, id: second }]
      return
    }
  }

  private speak({ who, id }: Turn, player: { x: number; z: number; heading: number }) {
    const line = this.lines![id]
    if (!line) return
    this.now = { who, line }
    this.last = line
    if (who.job === 'group') for (const me of this.crew) me.person.pose = me === who ? 'talk' : 'listen'
    // Long enough to read. If the voice is longer, the next person waits for it.
    this.until = this.clock + 3.4
    void this.sound.speak(voiceOf(id), ...this.placeOf(who, player)).then((seconds) => {
      if (this.now?.line === line) this.until = Math.max(this.until, this.clock + seconds + 0.35)
    })
  }

  /** How loud, and how far to the left (-1) or right (1). */
  private placeOf(who: Member, player: { x: number; z: number; heading: number }): [number, number] {
    const [dx, dz] = [who.x - player.x, who.z - player.z]
    const gap = Math.hypot(dx, dz)
    const right = (dx * Math.cos(player.heading) - dz * Math.sin(player.heading)) / Math.max(2, gap)
    return [Math.max(0, 1 - gap / (CALL_REACH + 4)) ** 1.5, right * 0.8]
  }
}

const isWoman = (me: Member) => me.character.look.female === true
const far = (me: Member, player: { x: number; z: number }) => Math.hypot(me.x - player.x, me.z - player.z)
