import * as THREE from 'three'
import { HANDLE, loadModel, loadMotions, withClosedHand } from './people/models.ts'
import { restWhileHidden } from './still.ts'
import { PLAYER_LOOKS, type Look } from './people/looks.ts'
import { isMade, MOVES, type Direction, type Grip, type MadePose } from './people/moves.ts'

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
/** The steps set their own time, so these motions almost stand still. Not exactly 0: three.js would count that as stopped, and never mix them in. */
const BY_HAND = 1e-6
/** How fast the recorded people moved, in metres per second. Playing at the right rate stops the feet from sliding. */
const RECORDED = { m: { walk: 0.96, run: 3.3 }, f: { walk: 1.15, run: 3.1 } }

/** Faster people take longer steps, not only quicker ones. The recorded people walked slowly. */
const LONGEST_STEP = 1.25
const LONGEST_RUN = 1.45
/** How high the ankle is while the foot stands on the ground. */
const ANKLE = 0.1
/** The right arm that holds an umbrella: elbow down and close to the body, hand in front of the shoulder. */
const HOLDING = { upper: [0.36, -0.86, -0.28], fore: [0.02, 0.58, -0.8] } satisfies Record<string, Direction>

const UP = new THREE.Vector3(0, 1, 0)

type Held = { at: THREE.Vector3; to: THREE.Vector3 }

/** One person: a realistic body that walks, runs, talks and waits with recorded motions. */
export class Person {
  readonly root = new THREE.Group()
  /** The bat in the hands: where the right hand is, and where the bat points. Null when there is none. */
  tool: { at: THREE.Vector3; to: THREE.Vector3 } | null = null
  /** Things in closed hands: where the hand is, and where the thing points, in the world. */
  readonly held: { left: Held | null; right: Held | null } = { left: null, right: null }
  private doing: Pose = 'rest'
  /** Seconds since the pose changed. */
  private clock = 0
  /** Our own movements fade in and out, from 0 to 1. */
  private made = 0
  private lastMade: MadePose | null = null
  private readonly look: Look
  readonly choice = Math.floor(Math.random() * 8)
  private body: Awaited<ReturnType<typeof loadModel>> | null = null
  private mixer: THREE.AnimationMixer | null = null
  private readonly actions = new Map<string, THREE.AnimationAction>()
  private isNear = true
  private shadow = true
  private skipped = 0
  private turn = Math.floor(Math.random() * 3)
  /** Where they are in one pair of steps, from 0 to 1. Walking and running share it, so the legs never disagree. */
  private phase = Math.random()
  /** Holds an umbrella in the right hand. The left arm goes on swinging. */
  umbrella = false
  private holding = 0
  private open: [THREE.BufferGeometry, THREE.BufferGeometry] | null = null
  /** Where the umbrella is, seen from the person. */
  private readonly grip = new THREE.Matrix4()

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
    const running = THREE.MathUtils.smoothstep(speed, 2.3, 3)
    const longer = THREE.MathUtils.clamp(1 + (speed - 1.2) * 0.28, 1, LONGEST_STEP)
    const leap = THREE.MathUtils.clamp(speed / recorded.run, 1, LONGEST_RUN)
    const { doing } = this
    const options = MOTION[isMade(doing) ? 'rest' : doing]
    this.play(options[this.choice % options.length], 1 - moving, 1, passed)
    this.play(WALK, moving * (1 - running), BY_HAND, passed)
    this.play(RUN, moving * running, BY_HAND, passed)
    const [walk, run] = [this.actions.get(WALK), this.actions.get(RUN)]
    if (walk && run) {
      // How far one pair of steps goes decides how quickly the legs move, so the feet do not slide.
      const [slow, quick] = [walk.getClip().duration, run.getClip().duration]
      const far = THREE.MathUtils.lerp(recorded.walk * slow * longer, recorded.run * quick * leap, running)
      // The first step starts with the feet together, like someone who was standing.
      if (moving === 0) this.phase = 0
      this.phase = (this.phase + (speed * passed) / far) % 1
      walk.time = this.phase * slow
      run.time = this.phase * quick
    }
    for (const [name, action] of this.actions) if (!this.wanted.has(name)) this.fade(action, 0, passed)
    this.wanted.clear()
    this.mixer.update(passed)
    if (this.every === 1 && moving > 0) this.lengthen((longer - 1) * (1 - running) * moving, moving * (1 - running))
    this.addMove(passed)
    this.holdUmbrella(passed)
  }

  /** Swings the legs and arms further than recorded, then lowers the body until the standing foot is on the ground. */
  private lengthen(more: number, walking: number) {
    const { root } = this
    root.updateMatrixWorld(true)
    const spot = (part: string) => this.bone(part).getWorldPosition(new THREE.Vector3())
    const [side, ahead] = [new THREE.Vector3(1, 0, 0).applyQuaternion(root.quaternion), new THREE.Vector3(0, 0, -1).applyQuaternion(root.quaternion)]
    for (const [from, to, share] of [['L_Thigh', 'L_Calf', 1], ['R_Thigh', 'R_Calf', 1], ['L_UpperArm', 'L_Forearm', 0.3], ['R_UpperArm', 'R_Forearm', 0.3]] as const) {
      const limb = spot(to).sub(spot(from))
      const angle = Math.atan2(limb.dot(ahead), -limb.y)
      this.turnBone(this.bone(from), new THREE.Quaternion().setFromAxisAngle(side, angle * more * share))
      // The knee of the front leg stays loose. Without this the whole leg kicks out straight, like in a parade.
      if (to.endsWith('Calf') && angle > 0) this.turnBone(this.bone(to), new THREE.Quaternion().setFromAxisAngle(side, -angle * more * 0.9))
    }
    const lowest = Math.min(spot('L_Foot').y, spot('R_Foot').y) - root.position.y
    root.position.y -= THREE.MathUtils.clamp(lowest - ANKLE, 0, 0.14) * walking
  }

  /** One hand lifts the umbrella, whatever the rest of the body does. */
  private holdUmbrella(dt: number) {
    const { root, body } = this
    this.holding = THREE.MathUtils.clamp(this.holding + (this.umbrella ? dt * 5 : -dt * 4), 0, 1)
    if (!body) return
    this.closeHands(this.holding > 0.5 ? 'right' : this.held.left ? 'both' : this.held.right ? 'right' : null)
    if (!this.holding) return
    root.updateMatrixWorld(true)
    const [upper, fore, hand] = ['R_UpperArm', 'R_Forearm', 'R_Hand'].map((part) => this.bone(part))
    this.aim(upper, fore, HOLDING.upper, this.holding)
    this.aim(fore, hand, HOLDING.fore, this.holding)
    // The stick leans back and a little to the side, so the cloth is above the head. The fingers go around it.
    const wrist = root.worldToLocal(hand.getWorldPosition(new THREE.Vector3()))
    const stick = new THREE.Vector3(-wrist.x * 0.7, 0.86, 0.2).normalize()
    this.turnHand('right', stick, this.holding)
    this.grip.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, stick)).setPosition(root.worldToLocal(hand.localToWorld(HANDLE.clone())))
  }

  /** Turns a hand so that the thing in it points along the stick. The fingers go around it, and look forward as well as they can. */
  private turnHand(side: 'left' | 'right', stick: THREE.Vector3, share: number) {
    const hand = this.bone(side === 'left' ? 'L_Hand' : 'R_Hand')
    const fingers = new THREE.Vector3(0, 0, -1).addScaledVector(stick, stick.z).normalize()
    const along = stick.clone().multiplyScalar(side === 'left' ? -1 : 1)
    const goal = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fingers, along.clone().cross(fingers), along))
    const above = hand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert()
    hand.quaternion.slerp(above.multiply(this.root.quaternion).multiply(goal), share)
    hand.updateMatrixWorld(true)
    return hand
  }

  private hold(side: 'left' | 'right', grip: Grip): Held {
    const { root } = this
    const at = () => this.bone(side === 'left' ? 'L_Hand' : 'R_Hand').localToWorld(HANDLE.clone())
    const point = () => {
      const { x, y, z } = root.worldToLocal(at())
      const tall = this.look.height ?? 1
      return new THREE.Vector3(...grip([x / tall, y / tall, z / tall])).normalize()
    }
    // Turning the hand moves the thing a little, so the second time is exact.
    this.turnHand(side, point(), this.made)
    const stick = point()
    this.turnHand(side, stick, this.made)
    return { at: at(), to: stick.applyQuaternion(root.quaternion) }
  }

  /** Opens and closes the fingers. */
  private closed: 'right' | 'both' | null = null
  private closeHands(which: 'right' | 'both' | null) {
    const { body } = this
    if (which === this.closed || !body) return
    this.open ??= [body.near.geometry, body.far.geometry]
    const [near, far] = this.open
    body.near.geometry = which ? withClosedHand(body.near, near, which) : near
    body.far.geometry = which ? withClosedHand(body.far, far, which) : far
    this.closed = which
  }

  /** Where the umbrella is in the world, or null until the arm is up. */
  umbrellaPlace() {
    if (!this.body || this.holding < 0.6) return null
    this.root.updateMatrixWorld(true)
    return new THREE.Matrix4().multiplyMatrices(this.root.matrixWorld, this.grip)
  }

  /** Bends the arms and the neck after the recorded motion has set every bone. */
  private addMove(dt: number) {
    const { doing, root, body } = this
    if (isMade(doing)) this.lastMade = doing
    this.made = isMade(doing) ? Math.min(1, this.made + dt * 7) : Math.max(0, this.made - dt * 5)
    this.tool = this.held.left = this.held.right = null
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
    for (const side of ['left', 'right'] as const) {
      const grip = move.grip?.[side]
      if (grip && this.made > 0.5) this.held[side] = this.hold(side, grip)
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
  private aim(bone: THREE.Object3D, end: THREE.Object3D, direction: Direction, share = this.made) {
    const now = end.getWorldPosition(new THREE.Vector3()).sub(bone.getWorldPosition(new THREE.Vector3())).normalize()
    const goal = new THREE.Vector3(...direction).normalize().applyQuaternion(this.root.quaternion)
    const turn = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(now, goal), share)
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
    const next = now + (weight - now) * Math.min(1, 12 * dt)
    if (weight === 0 && next < 0.01) action.stop()
    else action.setEffectiveWeight(next)
  }
}
