import { onServer } from '../server.ts'
import type { VehicleKind } from './driving.ts'

/** Each engine is two buzzing tones and a throb. idle and top are in hertz (buzzes per second). */
const ENGINES: Record<VehicleKind, { idle: number; top: number; throb: number; loud: number; horn: number[] }> = {
  auto: { idle: 46, top: 128, throb: 11, loud: 0.12, horn: [410, 518] },
  scooter: { idle: 62, top: 190, throb: 15, loud: 0.075, horn: [620, 740] },
  bike: { idle: 38, top: 165, throb: 9, loud: 0.11, horn: [560, 690] },
  /** No engine, and a bell for a horn. */
  cycle: { idle: 20, top: 20, throb: 1, loud: 0, horn: [2100, 2650] },
  car: { idle: 34, top: 118, throb: 18, loud: 0.07, horn: [392, 494] },
  van: { idle: 32, top: 96, throb: 10, loud: 0.13, horn: [330, 415] },
  bus: { idle: 28, top: 74, throb: 7, loud: 0.17, horn: [236, 298] },
}

/** Engines, horns, rain, birds and the murmur of the street are made here from simple waves. Only the voices are recordings. */
export class Sound {
  muted = false
  private quiet = false
  private audio: AudioContext | null = null
  private master!: GainNode
  private low!: OscillatorNode
  private high!: OscillatorNode
  private throb!: OscillatorNode
  private filter!: BiquadFilterNode
  private engine!: GainNode
  private steps = 0
  private drops: GainNode | null = null

  /** Browsers allow sound only after the player presses something, so this runs on the first press. */
  wake() {
    if (this.audio) {
      // iPhones call it "interrupted" after a phone call.
      if (this.audio.state !== 'running') void this.audio.resume().catch(() => {})
      return
    }
    const audio = new AudioContext()
    this.audio = audio
    this.master = audio.createGain()
    this.master.gain.value = this.volume
    this.master.connect(audio.destination)

    this.filter = audio.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.engine = audio.createGain()
    this.engine.gain.value = 0
    const shaken = audio.createGain()
    shaken.gain.value = 0.7
    this.low = tone(audio, 'sawtooth', this.filter)
    this.high = tone(audio, 'square', this.filter)
    // The throb turns the volume up and down quickly: the "put-put" of a small engine.
    this.throb = audio.createOscillator()
    const depth = audio.createGain()
    depth.gain.value = 0.3
    this.throb.connect(depth).connect(shaken.gain)
    this.throb.start()
    this.filter.connect(shaken).connect(this.engine).connect(this.master)
  }

  setMuted(muted: boolean) {
    this.muted = muted
    this.setVolume()
  }

  /** The game goes quiet during a talk, so voices are easy to hear. */
  setQuiet(quiet: boolean) {
    this.quiet = quiet
    this.setVolume()
  }

  private get volume() {
    return this.muted ? 0 : this.quiet ? 0.2 : 1
  }

  private setVolume() {
    if (this.audio) this.master.gain.setTargetAtTime(this.volume, this.audio.currentTime, 0.03)
  }

  /** speedShare is 0 when still and 1 at top speed. */
  drive(kind: VehicleKind, speedShare: number, pedal: number, driving: boolean) {
    if (!this.audio) return
    const now = this.audio.currentTime
    const { idle, top, throb, loud } = ENGINES[kind]
    // The pitch climbs, drops back at each gear change, then climbs again. A scooter has no gears.
    const gear = kind === 'scooter' ? speedShare : (speedShare * 3) % 1
    const share = kind === 'scooter' ? speedShare : speedShare * 0.55 + gear * 0.35
    const pitch = idle + (top - idle) * Math.min(1, share + pedal * 0.08)
    this.low.frequency.setTargetAtTime(pitch, now, 0.06)
    this.high.frequency.setTargetAtTime(pitch * 0.5, now, 0.06)
    this.throb.frequency.setTargetAtTime(throb * (1 + speedShare * 2), now, 0.08)
    this.filter.frequency.setTargetAtTime(260 + pedal * 420 + speedShare * 700, now, 0.08)
    this.engine.gain.setTargetAtTime(driving ? loud * (0.45 + pedal * 0.35 + speedShare * 0.2) : 0, now, driving ? 0.08 : 0.15)
  }

  horn(kind: VehicleKind) {
    if (!this.audio) return
    if (kind === 'cycle') return [0, 0.16].forEach((later) => ENGINES.cycle.horn.forEach((pitch) => this.note('sine', pitch, pitch, 0.05, 0.35, later)))
    const now = this.audio.currentTime
    const volume = this.audio.createGain()
    volume.gain.setValueAtTime(0, now)
    volume.gain.linearRampToValueAtTime(0.09, now + 0.015)
    volume.gain.setValueAtTime(0.09, now + 0.3)
    volume.gain.linearRampToValueAtTime(0, now + 0.38)
    volume.connect(this.master)
    for (const pitch of ENGINES[kind].horn) {
      const horn = tone(this.audio, 'square', volume)
      horn.frequency.value = pitch
      horn.stop(now + 0.4)
    }
  }

  /** A soft tap for each step. stride comes from the distance walked. */
  footsteps(distance: number) {
    this.steps += distance
    if (!this.audio || this.steps < 0.95) return
    this.steps = 0
    const now = this.audio.currentTime
    const volume = this.audio.createGain()
    volume.gain.setValueAtTime(0.05, now)
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.09)
    volume.connect(this.master)
    const tap = tone(this.audio, 'triangle', volume)
    tap.frequency.setValueAtTime(150, now)
    tap.frequency.exponentialRampToValueAtTime(55, now + 0.08)
    tap.stop(now + 0.1)
  }

  /** Falling rain is noise with its sharp part removed. level is from 0 to 1. */
  rain(level: number) {
    if (!this.audio || (!this.drops && level === 0)) return
    this.drops ??= this.noise(1500, 0.4)
    this.drops.gain.setTargetAtTime(level * 0.09, this.audio.currentTime, 0.4)
  }

  /** An endless rushing sound around one pitch. It starts silent. */
  private noise(pitch: number, narrow: number) {
    const audio = this.audio!
    const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
    const wave = noise.getChannelData(0)
    for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1
    const player = audio.createBufferSource()
    player.buffer = noise
    player.loop = true
    const soft = audio.createBiquadFilter()
    soft.type = 'bandpass'
    soft.frequency.value = pitch
    soft.Q.value = narrow
    const level = audio.createGain()
    level.gain.value = 0
    player.connect(soft).connect(level).connect(this.master)
    player.start()
    return level
  }

  // --- The city around you

  private hum: GainNode | null = null
  private murmur: GainNode[] = []
  private babble = 0
  private surprise = 4

  /** Distant traffic, the murmur of many people, birds and far horns. people and vehicles go from 0 to 1. */
  street(dt: number, people: number, vehicles: number) {
    if (!this.audio) return
    const now = this.audio.currentTime
    this.hum ??= this.noise(130, 0.5)
    this.hum.gain.setTargetAtTime(0.07 + 0.13 * Math.min(1, vehicles), now, 0.8)
    // Three voices-like bands that rise and fall like syllables. Together they sound like far away talking.
    if (!this.murmur.length) this.murmur = [420, 760, 1250].map((pitch) => this.noise(pitch, 7))
    if ((this.babble -= dt) <= 0) {
      this.babble = 0.09 + Math.random() * 0.14
      const level = 0.05 * Math.min(1, people)
      this.murmur.forEach((band, i) => band.gain.setTargetAtTime((level * Math.random()) / (1 + i * 0.5), now, 0.05))
    }
    if ((this.surprise -= dt) > 0) return
    this.surprise = 5 + Math.random() * 9
    const dice = Math.random()
    if (dice < 0.4 * Math.min(1, vehicles * 2)) for (const pitch of [402, 506]) this.note('triangle', pitch, pitch, 0.012, 0.35)
    else if (dice < 0.72) this.koel()
    else for (let i = 0; i < 4; i++) this.note('sine', 3300 + Math.random() * 700, 2700, 0.008, 0.09, i * 0.14)
  }

  /** The koel, heard all over Bengaluru: "ku-ooo", a little higher each time. */
  private koel() {
    for (let i = 0; i < 4; i++) {
      const pitch = 780 + i * 45
      this.note('sine', pitch, pitch * 1.06, 0.01, 0.14, i * 0.95)
      this.note('sine', pitch * 1.12, pitch * 1.5, 0.016, 0.5, i * 0.95 + 0.17)
    }
  }

  // --- Voices of people on the street

  private readonly clips = new Map<string, Promise<AudioBuffer | null>>()
  private voice: { player: AudioBufferSourceNode; level: GainNode; side: StereoPannerNode } | null = null
  private asked = 0

  /** Plays a recorded voice from a place on the street. Tells how many seconds it takes, or 0 if there is none. */
  async speak(address: string, loud: number, side: number) {
    const { audio } = this
    if (!audio || this.muted) return 0
    const mine = ++this.asked
    if (!this.clips.has(address)) {
      const clip = fetch(onServer(address)).then(async (reply) => (reply.ok ? await audio.decodeAudioData(await reply.arrayBuffer()) : null)).catch(() => null)
      this.clips.set(address, clip)
      void clip.then((found) => found || setTimeout(() => this.clips.delete(address), 60_000)) // Ask again after a minute.
    }
    const clip = await this.clips.get(address)!
    if (!clip || mine !== this.asked || !this.audio) return 0
    this.voice?.player.stop()
    const [player, level, pan] = [audio.createBufferSource(), audio.createGain(), audio.createStereoPanner()]
    player.buffer = clip
    player.connect(level).connect(pan).connect(this.master)
    this.voice = { player, level, side: pan }
    level.gain.value = loud
    pan.pan.value = side
    player.start()
    return clip.duration
  }

  /** Plays a recorded voice on top of the others. Used for a crowd that talks all at once. */
  async speakOver(address: string, loud: number, side: number) {
    const { audio } = this
    if (!audio || this.muted) return
    const clip = await fetch(onServer(address)).then(async (reply) => (reply.ok ? await audio.decodeAudioData(await reply.arrayBuffer()) : null)).catch(() => null)
    if (!clip || !this.audio) return
    const [player, level, pan] = [audio.createBufferSource(), audio.createGain(), audio.createStereoPanner()]
    player.buffer = clip
    level.gain.value = loud
    pan.pan.value = side
    player.connect(level).connect(pan).connect(this.master)
    player.start()
  }

  moveVoice(loud: number, side: number) {
    if (!this.voice || !this.audio) return
    this.voice.level.gain.setTargetAtTime(loud, this.audio.currentTime, 0.1)
    this.voice.side.pan.setTargetAtTime(side, this.audio.currentTime, 0.1)
  }

  stopVoice() {
    this.asked++
    if (!this.voice || !this.audio) return
    this.voice.level.gain.setTargetAtTime(0, this.audio.currentTime, 0.06)
    this.voice.player.stop(this.audio.currentTime + 0.3)
    this.voice = null
  }

  /** One beat of a wedding drum. */
  drum(deep: boolean, loud: number) {
    this.note('sine', deep ? 120 : 240, deep ? 58 : 170, 0.22 * loud, deep ? 0.26 : 0.12)
  }

  // --- Street scenes. loud goes from 0 to 1 and falls with the distance.

  /** One note of the wedding pipe: two reeds that are a little out of tune with each other. */
  pipe(pitch: number, seconds: number, loud: number) {
    for (const each of [pitch, pitch * 1.006]) this.note('sawtooth', each * 0.985, each, 0.022 * loud, seconds)
  }

  /** A wooden bat on a ball, or a ball on the wickets. */
  knock(loud: number, deep = false) {
    this.note('triangle', deep ? 320 : 760, deep ? 150 : 260, 0.3 * loud, 0.11)
    this.note('square', deep ? 210 : 1500, 300, 0.05 * loud, 0.04)
  }

  /** Glasses at the tea stall. */
  clink(loud: number) {
    for (const pitch of [2300, 3150]) this.note('sine', pitch, pitch, 0.025 * loud, 0.22, Math.random() * 0.04)
  }

  private cheering: GainNode | null = null
  /** Many people shout together for a moment. */
  cheer(loud: number, seconds = 1.6) {
    if (!this.audio) return
    this.cheering ??= this.noise(1050, 1.1)
    const { gain } = this.cheering
    const now = this.audio.currentTime
    gain.cancelScheduledValues(now)
    gain.setTargetAtTime(0.32 * loud, now, 0.09)
    gain.setTargetAtTime(0, now + seconds, 0.35)
    for (let i = 0; i < 3; i++) this.note('sine', 900 + i * 260, 1500 + i * 300, 0.02 * loud, 0.45, 0.1 + i * 0.22)
  }

  bell() {
    for (const pitch of [660, 990]) this.note('sine', pitch, pitch, 0.07, 0.5)
  }

  moo() {
    this.note('sawtooth', 150, 105, 0.05, 1.1)
  }

  private note(type: OscillatorType, from: number, to: number, loud: number, seconds: number, later = 0) {
    // Browsers refuse a ramp to volume 0, for example of a street scene that is too far away to hear.
    if (!this.audio || loud < 0.0002) return
    const now = this.audio.currentTime + later
    const volume = this.audio.createGain()
    volume.gain.value = 0 // Silent until its moment comes.
    volume.gain.setValueAtTime(0.0001, now)
    volume.gain.exponentialRampToValueAtTime(loud, now + Math.min(0.08, seconds * 0.1))
    volume.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
    volume.connect(this.master)
    const wave = tone(this.audio, type, volume)
    wave.frequency.setValueAtTime(from, now)
    wave.frequency.exponentialRampToValueAtTime(to, now + seconds)
    wave.stop(now + seconds + 0.02)
  }

  close() {
    void this.audio?.close()
    this.audio = null
  }
}

function tone(audio: AudioContext, type: OscillatorType, to: AudioNode) {
  const wave = audio.createOscillator()
  wave.type = type
  wave.connect(to)
  wave.start()
  return wave
}
