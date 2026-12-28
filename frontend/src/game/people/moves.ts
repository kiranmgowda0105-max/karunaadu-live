// Movements that we make ourselves, on top of the recorded ones: dancing, arguing, bowling and batting.
// Directions are seen from the person: x is right, y is up, and -z is forward. No graphics, so it can be tested alone.

export type Direction = [x: number, y: number, z: number]
type Arm = { upper: Direction; fore: Direction }
export type Grip = (hand: Direction) => Direction
export type Move = {
  left?: Arm
  right?: Arm
  /** Turns the head, in radians. Left is more than 0. */
  head?: number
  /** Turns the whole person. */
  turn?: number
  /** Metres above the ground, for a hop. */
  lift?: number
  /** Where the bat in the hands points. */
  tool?: Direction
  /** Closed hands. Each one gets the place of the hand, in metres from the feet, and says where the thing in it points. */
  grip?: { left?: Grip; right?: Grip }
}

/** How fast the dancers and drummers sway, in radians a second. The drums of the scenes keep the same time. */
export const DANCE_BEAT = 5.2
/** Where the drum hangs: metres in front of the body, above the feet, and from its middle to a skin. */
export const DRUM = { ahead: 0.37, high: 1, skin: 0.27 }
const BAT_TURN = -1.15
export const SWING_SECONDS = 0.36
export const BOWL_SECONDS = 0.55
/** The ball leaves the hand when the arm points up and a little forward. */
export const RELEASE = BOWL_SECONDS * 0.58

const mirror = ([x, y, z]: Direction): Direction => [-x, y, z]
/** Goes from the first direction through the second to the third. */
const through = (a: Direction, b: Direction, c: Direction, share: number): Direction => {
  const [from, to, part] = share < 0.5 ? [a, b, share * 2] : [b, c, share * 2 - 1]
  return [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * part) as Direction
}

/** t is how many seconds the person has been doing this. */
export const MOVES = {
  dance(t: number): Move {
    const beat = Math.sin(t * DANCE_BEAT)
    const arm = (up: number): Arm => ({ upper: [0.75, 0.1 + up * 0.5, -0.3], fore: [0.1 + up * 0.3, 0.9, -0.35 + up * 0.3] })
    const left = arm(-beat)
    return { right: arm(beat), left: { upper: mirror(left.upper), fore: mirror(left.fore) }, lift: Math.abs(beat) * 0.07, turn: Math.sin(t * 1.3) * 0.8, head: beat * 0.2 }
  },
  /** Dollu Kunitha: a big drum on the belly, a stick in each hand, and a hop on every beat. */
  drum(t: number): Move {
    const hit = Math.sin(t * DANCE_BEAT * 2)
    const arm = (up: number): Arm => ({ upper: [0.8, -0.55, -0.1], fore: [0.3, 0.05 + Math.max(0, up) * 0.75, -0.85] })
    // The stick touches the middle of the skin and then swings up again.
    const stick = (side: number, up: number): Grip => ([x, y, z]) => [side * DRUM.skin - x, DRUM.high - y + Math.max(0, up) * 0.3, -DRUM.ahead - z]
    const left = arm(-hit)
    return { right: arm(hit), left: { upper: mirror(left.upper), fore: mirror(left.fore) }, grip: { right: stick(1, hit), left: stick(-1, -hit) }, lift: Math.abs(Math.sin(t * DANCE_BEAT)) * 0.09, turn: Math.sin(t * 0.9) * 0.4, head: Math.sin(t * DANCE_BEAT) * 0.15 }
  },
  /** Holds a flag up high and waves it from side to side. */
  flag(t: number): Move {
    const sway = Math.sin(t * 2.4)
    return { right: { upper: [0.4 + sway * 0.1, -0.1, -0.85], fore: [0.02 + sway * 0.25, 0.75, -0.6] }, grip: { right: () => [sway * 0.3, 1, -0.2] } }
  },
  /** Carries one end of a cloth with words on it, on a pole. */
  banner(): Move {
    return { right: { upper: [0.14, -0.88, -0.36], fore: [-0.08, 0.3, -0.9] }, grip: { right: () => [0, 1, 0] } }
  },
  cheer(t: number): Move {
    const shake = Math.sin(t * 11) * 0.18
    return { right: { upper: [0.35, 0.9, -0.15], fore: [0.12 + shake, 1, -0.1] }, left: { upper: [-0.35, 0.9, -0.15], fore: [-0.12 + shake, 1, -0.1] }, lift: Math.abs(Math.sin(t * 6)) * 0.13 }
  },
  argue(t: number): Move {
    const chop = Math.sin(t * 8.5)
    return { right: { upper: [0.35, -0.45, -0.75], fore: [0.1, 0.45 + chop * 0.55, -0.8] }, left: { upper: [-0.55, -0.65, -0.3], fore: [-0.55, 0.15 + Math.sin(t * 5) * 0.4, -0.6] }, turn: Math.sin(t * 2.3) * 0.12 }
  },
  /** Both palms down: "slowly, slowly". */
  calm(t: number): Move {
    const pat = Math.sin(t * 4.5) * 0.18
    return { right: { upper: [0.35, -0.45, -0.8], fore: [0.2, 0.05 + pat, -1] }, left: { upper: [-0.35, -0.45, -0.8], fore: [-0.2, 0.05 + pat, -1] } }
  },
  /** One finger up, like an umpire who says "out". */
  finger(): Move {
    return { right: { upper: [0.2, 0.45, -0.85], fore: [0.02, 1, -0.12] } }
  },
  /** Looks left and right, turns around and scratches the head. */
  confused(t: number): Move {
    const scratch = Math.sin(t * 0.8) > 0.1
    const move: Move = { head: Math.sin(t * 1.05) * 0.85, turn: Math.sin(t * 0.42) * 0.7 }
    if (scratch) move.right = { upper: [0.6, 0.2, -0.7], fore: [-0.62, 0.72 + Math.sin(t * 9) * 0.06, 0.3] }
    return move
  },
  /** Waiting for the ball, side on. */
  bat(t: number): Move {
    return {
      turn: BAT_TURN, head: -BAT_TURN * 0.8, tool: [0.55, -0.8 + Math.max(0, Math.sin(t * 4)) * 0.12, -0.2],
      right: { upper: [-0.05, -0.9, -0.4], fore: [-0.2, -0.65, -0.7] }, left: { upper: [0.1, -0.85, -0.5], fore: [0.45, -0.55, -0.7] },
    }
  },
  hit(t: number): Move {
    const share = Math.min(1, t / SWING_SECONDS)
    return {
      turn: BAT_TURN + share * 0.7, head: 0.6, tool: through([0.75, 0.6, 0.1], [-0.05, -0.75, -0.65], [-0.85, 0.5, 0.15], share),
      right: { upper: through([0.6, -0.4, -0.5], [0, -0.7, -0.7], [-0.6, 0.1, -0.75], share), fore: through([0.6, 0.2, -0.6], [-0.1, -0.7, -0.7], [-0.75, 0.6, -0.4], share) },
      left: { upper: through([0.35, -0.6, -0.7], [0, -0.7, -0.7], [-0.7, 0, -0.6], share), fore: through([0.8, 0.1, -0.5], [0.15, -0.7, -0.7], [-0.6, 0.7, -0.3], share) },
    }
  },
  bowl(t: number): Move {
    const angle = Math.min(1, t / BOWL_SECONDS) * Math.PI * 1.9
    const arm: Direction = [0.12, -Math.cos(angle), Math.sin(angle)]
    return { right: { upper: arm, fore: arm }, left: { upper: [-0.3, 0.5 - t, -0.7], fore: [-0.1, 0.6 - t * 2, -0.7] }, lift: Math.sin(Math.min(1, t / BOWL_SECONDS) * Math.PI) * 0.1 }
  },
}
export type MadePose = keyof typeof MOVES
export const isMade = (pose: string): pose is MadePose => pose in MOVES
