import * as THREE from 'three'
import type { Crowd } from '../people/crowd.ts'
import type { Sound } from '../sound.ts'
import { Rain } from './rain.ts'

export type EventKind = 'rain'
const SECONDS = 45
const PAUSE = 200

/** A short shower from time to time. The street scenes are in the folder scenes. */
export class StreetEvents {
  readonly group = new THREE.Group()
  readonly rain: Rain
  current: EventKind | null = null
  private readonly crowd: Crowd
  private readonly sound: Sound
  private left = 0
  private wait = 120
  /** Off while a film is recorded. */
  automatic = true

  constructor(crowd: Crowd, sound: Sound, high: boolean) {
    this.crowd = crowd
    this.sound = sound
    this.rain = new Rain(high ? 1100 : 450, high ? 24 : 9)
    this.group.add(this.rain.group)
  }

  /** quiet means the player is talking to someone, so nothing new starts. */
  update(dt: number, quiet: boolean) {
    this.rain.update(dt, this.crowd.members)
    this.sound.rain(this.rain.share)
    if (this.current) {
      this.left -= dt
      if (this.left <= 0) this.stop()
      return
    }
    this.wait -= dt
    if (this.wait <= 0 && !quiet && this.automatic) this.start()
  }

  start() {
    this.rain.on = true
    this.current = 'rain'
    this.left = SECONDS
  }

  stop() {
    this.rain.on = false
    this.current = null
    this.wait = PAUSE
  }
}
