import * as THREE from 'three'
import { loadModel, loadMotions } from './people/models.ts'
import { restWhileHidden } from './still.ts'
import { PLAYER_LOOKS, type Look } from './people/looks.ts'
import { isMade, MOVES, type Direction, type MadePose } from './people/moves.ts'

/** What people do while standing still. */
export type Pose = RecordedPose | MadePose
type RecordedPose = 'rest' | 'talk' | 'listen' | 'drink' | 'serve' | 'phone' | 'wave'

const MOTION: Record<RecordedPose, string[]> = {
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

const UP = new THREE.Vector3(0, 1, 0)

/** One person: a realistic body that walks, runs, talks and waits with recorded motions. */
export class Person {
  readonly root = new THREE.Group()
  /** The bat in the hands: where the right hand is, and where the bat points. Null when there is none. */
  tool: { at: THREE.Vector3; to: THREE.Vector3 } | null = null
  private doing: Pose = 'rest'
  /** Seconds since the pose changed. */
  private clock = 0
  /** Our own movements fade in and out, from 0 to 1. */
  private made = 0
  private lastMade: MadePose | null = null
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

  get pose() {
    return this.doing
  }

  set pose(next: Pose) {
    if (next === this.doing) return
    this.doing = next
    this.clock = 0
  }

  /** Starts the same movement again from its first moment. */
  again(pose: Pose) {
    this.doing = pose
    this.clock = 0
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
    this.clock += dt
    if (!this.mixer || !this.root.visible) return
    // Far away, three pictures share one movement.
    this.skipped += dt
    if (++this.turn % this.every !== 0) return
    const passed = this.skipped
    this.skipped = 0

    const recorded = RECORDED[this.look.female ? 'f' : 'm']
    const moving = THREE.MathUtils.smoothstep(speed, 0.1, 0.5)
    const running = THREE.MathUtils.smoothstep(speed, 2, 3.4)
    const { doing } = this
    const options = MOTION[isMade(doing) ? 'rest' : doing]
    this.play(options[this.choice % options.length], 1 - moving, 1, passed)
    this.play(WALK, moving * (1 - running), Math.min(2, speed / recorded.walk), passed)
    this.play(RUN, moving * running, Math.min(1.7, speed / recorded.run), passed)
    for (const [name, action] of this.actions) if (!this.wanted.has(name)) this.fade(action, 0, passed)
    this.wanted.clear()
    this.mixer.update(passed)
    this.addMove(passed)
  }

  /** Bends the arms and the neck after the recorded motion has set every bone. */
  private addMove(dt: number) {
    const { doing, root, body } = this
    if (isMade(doing)) this.lastMade = doing
    this.made = isMade(doing) ? Math.min(1, this.made + dt * 7) : Math.max(0, this.made - dt * 5)
    this.tool = null
    if (!this.made || !this.lastMade || !body) return
    const move = MOVES[this.lastMade](this.clock)
    root.position.y += (move.lift ?? 0) * this.made
    root.rotation.y += (move.turn ?? 0) * this.made
    root.updateMatrixWorld(true)
    // The head and not the neck, because the shoulders of this skeleton hang from the neck.
    if (move.head) this.turnBone(this.bone('Head'), new THREE.Quaternion().setFromAxisAngle(UP, move.head * this.made))
    for (const [side, arm] of [['L', move.left], ['R', move.right]] as const) {
      if (!arm) continue
      this.aim(this.bone(`${side}_UpperArm`), this.bone(`${side}_Forearm`), arm.upper)
      this.aim(this.bone(`${side}_Forearm`), this.bone(`${side}_Hand`), arm.fore)
    }
    if (move.tool) this.tool = { at: this.bone('R_Hand').getWorldPosition(new THREE.Vector3()), to: new THREE.Vector3(...move.tool).normalize().applyQuaternion(root.quaternion) }
  }

  private readonly bones = new Map<string, THREE.Object3D>()
  private bone(part: string) {
    let found = this.bones.get(part)
    if (!found) {
      const name = `Bip01_${part}`
      found = (this.body!.body.getObjectByName(name) ?? this.body!.body.getObjectByName(name.replaceAll('_', ' ')))!
      this.bones.set(part, found)
    }
    return found
  }

  /** Turns a bone so that its end points in this direction. */
  private aim(bone: THREE.Object3D, end: THREE.Object3D, direction: Direction) {
    const now = end.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).normalize()
    const goal = new THREE.Vector3(...direction).normalize().applyQuaternion(this.root.quaternion)
    const turn = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(now, goal), this.made)
    this.turnBone(bone, turn)
  }

  /** Turns a bone as seen from the world, whatever way the bones above it point. */
  private turnBone(bone: THREE.Object3D, turn: THREE.Quaternion) {
    const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion())
    bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent))
    bone.updateMatrixWorld(true)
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
