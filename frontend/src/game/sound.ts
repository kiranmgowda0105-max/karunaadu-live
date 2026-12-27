import type { VehicleKind } from './driving.ts'

/** Each engine is two buzzing tones and a throb. idle and top are in hertz (buzzes per second). */
const ENGINES: Record<VehicleKind, { idle: number; top: number; throb: number; loud: number; horn: number[] }> = {
  auto: { idle: 46, top: 128, throb: 11, loud: 0.12, horn: [410, 518] },
  scooter: { idle: 62, top: 190, throb: 15, loud: 0.075, horn: [620, 740] },
  bus: { idle: 28, top: 74, throb: 7, loud: 0.17, horn: [236, 298] },
}

/** All sound is made here from simple waves. There are no sound files. */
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
      if (this.audio.state === 'suspended') void this.audio.resume()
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
    // The pitch climbs, drops back at each gear change, then climbs again.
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
    if (!this.drops) {
      const { audio } = this
      const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
      const wave = noise.getChannelData(0)
      for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1
      const player = audio.createBufferSource()
      player.buffer = noise
      player.loop = true
      const soft = audio.createBiquadFilter()
      soft.type = 'bandpass'
      soft.frequency.value = 1500
      soft.Q.value = 0.4
      this.drops = audio.createGain()
      this.drops.gain.value = 0
      player.connect(soft).connect(this.drops).connect(this.master)
      player.start()
    }
    this.drops.gain.setTargetAtTime(level * 0.09, this.audio.currentTime, 0.4)
  }

  /** One beat of a wedding drum. */
  drum(deep: boolean, loud: number) {
    this.note('sine', deep ? 120 : 240, deep ? 58 : 170, 0.22 * loud, deep ? 0.26 : 0.12)
  }

  bell() {
    for (const pitch of [660, 990]) this.note('sine', pitch, pitch, 0.07, 0.5)
  }

  moo() {
    this.note('sawtooth', 150, 105, 0.05, 1.1)
  }

  private note(type: OscillatorType, from: number, to: number, loud: number, seconds: number) {
    if (!this.audio) return
    const now = this.audio.currentTime
    const volume = this.audio.createGain()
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
