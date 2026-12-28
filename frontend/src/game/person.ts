import * as THREE from 'three'
import { loadModel, loadMotions } from './people/models.ts'
import { restWhileHidden } from './still.ts'
import { PLAYER_LOOKS, type Look } from './people/looks.ts'

/** What people do while standing still. */
export type Pose = 'rest' | 'talk' | 'listen' | 'drink' | 'serve' | 'phone' | 'wave'

const MOTION: Record<Pose, string[]> = {
  rest: ['idle_neutral_01', 'idle_breathe_01'],
  talk: ['gestic_talk_neutral_01', 'gestic_talk_relaxed_01'],
  listen: ['gestic_listen_accept_04'],
  drink: ['drink_idle'],
  serve: ['gestic_talk_relaxed_01', 'idle_neutral_01'],
  phone: ['cell_phone_textmessage'],
  wave: ['wave_01'],
}
const WALK = 'walk_neutral_01'
const RUN = 'run_neutral_01'
/** How fast the recorded people moved, in metres per second. Playing at the right rate stops the feet from sliding. */
const RECORDED = { m: { walk: 0.96, run: 3.3 }, f: { walk: 1.15, run: 3.1 } }

/** One person: a realistic body that walks, runs, talks and waits with recorded motions. */
export class Person {
  readonly root = new THREE.Group()
  pose: Pose = 'rest'
  private readonly look: Look
  private readonly choice = Math.floor(Math.random() * 8)
  private body: Awaited<ReturnType<typeof loadModel>> | null = null
  private mixer: THREE.AnimationMixer | null = null
  private readonly actions = new Map<string, THREE.AnimationAction>()
  private isNear = true
  private shadow = true
  private skipped = 0
  private turn = Math.floor(Math.random() * 3)

  /** A number is one of the four player looks. */
  constructor(look: number | Look = 0) {
    this.look = typeof look === 'number' ? PLAYER_LOOKS[look % PLAYER_LOOKS.length].look : look
    restWhileHidden(this.root)
    void this.load().catch((problem) => console.warn('A person could not be loaded.', problem))
  }

  private async load() {
    const [body, clips] = await Promise.all([loadModel(this.look.model), loadMotions(this.look.female === true)])
    this.mixer = new THREE.AnimationMixer(body.body)
    for (const clip of clips) this.actions.set(clip.name, this.mixer.clipAction(clip))
    this.body = body
    this.root.add(body.body)
    this.showParts()
  }

  /** Far away a simple body is enough, and it needs no shadow. */
  detail(distance: number) {
    const [near, shadow] = [distance < 16, distance < 32]
    this.skipped = distance < 26 ? 0 : this.skipped
    this.every = distance < 26 ? 1 : 3
    if (near === this.isNear && shadow === this.shadow) return
    this.isNear = near
    this.shadow = shadow
    this.showParts()
  }
  private every = 1

  private showParts() {
    if (!this.body) return
    const { near, far } = this.body
    near.visible = this.isNear
    far.visible = !this.isNear
    near.castShadow = far.castShadow = this.shadow
  }

  draw(x: number, y: number, z: number, heading: number, speed: number, dt: number) {
    this.root.position.set(x, y, z)
    this.root.rotation.y = heading
    if (!this.mixer || !this.root.visible) return
    // Far away, three pictures share one movement.
    this.skipped += dt
    if (++this.turn % this.every !== 0) return
    const passed = this.skipped
    this.skipped = 0

    const recorded = RECORDED[this.look.female ? 'f' : 'm']
    const moving = THREE.MathUtils.smoothstep(speed, 0.1, 0.5)
    const running = THREE.MathUtils.smoothstep(speed, 2, 3.4)
    const options = MOTION[this.pose]
    this.play(options[this.choice % options.length], 1 - moving, 1, passed)
    this.play(WALK, moving * (1 - running), Math.min(2, speed / recorded.walk), passed)
    this.play(RUN, moving * running, Math.min(1.7, speed / recorded.run), passed)
    for (const [name, action] of this.actions) if (!this.wanted.has(name)) this.fade(action, 0, passed)
    this.wanted.clear()
    this.mixer.update(passed)
  }
  private readonly wanted = new Set<string>()

  private play(name: string, weight: number, rate: number, dt: number) {
    const action = this.actions.get(name)
    if (!action) return
    this.wanted.add(name)
    if (weight > 0 && !action.isRunning()) {
      action.reset().play()
      action.time = Math.random() * action.getClip().duration // Nobody moves in step with someone else.
      action.setEffectiveWeight(this.actionsRunning() ? 0.001 : weight)
    }
    if (weight > 0) action.timeScale = rate
    this.fade(action, weight, dt)
  }

  private actionsRunning() {
    for (const action of this.actions.values()) if (action.isRunning() && action.getEffectiveWeight() > 0.01) return true
    return false
  }

  /** Slides from one motion into the next in about a fifth of a second. */
  private fade(action: THREE.AnimationAction, weight: number, dt: number) {
    if (!action.isRunning()) return
    const now = action.getEffectiveWeight()
    const next = now + (weight - now) * Math.min(1, 9 * dt)
    if (weight === 0 && next < 0.01) action.stop()
    else action.setEffectiveWeight(next)
  }
}
