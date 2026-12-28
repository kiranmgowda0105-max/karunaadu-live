// The other statues of the city: how each person stands, and what they wear. All our own designs.
// Every piece of cloth is a layer on what is under it, so it always touches the body.
// Centimetres again: +y is up, +z is the way they look, +x is their left.
import { along, ball, BASE, both, clamp, curve, ease, fold, join, makeFace, measureSkin, measureWaist, MIDDLE, mix, noise, rope, SKINS, turbanRoll } from './statue-shape.mjs'

const { abs, atan2, cos, exp, hypot, max, min, sin } = Math

/** Standing at ease: one foot a little in front, chin up. */
const stand = ({ V, spin }, chin = -3) => {
  spin('Spine1', V(1, 0, 0), -2)
  spin('Head', V(1, 0, 0), chin)
  for (const [side, step] of [['L', 5], ['R', -3]]) {
    spin(`${side}_Thigh`, V(1, 0, 0), -step)
    spin(`${side}_Foot`, V(1, 0, 0), step)
  }
}
/** An arm that hangs down, a little away from the body. */
const hang = ({ V, reach, palm, close }, side, out = 27) => {
  const s = side === 'L' ? 1 : -1
  reach(side, V(s * out, 88, 5), V(s * 0.6, 0, -1))
  palm(side, V(0, -1, 0.12), V(-s, 0, 0))
  close(side, 0.35)
}

/** Everybody stands on one thin plate, so the feet are really on the ground. */
const plate = (x, y, z) => both(hypot(max(0, abs(x) - 22), max(0, abs(z - 2) - 16)) - 13, max(y, BASE - y), 0.8)

/** Everything a tailor needs: how far a place is from each part of the body, and cloth that lies on it. */
function workshop(body, memory, { lift = [0, 0, 0] } = {}) {
  const skins = Object.fromEntries(SKINS.map((name) => [name, measureSkin(body, name, memory[name])]))
  const at = Object.fromEntries(SKINS.map((name) => [name, (x, y, z) => skins[name].at(x, y, z)]))
  const waist = measureWaist(body)
  const { joints, grips } = body
  const f = body.toFace.elements
  /** The same place, as if the head looks straight ahead. All heads are measured like the one of the first statue. */
  const face = (x, y, z) => [f[0] * x + f[4] * y + f[8] * z + f[12] + lift[0], f[1] * x + f[5] * y + f[9] * z + f[13] + lift[1], f[2] * x + f[6] * y + f[10] * z + f[14] + lift[2]]

  /** Cloth of some thickness on what is below it, only where the mask is below 0. */
  const layer = (under, mask, thick, soft = 0.5) => both(under - thick, mask, soft)

  const armOf = (side) => {
    const [a, b, c] = [joints[`${side}_UpperArm`], joints[`${side}_Forearm`], joints[`${side}_Hand`]]
    const [ab, bc] = [b.clone().sub(a), c.clone().sub(b)]
    const [l1, l2] = [ab.length(), bc.length()]
    ab.normalize()
    bc.normalize()
    /** How far down the sleeve we are: 0 at the shoulder, 1 at the elbow, 2 at the wrist. */
    return (x, y, z) => {
      const t = ((x - b.x) * bc.x + (y - b.y) * bc.y + (z - b.z) * bc.z) / l2
      return t > 0 ? 1 + t : clamp(((x - a.x) * ab.x + (y - a.y) * ab.y + (z - a.z) * ab.z) / l1)
    }
  }
  const down = { L: armOf('L'), R: armOf('R') }
  // In front of the chest the arms can cross, so the closest one counts.
  const boneOf = (side) => ['UpperArm', 'Forearm', 'Hand'].map((n) => [...joints[`${side}_${n}`].toArray(), 0])
  const [boneL, boneR] = [boneOf('L'), boneOf('R')]
  const sleeveAt = (x, y, z) => {
    const side = rope(x, y, z, boneL) < rope(x, y, z, boneR) ? 'L' : 'R'
    return [down[side](x, y, z), side]
  }

  /** Sleeves with wrinkles at the elbow and above the wrist. `bell` makes them wide at the end. */
  const sleeves = (x, y, z, { thick = 1, loose = 1, bell = 0, end = 1.93, only = null } = {}) => {
    if (y < 80 || y > 170) return 9
    const [t, side] = sleeveAt(x, y, z)
    const stop = only && side !== only ? 1e9 : end
    if (stop === 1e9) return 9
    const gather = 0.25 + 0.75 * exp(-(((t - 1.02) / 0.24) ** 2)) + 0.75 * ease(1.45, 1.85, t) * (bell ? 0.3 : 1)
    const wave = fold(t * 34 + noise(x * 0.16 + 9, z * 0.16) * 2.6 + y * 0.12)
    return both(at.arms(x, y, z) - thick - bell * ease(1.1, 1.95, t) - gather * loose * wave * 0.95, (t - stop) * 26, 0.8)
  }

  /** The chest and what hangs below it as one shape. Folds run from the shoulders down. */
  const coat = ({ hem, wide = [18, 24], deep = [14.5, 21], pleats = [0.4, 1.4], count = 17, thick = 1.6, creases = 0.6, hollow = 24, below = 55, tilt = 0, fit = 1.2 }) => {
    const size = (angle, y) => {
      const d = clamp((103 - y) / (103 - hem))
      const [a, b] = [mix(wide[0], wide[1], d ** 0.8), mix(deep[0], deep[1], d ** 0.8)]
      return max(1 / hypot(sin(angle) / a, cos(angle) / b), waist(angle, max(y, below)) + fit)
    }
    const shape = (x, y, z) => {
      let d = 1e9
      if (y > 96 && y < 157) {
        const s = x < 0 ? -1 : 1
        const pull = atan2(y - 144, abs(x) - 21)
        const strength = creases * ease(101, 113, y) * ease(146, 128, y) * ease(4, 9, abs(x) + ease(128, 108, y) * 6)
        d = max(at.torso(x, y, z) - mix(thick, 0.35, ease(143, 150, y)) * ease(99, 112, y) - strength * fold(pull * 19 + s * 0.8 + noise(x * 0.1, y * 0.08) * 1.6), 98 - y)
      }
      if (y > hem - 6 && y < 110) {
        const angle = atan2(x, z - MIDDLE)
        const out = hypot(x, z - MIDDLE)
        const low = clamp((103 - y) / (103 - hem))
        const ripple = (fold(angle * count + noise(angle * 2.2, 3.7 + y * 0.012) * 2.2) - 0.75) * mix(pleats[0], pleats[1], low) * (0.75 + 0.25 * noise(angle * 3.3, 11.2))
        const surface = size(angle, y) + ripple
        const end = hem + 0.7 * sin(angle * 3 + 1) + tilt * sin(angle) - y
        let skirt = max((out - surface) * 0.87, end, y - 105)
        if (hollow) skirt = max(skirt, -max((out - surface + 1.7) * 0.87, y - hem - hollow))
        d = join(d, skirt, 1.2)
      }
      return d
    }
    return { shape, size }
  }

  /** The place on a surface straight ahead of x, y. */
  const front = (shape, x, y, from = 34) => {
    let z = from
    while (z > -14 && shape(x, y, z) > 0.05) z -= 0.12
    return z
  }
  const lay = (shape, points, out = 0) => curve(points.map(([x, y, r]) => [x, y, front(shape, x, y) + out, r]))

  /** Trousers with folds that gather above the shoes, and the shoes. */
  const trousers = (x, y, z, { loose = 0.5, thick = 0.4, end = 9 } = {}) => {
    if (y > 100) return 9
    const wave = fold(y * 0.9 + noise(x * 0.18, z * 0.18 + y * 0.05) * 3) * (0.35 + ease(34, 12, y) * 0.8) * loose
    return both(at.legs(x, y, z) - thick - wave, end - y, 1)
  }
  const shoes = (x, y, z) => (y > 13 ? 9 : min(both(at.feet(x, y, z) - 0.5, y - 9.5, 0.8), both(at.feet(x, max(y, 1), z) - 0.95, max(y - 1.7, -1 - y), 0.3)))

  const { features, eyes } = makeFace()
  /** Finishes the head: eyes, brows and lips, and then whatever is worn on it. */
  const head = (x, y, z, d, wear, flesh) => {
    if (y < 140) return d
    const p = face(x, y, z)
    if (p[1] < 150) return d
    if (flesh) d = flesh(p, d)
    d = features(p, d)
    if (p[2] > 5) d = both(d, -eyes(p), 0.12)
    return wear ? wear(p, d) : d
  }
  return { at, waist, joints, grips, face, layer, sleeveAt, sleeves, coat, front, lay, trousers, shoes, head }
}

// ---- Things for the head, with the face looking straight ahead ----

const skull = ([x, y, z]) => ball(x, y, z, 0, 170.8, 0.9, 8.9, 10.9, 11.3)
/** Combed hair, or with much = 0 only a little at the sides and back of a bald head. */
const hair = (p, d, { much = 1, side = -3 } = {}) => {
  const [x, y, z] = p
  const comb = fold((x - side) * 3.2 + z * 0.35 + noise(x * 0.35, z * 0.25) * 2.5) * 0.42 - 0.55 * exp(-(((x - side) / 0.5) ** 2)) * ease(172, 178, y)
  const line = along([[-9, 157.5], [-5, 159.5], [-3, 169], [1.5, 170.5], [3, 167], [4.4, 168.5], [6, 173.5], [9, 176], [13, 176.6]], z) - 0.004 * x * x
  const cap = both(skull(p) - 0.25 * much - 0.1 - comb, line - y, 1.6)
  return join(d, much ? cap : both(cap, y - 171.5 + z * 0.35, 1), 0.4)
}
/** A bald head on top of a model that wears a cap. */
const bald = (p, d) => join(p[1] > 173.5 ? both(d, skull(p), 0.8) : d, max(skull(p), 172 - p[1]), 1.5)
/** A neck without the collar of the model. */
const neck = (x, y, z, d) => (y > 146 && y < 158 ? max(d, (hypot(x / 1.02, z - 1 - (y - 150) * 0.12) - 6.9 - ease(150, 146, y) * 12) * 0.8) : d)
const ears = ([x, y, z], d) => join(d, both(ball(abs(x), y, z, 9.1, 166.6, -0.4, 1.1, 3.4, 2.1), -ball(abs(x), y, z, 10.1, 167, 0.3, 0.7, 2.1, 1.1), 0.3), 0.4)
const glasses = ([x, y, z], d, { r = 2.65, thin = 0.4 } = {}) => {
  const a = abs(x)
  if (y < 160 || y > 174 || z < -3) return d
  const bend = 13.7 - max(0, a - 1.5) * 0.24
  const rim = hypot(hypot(a - 3.75, y - 167.6) - r, (z - bend) * 0.9) - thin
  return min(d, rim, rope(a, y, z, [[0, 168.6, 14.2, thin], [1.2, 168.3, 13.8, thin]]), rope(a, y, z, [[6.2, 168.2, 12.6, thin], [8.9, 168.3, 9.5, thin], [9.4, 168.4, 0, thin]]))
}
const bushy = [-1, 1].map((s) => curve([[s * 0.3, 163.2, 13.5, 0.7], [s * 1.9, 162.9, 13, 0.9], [s * 3.5, 162, 11.9, 0.75], [s * 4.5, 160.9, 11, 0.3]]))
const moustache = ([x, y, z], d) => (z < 5 || y > 168 ? d : join(d, min(...bushy.map((r) => rope(x, y, z, r) - 0.1 * sin(x * 7 + y))), 0.3))
/** A folded cloth cap that is long from front to back and thin on top. */
const cap = ([x, y, z], { low = 171.6, high = 184, front = 13.4, back = -10.6, dip = 1.4 } = {}) => {
  const up = clamp((y - low) / (high - low))
  const [middle, half] = [(front + back) / 2, (front - back) / 2 + up * 0.7]
  const wide = 9.9 * (1 - up ** 2.4 * 0.82)
  const round = (hypot(x / wide, (z - middle) / half) - 1) * min(wide, half) * 0.8
  const crease = 0.35 * exp(-(((y - low - 5.2 - (z - middle) * 0.06) / 0.4) ** 2))
  return both(round + crease, max(low + (z - middle) * 0.05 - y, y - high + dip * cos(((z - middle) / half) * 2.2) * 0.5), 0.9)
}

// ---- Things to hold or wear ----

/** A place seen from an object that is turned: first around y, then tipped back. */
const seenFrom = ([cx, cy, cz], yaw, tip = 0) => {
  const [c, s, ct, st] = [cos(yaw), sin(yaw), cos(tip), sin(tip)]
  return (x, y, z) => {
    const [dx, dy, dz] = [x - cx, y - cy, z - cz]
    const [a, b] = [dx * c - dz * s, dx * s + dz * c]
    return [a, dy * ct + b * st, -dy * st + b * ct]
  }
}
const block = ([x, y, z], w, h, d, r = 0.4) => {
  const [a, b, c] = [abs(x) - w / 2 + r, abs(y) - h / 2 + r, abs(z) - d / 2 + r]
  return hypot(max(a, 0), max(b, 0), max(c, 0)) + min(0, max(a, b, c)) - r
}
const book = (p, w, h, d) => min(block([p[0], p[1], abs(p[2]) - d / 2 + 0.35], w, h, 0.7, 0.3), block([p[0] - 0.4, p[1], p[2]], w - 1.2, h - 1, d - 0.4, 0.2) + 0.06 * sin(p[2] * 9), block([p[0] + w / 2 - 0.4, p[1], p[2]], 0.8, h, d, 0.38))
/** Beads on a string that hangs over the chest. */
const beads = (front, wide, top, low, r) => {
  const out = []
  let last = null
  for (let a = -1; a <= 1; a += 0.002) {
    const [x, y] = [a * wide, low + (top - low) * abs(a) ** 2.1]
    if (last && hypot(x - last[0], y - last[1]) < r * 1.75) continue
    last = [x, y]
    out.push([x, y, front(x, y) + r * 0.35, r])
  }
  return out
}
const strung = (x, y, z, list) => {
  let d = 9
  for (const [bx, by, bz, r] of list) if (abs(x - bx) < 3 && abs(y - by) < 3) d = min(d, ball(x, y, z, bx, by, bz, r))
  return d
}
const smooth = (a, b, k = 1) => join(a, b, k)

// ---- The clothes of each person ----

function suit(body, memory) {
  const t = workshop(body, memory)
  const { at } = t
  const jacket = t.coat({ hem: 77, wide: [18.5, 20], deep: [14.6, 15.8], pleats: [0.1, 0.35], count: 7, thick: 1.5, creases: 0.45, hollow: 8, below: 76, fit: 1.9 })
  const vee = (y) => max(0, (y - 109) * 0.2)
  const shirt = (x, y, z) => max(at.torso(x, y, z) - 0.3, 100 - y)
  const open = (x, y, z) => (z > 0 ? vee(y) - abs(x) : -4)
  const cloth = (x, y, z) => both(jacket.shape(x, y, z), open(x, y, z), 0.3)
  const buttons = [106, 97].map((y) => [0.6, y, t.front(jacket.shape, 0.6, y)])
  const knot = t.front(shirt, 0, 146.5)
  const pen = t.front(jacket.shape, 10.5, 131)
  const holds = seenFrom([7.5, 118, 20.5], 0.12, -0.16)
  return (x, y, z) => {
    let d = at.solid(x, y, z)
    if (y > 72 && y < 157) {
      d = min(d, shirt(x, y, z))
      let coat = cloth(x, y, z)
      if (z > 0 && y > 108 && y < 153) {
        // Lapels with a notch, a tie, and the collar of the shirt.
        const wide = y < 137 ? 1.2 + (y - 109) * 0.17 : 4.4 - (y - 138.5) * 0.05
        const notch = abs(y - 137.6 + (abs(x) - 8) * 0.35) - 0.35
        coat = min(coat, t.layer(jacket.shape(x, y, z), max(open(x, y, z), abs(x) - vee(y) - wide, -max(notch, vee(y) + 1.6 - abs(x))), 0.75, 0.3))
        const tie = t.layer(shirt(x, y, z), max(abs(x) - 1.3 - (146 - y) * 0.035, y - 147), 0.75, 0.4)
        d = min(d, tie, ball(x, y, z, 0, 146.6, knot + 0.5, 1.75, 1.9, 1.2))
        d = min(d, t.layer(min(shirt(x, y, z), at.head(x, y, z)), max(abs(y - 149 + abs(x) * 0.35 - (abs(x) > 5 ? 0 : (5 - abs(x)) * 0.3)) - 1.9, 0.6 - abs(x)), 0.95, 0.3))
      }
      // The collar of the jacket goes around the neck.
      if (y > 143) coat = min(coat, both(abs(hypot(x / 1.06, z + 1.5) - 9.3) - 1, abs(y - 148.5 + z * 0.33) - 2.1, 0.6) + (z > 5 ? 9 : 0))
      d = min(d, coat)
      if (z > 0) {
        for (const [bx, by, bz] of buttons) d = min(d, ball(x, y, z, bx, by, bz + 0.2, 1, 1, 0.5))
        // Front edge, pocket flaps and a pen.
        if (y < 109 && y > 77) d = both(d, -(hypot(x + 0.8, (z - t.front(jacket.shape, 0, clamp(y, 78, 109))) * 0.6) - 0.28), 0.2)
        d = min(d, t.layer(jacket.shape(x, y, z), max(abs(abs(x) - 11.5) - 5, abs(y - 92) - 2), 0.45, 0.2), t.layer(jacket.shape(x, y, z), max(abs(x - 10.5) - 4, abs(y - 128) - 0.9), 0.4, 0.2))
        d = min(d, rope(x, y, z, [[10.5, 128, pen + 0.2, 0.42], [10.5, 131.5, pen + 0.5, 0.42]]))
      }
      d = min(d, t.sleeves(x, y, z, { thick: 1.1, loose: 0.65, end: 1.88 }), t.sleeves(x, y, z, { thick: 0.45, loose: 0.1, end: 1.98 }))
    }
    d = smooth(d, t.trousers(x, y, z))
    d = smooth(d, t.shoes(x, y, z), 0.5)
    d = t.head(x, y, z, d, (p, q) => glasses(p, hair(p, q, { side: -3.5 }), { r: 2.75, thin: 0.45 }))
    if (y > 96 && y < 140 && z > 8) d = min(d, book(holds(x, y, z), 17, 23, 4.4))
    return min(d, plate(x, y, z))
  }
}

function achkan(body, memory) {
  const t = workshop(body, memory)
  const { at, grips } = t
  const coat = t.coat({ hem: 42, wide: [18, 23], deep: [14.5, 19], pleats: [0.15, 1.1], count: 9, thick: 1.5, creases: 0.5, hollow: 12, below: 47 })
  const on = (x, y) => t.front(coat.shape, x, y)
  const buttons = [144, 136.5, 129, 121.5, 114, 106.5, 99, 91.5].map((y) => [0, y, on(0, y)])
  const rose = [7.5, 132, on(7.5, 132) + 0.6]
  const g = grips.L
  const paper = [[g.x - 2, g.y - 9, g.z - 3, 1.9], [g.x + 1.5, g.y + 10, g.z + 3.5, 1.9]]
  return (x, y, z) => {
    let d = at.solid(x, y, z)
    if (y > 38 && y < 158) {
      const c = coat.shape(x, y, z)
      d = smooth(d, c, 0.6)
      if (z > 0 && y < 150) {
        d = min(d, t.layer(c, abs(x - 0.4) - 1.9, 0.4, 0.2))
        for (const [bx, by, bz] of buttons) d = min(d, ball(x, y, z, bx + 0.4, by, bz + 0.5, 0.95, 0.95, 0.6))
        // The rose: petals around a middle, and two leaves.
        const r = hypot(x - rose[0], y - rose[1])
        d = min(d, ball(x, y, z, ...rose, 2.5, 2.5, 1.7) - 0.35 * fold(r * 3.2 + atan2(y - rose[1], x - rose[0]) * 2), ball(x, y, z, rose[0] - 1.6, rose[1] - 3.2, rose[2] - 0.4, 1, 1.9, 0.5), ball(x, y, z, rose[0] + 1.4, rose[1] - 3, rose[2] - 0.4, 1, 1.7, 0.5))
      }
      d = smooth(d, t.sleeves(x, y, z, { thick: 1, loose: 0.75, end: 1.95 }), 1)
    }
    d = smooth(d, t.trousers(x, y, z, { loose: 0.3 }), 0.8)
    d = smooth(d, t.shoes(x, y, z), 0.5)
    d = t.head(x, y, z, d, (p, q) => min(ears(p, hair(p, bald(p, q), { much: 0.2 })), cap(p)))
    const roll = rope(x, y, z, paper)
    if (roll < 2) d = min(d, roll, 9)
    return min(d, plate(x, y, z))
  }
}

function shawl(body, memory) {
  const t = workshop(body, memory)
  const { at, grips, joints: j } = t
  const dhoti = t.coat({ hem: 47, wide: [17.5, 21], deep: [14, 18], pleats: [0.5, 2.2], count: 15, thick: 0.4, creases: 0, hollow: 0, below: 60 })
  // The model wears trousers. Bare legs are made here: knee, calf, ankle, foot and toes.
  const legs = ['L', 'R'].map((side) => {
    const s = side === 'L' ? 1 : -1
    const [k, a, o] = [j[`${side}_Calf`], j[`${side}_Foot`], j[`${side}_Toe0`]]
    return {
      leg: curve([[k.x, 58, k.z + 0.5, 6.1], [k.x, 49, k.z + 1, 5.2], [mix(k.x, a.x, 0.3), 39, mix(k.z, a.z, 0.3) - 1.8, 5.1], [mix(k.x, a.x, 0.65), 25, mix(k.z, a.z, 0.65) - 1, 3.9], [a.x, 11, a.z, 3], [a.x, 6.5, a.z - 0.8, 3.1]]),
      foot: curve([[a.x, 5, a.z - 3, 3], [mix(a.x, o.x, 0.5), 5.4, mix(a.z, o.z, 0.5), 3.2], [o.x, 3, o.z, 2.6]]),
      toes: [-1, 0, 1, 2, 3].map((i) => [o.x + s * (i * 1.65 - 1.6), 2.2, o.z + 5.2 - max(0, i) * 0.95, i < 0 ? 1.35 : 0.95]),
      ankle: [a.x, a.z], toe: [o.x, o.z + 1],
    }
  })
  const stick = [[grips.R.x - 1.5, -1, grips.R.z + 3, 1.25], [grips.R.x + 0.6, 152, grips.R.z - 1.2, 1.4]]
  const under = (x, y, z) => {
    const [s, side] = t.sleeveAt(x, y, z)
    const arm = y > 90 ? both(at.arms(x, y, z), (s - (side === 'L' ? 1.72 : 0.72)) * 26, 1) : 9
    return smooth(smooth(max(at.torso(x, y, z), 97 - y), arm, 3), dhoti.shape(x, y, z) , 2)
  }
  return (x, y, z) => {
    let d = y > 97 ? neck(x, y, z, at.solid(x, y, z)) : max(at.solid(x, y, z), 97 - y)
    // Hands may hang below the waist.
    d = min(d, at.hands(x, y, z) < 4 ? at.solid(x, y, z) : 9)
    if (y > 42 && y < 108) {
      d = smooth(d, dhoti.shape(x, y, z), 0.8)
      // The loose end of the dhoti in front.
      if (z > 0) d = min(d, t.layer(dhoti.shape(x, y, z), max(abs(x - 1 - 0.8 * sin(y * 0.1)) - 4.2, 52 - y), 1 + 0.8 * fold(x * 2.4 + sin(y * 0.1)), 0.5))
    }
    if (y < 62) for (const { leg, foot, toes, ankle, toe } of legs) {
      d = smooth(d, smooth(rope(x, y, z, leg), rope(x, y, z, foot), 2.5), 0.6)
      if (y > 9) continue
      for (const q of toes) d = smooth(d, ball(x, y, z, q[0], q[1], q[2], q[3], q[3], q[3] * 1.9), 0.5)
      // Sandals.
      const along2 = clamp((z - ankle[1] + 5) / (toe[1] - ankle[1] + 11))
      const mid = mix(ankle[0], toe[0] + (toe[0] > 0 ? 0.7 : -0.7), along2)
      d = min(d, both(max(abs(x - mid) - mix(3.3, 5, along2), ankle[1] - 6.8 - z, z - toe[1] - 7), max(y - 1.3, -1 - y), 1.4))
      d = min(d, both(rope(x, y, z, foot) - 0.45, abs(z - toe[1] + 3 + abs(x - toe[0]) * 0.4) - 0.9, 0.3))
    }
    if (y > 70 && y < 158) {
      // The shawl lies over both shoulders and the left arm, and leaves the middle of the chest open.
      const angle = atan2(x, z)
      const hem = 80 - 11 * sin(angle) + 1.2 * sin(angle * 5) - y
      const edge = z > -2 ? max(1.5, (y - 126) * 0.42 + 2.5) * ease(-2, 2, z) - abs(x + 1.5 - ease(126, 96, y) * 7) - (y < 118 ? 3 : 0) : -6
      const waves = fold(atan2(y - 150, x - 19) * 21 + noise(x * 0.09, y * 0.09) * 2) * mix(0.7, 1.5, ease(140, 100, y))
      const hole = 9.8 - hypot(x, z + 0.5) - ease(149, 143, y) * 9
      const band = 0.4 * ease(3, 2.6, abs(hem + 4))
      d = min(d, t.layer(under(x, y, z), max(hem, edge, hole, y - 153.5), 1.2 + waves + band, 0.5))
    }
    d = t.head(x, y, z, d, (p, q) => glasses(p, moustache(p, ears(p, hair(p, bald(p, q), { much: 0 }))), { r: 2.6, thin: 0.38 }))
    const rod = rope(x, y, z, stick)
    if (rod < 3) d = min(d, rod - 0.35 * exp(-((((y + 8) % 24) - 12) ** 2) / 1.2))
    return min(d, plate(x, y, z), rod < 4 && y < 1 ? ball(x, y, z, stick[0][0], -2, stick[0][2], 9, 2, 9) : 9)
  }
}

function uniform(body, memory) {
  const t = workshop(body, memory)
  const { at, joints: j } = t
  const tunic = t.coat({ hem: 78, wide: [18, 21.5], deep: [14.2, 17], pleats: [0.1, 0.9], count: 9, thick: 1.4, creases: 0.55, hollow: 8, below: 78, fit: 1.9 })
  const on = (x, y) => t.front(tunic.shape, x, y)
  const buttons = [142, 134, 126, 118, 110].map((y) => [0, y, on(0, y)])
  const buckle = on(0, 102) + 1
  const shafts = ['L', 'R'].map((side) => {
    const [k, a] = [j[`${side}_Calf`], j[`${side}_Foot`]]
    return curve([[k.x, 50, k.z, 7.4], [mix(k.x, a.x, 0.25), 39, mix(k.z, a.z, 0.25) - 1, 7], [mix(k.x, a.x, 0.65), 23, mix(k.z, a.z, 0.65) - 0.7, 5.6], [a.x, 10, a.z, 5], [a.x, 4.5, a.z - 0.5, 4.4]])
  })
  return (x, y, z) => {
    let d = y > 46 ? at.solid(x, y, z) : max(at.solid(x, y, z), 46 - y)
    if (y > 72 && y < 172) {
      const c = tunic.shape(x, y, z)
      d = smooth(d, c, 0.6)
      if (z > 0) {
        d = min(d, t.layer(c, max(abs(x) - 1.8, 104 - y, y - 147), 0.4, 0.2))
        for (const [bx, by, bz] of buttons) d = min(d, ball(x, y, z, bx, by, bz + 0.5, 1, 1, 0.6))
        // Four pockets with flaps.
        for (const [px, py, w, h] of [[9.5, 124, 4.6, 5.4], [11.5, 88, 5, 5.5]]) {
          const [a, b] = [abs(x) - px, y - py]
          d = min(d, t.layer(c, max(abs(a) - w, abs(b) - h), 0.45, 0.25), t.layer(c, max(abs(a) - w - 0.2, abs(b - h + 1.2) - 1.5 - 0.7 * (1 - abs(a) / w)), 0.95, 0.25), t.layer(c, max(abs(a) - 0.8, abs(b + 1) - h + 1.4), 0.7, 0.2))
        }
        // Ribbons on the chest.
        d = min(d, t.layer(c, max(abs(x - 9.5) - 3.6, abs(y - 133.2) - 1.1), 0.75 + 0.15 * sin(x * 5), 0.2))
      }
      // Belt, buckle and a strap over the right shoulder.
      const strap = abs((x + 13.5) * 0.86 - (y - 146) * -0.51) - 1.35
      d = min(d, t.layer(c, max(strap, 101 - y, y - 152), 0.75, 0.3), t.layer(c, abs(y - 102) - 2.3, 1.15, 0.4))
      d = min(d, both(block([x, y - 102, z - buckle], 6, 5.6, 1.4), -block([x, y - 102, z - buckle - 0.8], 3.6, 3.2, 1.4), 0.2))
      // Collar and shoulder straps.
      if (y > 141 && y < 157) {
        d = min(d, both(abs(hypot(x / 1.03, z - 0.4 - (y - 148) * 0.2) - 8.8) - 0.9, max(abs(y - 149.6 + z * 0.2) - 2.6 - (z > 4 ? (abs(x) - 2) * 0.12 : 0), z > 0 ? 0.6 - abs(x) : -5), 0.5))
        d = min(d, t.layer(min(c, at.arms(x, y, z) - 1), max(abs(z + 2.5) - 2.3, 10.5 - abs(x), abs(x) - 19.5, 138 - y), 0.75, 0.3))
      }
      d = smooth(d, t.sleeves(x, y, z, { thick: 1, loose: 0.75, end: 1.94 }), 1)
      const [s] = t.sleeveAt(x, y, z)
      d = min(d, both(at.arms(x, y, z) - 1.9, max((1.78 - s) * 26, (s - 1.95) * 26), 0.4))
    }
    // Breeches that are wide above the knee, and high boots.
    if (y < 100) {
      const wide = 2.2 * exp(-(((y - 68) / 13) ** 2)) * clamp((abs(x) - 9) / 6)
      d = smooth(d, both(at.legs(x, y, z) - 0.7 - wide - 0.45 * fold(y * 0.7 + noise(x * 0.2, z * 0.2) * 3), 44 - y, 0.6), 0.8)
      const boot = min(min(rope(x, y, z, shafts[0]), rope(x, y, z, shafts[1])), y < 9 ? both(at.feet(x, y, z) - 0.6, max(y - 5.5, y - 5.5 + (4 - z) * 0.3), 1) : 9) - (abs(y - 46) < 1.1 ? 0.45 : 0) - 0.25 * fold(y * 1.1 + x * 0.2) * exp(-(((y - 14) / 6) ** 2))
      d = smooth(d, both(boot, y - 47, 0.4), 0.3)
      if (y < 6) d = min(d, t.shoes(x, y, z))
    }
    d = t.head(x, y, z, d, (p, q) => {
      const tilt = [p[0] * 0.99 + (p[1] - 172) * 0.1, p[1] - p[0] * 0.09, p[2]]
      const [a, b, c] = p
      return min(glasses(p, hair(p, p[1] > 173.5 && abs(p[0]) < 10.5 ? both(q, skull(p) - 0.6, 0.5) : q, { much: 0.4 }), { r: 2.6, thin: 0.4 }), cap(tilt, { low: 172.4, high: 184.5, front: 13.8, dip: 2.4 }), ball(a, b, c, -0.6, 176.4, 14, 1.3, 1.3, 0.7))
    })
    return min(d, plate(x, y, z))
  }
}

function monk(body, memory) {
  const t = workshop(body, memory)
  const { at } = t
  const robe = t.coat({ hem: 9, wide: [18, 25], deep: [14.5, 22], pleats: [0.6, 2.6], count: 17, thick: 1.8, creases: 0.9, hollow: 6 })
  const sash = (x, y, z) => {
    const angle = atan2(x, z - MIDDLE)
    const middle = 100.5 + 1.3 * sin(angle + 0.6)
    const size = max(t.waist(angle, y), robe.size(angle, 101)) + 1
    return both((hypot(x, z - MIDDLE) - size - fold((y - middle + 1.4 * sin(angle * 2)) * 1.9 + noise(angle * 2, y * 0.2)) * 0.95) * 0.9, abs(y - middle) - 5.8, 2.2)
  }
  const edge = t.lay(robe.shape, [[-5.5, 149, 0.75], [-1.5, 141, 0.75], [4, 131, 0.75], [9.5, 120, 0.75], [13, 108, 0.75]])
  const other = t.lay(robe.shape, [[5.5, 149, 0.7], [2.5, 144, 0.7], [-0.4, 139.5, 0.7]])
  return (x, y, z) => {
    let d = at.solid(x, y, z)
    if (y > 3 && y < 158) {
      const c = robe.shape(x, y, z)
      d = smooth(d, c, 0.8)
      if (z > 0 && y > 100) d = min(smooth(d, rope(x, y, z, edge), 0.4), rope(x, y, z, other))
      if (z > 0 && y < 100) d = min(d, t.layer(c, max(abs(abs(x - 5 + (100 - y) * 0.03) - 0.4) - 0.5, 14 - y), 0.6, 0.3))
      if (y > 90 && y < 112) d = min(d, sash(x, y, z))
      if (y > 40 && y < 104 && z > 0 && x > 0 && x < 22) {
        // The two ends of the sash hang at his left side.
        const angle = atan2(x, z - MIDDLE)
        const size = robe.size(angle, y) + 1.4
        const out = hypot(x, z - MIDDLE)
        d = min(d, ball(x, y, z, sin(0.62) * (size + 1.6), 100, cos(0.62) * (size + 1.6) + MIDDLE, 3, 3.5, 2.8) - 0.35 * fold((x + y) * 2))
        for (const [mid, low, w] of [[0.5, 46, 0.12], [0.74, 58, 0.1]]) {
          const across = (angle - mid - 0.02 * sin(y * 0.12)) / (w * mix(0.6, 1.1, clamp((100 - y) / 40)))
          const lift = 1.5 + 0.9 * fold(across * 6)
          d = min(d, max(out - size - lift, size - 2.5 - out, (abs(across) - 1) * w * size, low + abs(sin(across * 6)) - y, y - 101) * 0.85)
        }
      }
      d = smooth(d, t.sleeves(x, y, z, { thick: 1.3, loose: 1.1, bell: 0.9, end: 1.9 }), 1)
    }
    d = smooth(d, t.shoes(x, y, z), 0.5)
    d = t.head(x, y, z, d, (p, q) => {
      const [a, b, c] = p
      const crown = ball(a, b, c, 0, 183, -2, 8.2, 5.6, 9.2) - fold(atan2(a, c + 2) * 9 + b * 0.5) * 0.7
      return min(q, join(turbanRoll(a, b, c), crown, 1))
    })
    // The end of the turban falls over his left shoulder to the chest.
    if (y > 112 && y < 176 && x > 3 && x < 19) {
      const s = clamp((172 - y) / 26)
      const [mx, mz] = [mix(9, 12.5, s), mix(-7.5, -3, s)]
      const w = mix(2, 4.2, s)
      const hanging = max(abs(z - mz) - 0.9 - 0.5 * fold((x - mx) * 2.6), abs(x - mx) - w, 144 - y, y - 173)
      const lying = y < 152 ? t.layer(min(robe.shape(x, y, z), at.arms(x, y, z) - 1), max(abs(x - 12.5) - 4.2, z > 0 ? 117 - y : 140 - y), 1.1 + 0.6 * fold((x - 12.5) * 2.6), 0.4) : 9
      d = min(d, join(hanging * 0.8, lying, 2))
    }
    return min(d, plate(x, y, z))
  }
}

function saint(body, memory) {
  const t = workshop(body, memory)
  const { at, grips } = t
  const dhoti = t.coat({ hem: 8, wide: [17.5, 23], deep: [14, 20], pleats: [0.6, 2.4], count: 19, thick: 0.5, creases: 0, hollow: 5 })
  const chest = (x, y, z) => max(at.torso(x, y, z) - 0.5, 98 - y)
  const on = (x, y) => t.front(chest, x, y)
  const strings = [...beads(on, 7.6, 149, 139, 0.85), ...beads(on, 10, 148, 128, 1)]
  const box = [0, 125.6, on(0, 125.6) + 0.8]
  const leaves = seenFrom([grips.L.x - 4, grips.L.y + 4.4, grips.L.z + 0.5], -0.3, -0.35)
  const band = (x, y, z) => {
    const angle = atan2(x, z - MIDDLE)
    const size = max(t.waist(angle, y), dhoti.size(angle, 101)) + 1
    return both((hypot(x, z - MIDDLE) - size - 0.8 * fold((y - 101) * 2.1 + sin(angle * 3) * 0.6)) * 0.9, abs(y - 101 - sin(angle)) - 4.6, 1.8)
  }
  return (x, y, z) => {
    let d = y > 96 ? neck(x, y, z, at.solid(x, y, z)) : max(at.solid(x, y, z), 96 - y)
    d = min(d, at.hands(x, y, z) < 4 ? at.solid(x, y, z) : 9, t.shoes(x, y, z))
    if (y > 3 && y < 158) {
      const c = dhoti.shape(x, y, z)
      d = smooth(d, c, 0.6)
      if (y > 92 && y < 110) d = min(d, band(x, y, z))
      if (z > 0 && y < 100) {
        // The pleats of the dhoti come together in front.
        d = min(d, t.layer(c, max(abs(x) - mix(6.5, 3.4, clamp((y - 10) / 85)), 11 - y), 0.8 + 1.1 * fold(x * mix(1.7, 3.1, clamp((y - 10) / 85))), 0.5))
      }
      d = min(d, t.layer(c, abs(y - 13) - 1.6, 0.5, 0.3))
      if (z > 0 && y > 120) d = min(d, strung(x, y, z, strings), block([x - box[0], y - box[1], z - box[2]], 4.2, 4.6, 2.4, 0.9), ball(x, y, z, box[0], box[1], box[2] + 1.2, 1.1))
      // A long cloth over both shoulders, with a border. It hangs down in front on both sides.
      const lying = smooth(smooth(chest(x, y, z), both(at.arms(x, y, z), abs(x) - 24, 1), 3), c, 2)
      const mid = 12.6 + ease(150, 120, y) * 1.4 - ease(100, 60, y) * 1.5
      const cloth = max(abs(abs(x) - mid) - 4.4, z > 0 ? 52 + abs(sin(x * 1.4)) * 0.8 - y : 118 + 0.04 * x * x - y)
      const back = z < 0 ? max(106 + 0.5 * abs(sin(x * 1.4)) - y, abs(x) - 17, y - 142) : 9
      const hem = 0.35 * ease(0.8, 1.2, abs(abs(x) - mid) - 2.4)
      d = min(d, t.layer(lying, min(cloth, back), 1.2 + 0.75 * fold((abs(x) - mid) * 1.9 + noise(x * 0.1, y * 0.06) * 1.4) + hem, 0.6))
      // Bracelets on arms and wrists.
      const [s] = t.sleeveAt(x, y, z)
      d = min(d, both(at.arms(x, y, z) - 1.1, abs(s - 0.62) * 26 - 1.3, 0.4), max(min(at.arms(x, y, z), at.hands(x, y, z)) - 1, abs(s - 1.97) * 26 - 1.1))
    }
    d = t.head(x, y, z, d, (p, q) => {
      const [a, b, c] = p
      const turn = atan2(a, c)
      const crown = ball(a, b, c, 0, 183, -0.8, 9, 9.5, 10) - fold(turn * 11) * 0.8
      const jewel = min(ball(a, b, c, 0, 178.6, 13.6, 2, 2.6, 1.2), ball(a, b, c, 0, 192.6, -0.8, 1.9, 2.2, 1.9))
      return min(q, join(turbanRoll(a, b, c), crown, 1), jewel, moustache(p, 9), ball(abs(a), b, c, 9.4, 161.2, -0.2, 0.9, 1.5, 0.9))
    })
    // A small stack of palm leaves with writing, tied with a string.
    if (y > 98 && y < 128 && z > 8) {
      const p = leaves(x, y, z)
      d = min(d, block(p, 24, 6.4, 3, 0.4) + 0.14 * sin(p[2] * 9) * (abs(p[1]) > 2.6 ? 1 : 0) + 0.16 * ease(0.3, 0.6, abs(sin(p[1] * 2.4))) * (abs(p[0]) < 10.5 ? 1 : 0), max(block(p, 25, 7, 3.6, 0.5), abs(abs(p[0]) - 6) - 0.5))
    }
    return min(d, plate(x, y, z))
  }
}

function goddess(body, memory) {
  const t = workshop(body, memory, { lift: [0, 6.9, 7] })
  const { at, grips } = t
  const saree = t.coat({ hem: 3, wide: [16, 21], deep: [13, 18], pleats: [0.3, 1.7], count: 15, thick: 0.5, creases: 0, hollow: 0, below: 5 })
  const chest = (x, y, z) => max(at.torso(x, y, z) - 0.5, 94 - y)
  const on = (x, y) => t.front(chest, x, y)
  const strings = [...beads(on, 6.4, 143, 136, 0.7), ...beads(on, 8.4, 142, 126, 0.85)]
  const drop = [0, 124, on(0, 124) + 0.5]
  const g = grips.L
  const flower = [g.x - 0.5, g.y + 15, g.z + 1]
  const petals = [[7, 4.4, 0], [6, 2.9, 0.45], [4, 1.5, 0]]
  return (x, y, z) => {
    let d = at.solid(x, y, z)
    if (y < 158) {
      const c = saree.shape(x, y, z)
      d = smooth(d, c, 0.8)
      const all = smooth(chest(x, y, z), c, 2)
      if (z > 0 && y < 97) d = min(d, t.layer(c, max(abs(x + 1) - mix(8, 4, clamp(y / 90)), 3 - y), 0.6 + 1.1 * fold((x + 1) * mix(1.5, 2.9, clamp(y / 90))), 0.5))
      // Borders at the hem.
      d = min(d, t.layer(c, max(abs(y - 8) - 3.2, -9), 0.35 + 0.25 * sin(atan2(x, z) * 60) * (abs(y - 8) < 1.8 ? 1 : 0), 0.3), t.layer(c, abs(abs(y - 8) - 3.4) - 0.45, 0.9, 0.2))
      // The end of the saree goes from her right hip over the left shoulder.
      const s = ((x + 15) * 50 - (y - 92) * 29) / 58
      if (y > 88) d = min(d, t.layer(all, max(abs(s) - 8.5, (z < 0 ? 100 : 96) - y), 0.8 + 0.75 * fold(s * 1.7) + 0.5 * ease(7, 7.6, abs(s)), 0.5))
      if (z < 0) d = min(d, t.layer(all, max(abs(x - 9.5) - 7.5, 34 + abs(sin(x)) - y, y - 141), 1.3 + 0.9 * fold((x - 9.5) * 1.6 + sin(y * 0.05)), 0.6))
      // A jewelled belt.
      d = min(d, t.layer(all, abs(y - 96 + z * 0.06) - 1.5, 1.1, 0.4), t.layer(all, max(hypot(x, y - 95) - 3.4, z > 0 ? -9 : 9), 1.8, 0.5))
      if (z > 0 && y > 118) d = min(d, strung(x, y, z, strings), ball(x, y, z, ...drop, 1.9, 2.4, 1.1))
      const [q] = t.sleeveAt(x, y, z)
      if (y > 90) d = min(d, both(at.arms(x, y, z) - 1, abs(q - 0.55) * 26 - 1, 0.4), both(min(at.arms(x, y, z), at.hands(x, y, z)) - 0.9, abs(abs(q - 1.92) * 24 - 1.2) - 0.55, 0.3))
    }
    d = t.head(x, y, z, d, (p, q) => {
      const [a, b, c] = p
      // A tall crown in steps, with points around its foot.
      const r = hypot(a, (c - 0.8) * 0.88)
      const turn = atan2(a, c)
      const high = along([[172, 10], [177, 10.2], [179, 8.4], [185, 8], [186.5, 6.4], [191, 5.6], [192.5, 3.8], [196, 2.4], [198, 1.7], [200, 0.4]], b)
      const crown = both((r - high - 0.35 * fold(turn * 12)) * 0.8, max(173.6 - max(0, 6 - c) * 0.12 - b, b - 200), 0.5)
      const points = max(abs(r - 10.7) - 0.55, 173.8 - max(0, 6 - c) * 0.12 - b, b - 179.5 - 3.4 * abs(cos(turn * 4)) ** 1.5 - 3 * exp(-((turn / 0.3) ** 2)))
      const gem = min(ball(a, b, c, 0, 178, 11.4, 1.7, 2.3, 1), ball(a, b, c, 0, 171.8, 12.7, 0.55, 0.55, 0.5))
      return min(q, crown, points, gem, ball(abs(a), b, c, 8.6, 161, 0.4, 1.4, 1.4, 1.2), ball(abs(a), b, c, 8.6, 158.4, 0.4, 1, 1.5, 1))
      // Round cheeks and a full chin.
    }, ([a, b, c], q) => join(q, min(ball(a, b, c, 0, 161, 8.6, 4.6, 4.6, 4.2), ball(abs(a), b, c, 3.5, 163.6, 7.2, 3.7, 4, 4.2), ball(a, b, c, 0, 172.4, 5.2, 6.6, 5, 6.6)), 1.6))
    // The lotus in her left hand.
    if (hypot(x - g.x, z - g.z) < 12 && y > g.y - 14) {
      d = min(d, rope(x, y, z, curve([[g.x + 2, g.y - 12, g.z - 1, 0.7], [g.x, g.y, g.z, 0.8], [flower[0], flower[1], flower[2], 0.8]])))
      const [fx, fy, fz] = [x - flower[0], y - flower[1], z - flower[2]]
      const [r, turn] = [hypot(fx, fz), atan2(fx, fz)]
      for (const [tall, wide, shift] of petals) {
        const up = clamp(fy / tall)
        const petal = abs(cos((turn + shift) * 4)) ** 0.7
        const size = 1.2 + wide * sin(up * 2.2) * (0.72 + 0.28 * petal)
        d = min(d, max(abs(r - size) - 0.5, -fy, fy - tall * (0.55 + 0.45 * petal)) * 0.75)
      }
      d = min(d, ball(fx, fy, fz, 0, 1.8, 0, 2.2, 2.2, 2.2))
    }
    return min(d, plate(x, y, z))
  }
}

export const PEOPLE = {
  /** Dr. B. R. Ambedkar: a suit, glasses, and the book of laws in his arm. */
  ambedkar: {
    body: 'Male_Adult_03',
    pose(p) {
      const { V, reach, palm, close } = p
      stand(p)
      hang(p, 'R')
      reach('L', V(17, 107, 19), V(1, -0.6, -0.5))
      palm('L', V(-0.8, 0.1, 0.45), V(0, 0.75, -0.65))
      close('L', 0.4)
    },
    sculpt: suit,
  },
  /** Basaveshwara: a poet and minister who said that all people are equal. */
  basaveshwara: {
    stone: true,
    pose(p) {
      const { V, reach, palm, close } = p
      stand(p)
      reach('R', V(-31, 124, 24), V(-0.8, -0.7, -0.3))
      palm('R', V(0, 1, 0.05), V(0.1, 0, 1))
      close('R', 0.08)
      reach('L', V(23, 106, 22), V(1, -0.6, -0.5))
      palm('L', V(-0.55, 0.05, 0.85), V(0, 1, -0.1))
      close('L', 0.45)
    },
    sculpt: saint,
  },
  /** Jawaharlal Nehru: long coat with a rose, cap, and a rolled paper. */
  nehru: {
    pose(p) {
      const { V, reach, palm, close } = p
      stand(p)
      hang(p, 'R')
      reach('L', V(24, 105, 21), V(1, -0.5, -0.6))
      palm('L', V(-0.45, 0, 0.9), V(-0.75, 0.55, -0.35))
      close('L', 0.95)
    },
    sculpt: achkan,
  },
  /** Mahatma Gandhi: shawl, short dhoti, glasses and a walking stick. */
  gandhi: {
    pose(p) {
      const { V, reach, palm, close, spin } = p
      stand(p, 3)
      spin('Spine1', V(1, 0, 0), 4)
      reach('R', V(-30, 112, 24), V(-1, -0.6, -0.4))
      palm('R', V(0.25, 0, 1), V(1, 0, -0.25))
      close('R', 0.95)
      reach('L', V(10, 116, 18), V(1, -0.7, -0.4))
      palm('L', V(-1, 0.25, 0.15), V(0, 0, -1))
      close('L', 0.4)
    },
    sculpt: shawl,
  },
  /** Subhas Chandra Bose: uniform, cap and high boots, saluting. */
  bose: {
    body: 'Male_Adult_08',
    side: 58, // His elbow is far out.
    pose(p) {
      const { V, reach, palm, close } = p
      stand(p)
      hang(p, 'L')
      reach('R', V(-24, 163, 14), V(-1, -0.4, 0.3))
      palm('R', V(0.75, 0.55, -0.12), V(0.35, -0.65, 0.6))
      close('R', 0.03)
    },
    sculpt: uniform,
  },
  /** Bhuvaneshwari, the mother of Karnataka: saree, crown, a blessing and a lotus. */
  bhuvaneshwari: {
    body: 'Saree_1',
    gaps: 3, // The saree of the model is open below.
    stone: true,
    pose(p) {
      const { V, reach, palm, close } = p
      stand(p, 0)
      reach('R', V(-27, 118, 20), V(-0.8, -0.8, -0.3))
      palm('R', V(0, 1, 0.05), V(0.1, 0, 1))
      close('R', 0.05)
      reach('L', V(24, 108, 20), V(0.9, -0.7, -0.4))
      palm('L', V(0, 0.35, 1), V(-1, 0.3, 0))
      close('L', 0.8)
    },
    sculpt: goddess,
  },
  /** Swami Vivekananda: turban, long robe with a sash, arms crossed. */
  vivekananda: {
    pose(p) {
      const { V, reach, palm, close } = p
      stand(p, -5)
      reach('R', V(9, 117, 23), V(-1, -0.5, 0.1))
      palm('R', V(1, 0.3, -0.25), V(0, 0, -1))
      close('R', 0.15)
      reach('L', V(-8, 121, 28), V(1, -0.5, 0.1))
      palm('L', V(-1, 0.2, -0.35), V(0, 0, -1))
      close('L', 0.25)
    },
    sculpt: monk,
  },
}
