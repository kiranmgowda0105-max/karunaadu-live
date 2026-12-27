import { toWav } from './wav.ts'

/**
 * Plays voices one after another. It uses one audio element for everything, because iPhones
 * only allow sound from an element that was first played during a tap.
 */
export class Speaker {
  private readonly audio = new Audio()
  private queue: string[] = []
  private playing = false
  private readonly onProblem: (message: string) => void

  constructor(onProblem: (message: string) => void) {
    this.onProblem = onProblem
    this.audio.onended = () => this.next()
    this.audio.onerror = () => {
      if (this.playing) this.next()
    }
  }

  /** Must be called during a tap. Plays a moment of silence. */
  unlock() {
    if (this.playing) return
    this.audio.src = URL.createObjectURL(new Blob([toWav(new Float32Array(1600))], { type: 'audio/wav' }))
    this.audio.play().catch(() => {})
  }

  play(source: string) {
    this.queue.push(source)
    if (!this.playing) this.next()
  }

  stop() {
    this.queue = []
    this.playing = false
    this.audio.pause()
  }

  private next() {
    const source = this.queue.shift()
    this.playing = source !== undefined
    if (!source) return
    this.audio.src = source
    this.audio.play().catch((problem: Error) => {
      if (problem.name === 'AbortError') return // Stopped on purpose.
      this.onProblem('Your phone blocked the sound. Tap a play button in the talk.')
      this.next()
    })
  }
}
