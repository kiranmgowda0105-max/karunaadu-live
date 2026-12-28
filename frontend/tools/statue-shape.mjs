// Step 2 of the Kempegowda statue: the clothes, turban, sword and plan, all our own design.
// The whole shape is one function: how far is a place from the surface? Below 0 is inside the bronze.
// Joining two things is then just "the smaller of two distances", so nothing can float or poke through.
// Everything is in centimetres, for a man of normal size.
import { PARTS } from './statue-pose.mjs'

const { min, max, abs, sin, cos, hypot, exp, PI, atan2, sqrt, floor } = Math
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v))
export const ease = (a, b, v) => {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export const mix = (a, b, t) => a + (b - a) * t
/** Joins two shapes with a soft seam of width k. */
export const join = (a, b, k) => {
  const h = max(k - abs(a - b), 0) / k
  return min(a, b) - h * h * k * 0.25
}
export const both = (a, b, k) => -join(-a, -b, k)
/** Reads a value from a table of [place, value] rows. */
export const along = (table, v) => {
  if (v <= table[0][0]) return table[0][1]
  for (let i = 1; i < table.length; i++) if (v <= table[i][0]) return mix(table[i - 1][1], table[i][1], ease(table[i - 1][0], table[i][0], v))
  return table.at(-1)[1]
}
const hash = (x, y) => {
  const s = sin(x * 127.1 + y * 311.7) * 43758.5453
  return s - floor(s)
}
/** Smooth random bumps from -1 to 1. */
export const noise = (x, y) => {
  const [i, j, u, v] = [floor(x), floor(y), ease(0, 1, x - floor(x)), ease(0, 1, y - floor(y))]
  return 2 * mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) - 1
}
/** Cloth folds from 0 to 1: wide round ridges with narrow valleys between them. */
export const fold = (phase) => sqrt(abs(cos(phase / 2)) + 0.02)
/** The distance to a rope through points [x, y, z, thickness]. */
export const rope = (px, py, pz, points) => {
  let best = 1e9
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const t = clamp(((px - a[0]) * dx + (py - a[1]) * dy + (pz - a[2]) * dz) / (dx * dx + dy * dy + dz * dz))
    best = min(best, hypot(px - a[0] - dx * t, py - a[1] - dy * t, pz - a[2] - dz * t) - mix(a[3], b[3], t))
  }
  return best
}
export const ball = (px, py, pz, x, y, z, rx, ry = rx, rz = rx) => (hypot((px - x) / rx, (py - y) / ry, (pz - z) / rz) - 1) * min(rx, ry, rz)
/** A smooth curve through a few points, as a rope with many short pieces. */
export const curve = (points, pieces = 6) => {
  const out = []
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, d] = [points[max(0, i - 1)], points[i], points[i + 1], points[min(points.length - 1, i + 2)]]
    for (let s = 0; s < pieces; s++) {
      const t = s / pieces
      out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)))
    }
  }
  return [...out, points.at(-1)]
}

/** The distance to one part of the body, measured once and kept in a grid. */
export class Skin {
  constructor(body, part, step, reach, ready = null) {
    const mine = body.triangles.filter((t) => part === null || t.filter((i) => body.part[i] === part).length >= 2)
    const all = mine.flat().map((i) => body.points[i])
    this.step = step
    this.reach = reach
    this.low = ['x', 'y', 'z'].map((k) => min(...all.map((p) => p[k])) - reach - step)
    this.size = ['x', 'y', 'z'].map((k, i) => Math.ceil((max(...all.map((p) => p[k])) + reach + step - this.low[i]) / step) + 1)
    const [nx, ny, nz] = this.size
    // Shared memory, so that all helpers of the build can read it.
    this.values = new Float32Array(ready ?? new SharedArrayBuffer(nx * ny * nz * 4))
    if (ready) return
    this.values.fill(reach)
    /** Which side of the skin the closest triangle says we are on. */
    this.side = new Float32Array(nx * ny * nz)
    for (const t of mine) this.add(t.map((i) => body.points[i]), t.map((i) => body.normals[i]))
  }

  add([a, b, c], [na, nb, nc]) {
    const { step, reach, low, size } = this
    const from = ['x', 'y', 'z'].map((k, i) => max(0, floor((min(a[k], b[k], c[k]) - reach - low[i]) / step)))
    const to = ['x', 'y', 'z'].map((k, i) => min(size[i] - 1, Math.ceil((max(a[k], b[k], c[k]) + reach - low[i]) / step)))
    const [ux, uy, uz, vx, vy, vz] = [b.x - a.x, b.y - a.y, b.z - a.z, c.x - a.x, c.y - a.y, c.z - a.z]
    const [uu, uv, vv] = [ux * ux + uy * uy + uz * uz, ux * vx + uy * vy + uz * vz, vx * vx + vy * vy + vz * vz]
    const area = uu * vv - uv * uv
    if (area < 1e-9) return
    for (let k = from[2]; k <= to[2]; k++) for (let j = from[1]; j <= to[1]; j++) for (let i = from[0]; i <= to[0]; i++) {
      const [x, y, z] = [low[0] + i * step - a.x, low[1] + j * step - a.y, low[2] + k * step - a.z]
      const [wu, wv] = [x * ux + y * uy + z * uz, x * vx + y * vy + z * vz]
      let s = (wu * vv - wv * uv) / area
      let t = (wv * uu - wu * uv) / area
      if (s < 0 || t < 0 || s + t > 1) {
        // Outside the triangle: the closest place is on one of its three sides.
        let best = 1e9
        const e1 = clamp(wu / uu)
        const e2 = clamp(wv / vv)
        const e3 = clamp((wv - wu + uu - uv) / (uu + vv - 2 * uv))
        for (const [p, q] of [[e1, 0], [0, e2], [1 - e3, e3]]) {
          const d = (x - p * ux - q * vx) ** 2 + (y - p * uy - q * vy) ** 2 + (z - p * uz - q * vz) ** 2
          if (d < best) [best, s, t] = [d, p, q]
        }
      }
      const [ox, oy, oz] = [x - s * ux - t * vx, y - s * uy - t * vy, z - s * uz - t * vz]
      const d = hypot(ox, oy, oz)
      const at = i + size[0] * (j + size[1] * k)
      if (d >= this.values[at]) continue
      this.values[at] = d
      const r = 1 - s - t
      this.side[at] = ox * (na.x * r + nb.x * s + nc.x * t) + oy * (na.y * r + nb.y * s + nc.y * t) + oz * (na.z * r + nb.z * s + nc.z * t)
    }
  }

  /** Makes the distance negative inside the body. Everything that can't be reached from outside is inside. */
  fillInside(wide = 1) {
    const { size: [nx, ny, nz], values, side, step } = this
    const open = new Uint8Array(values.length)
    const stack = [0]
    open[0] = 1
    while (stack.length) {
      const at = stack.pop()
      const i = at % nx
      const j = floor(at / nx) % ny
      const k = floor(at / nx / ny)
      for (const [ok, next] of [[i > 0, at - 1], [i < nx - 1, at + 1], [j > 0, at - nx], [j < ny - 1, at + nx], [k > 0, at - nx * ny], [k < nz - 1, at + nx * ny]]) {
        if (!ok || open[next] || values[next] < step * wide) continue
        // A skirt is open below. Nobody comes in that way.
        if (wide > 1 && this.low[1] + (floor(next / nx) % ny) * step < 5 && hypot(this.low[0] + (next % nx) * step, this.low[2] + floor(next / nx / ny) * step) < 24) continue
        open[next] = 1
        stack.push(next)
      }
    }
    // Close to the skin the triangles decide. Small pockets behind eyelids and lips are not outside.
    for (let at = 0; at < values.length; at++) if (open[at]) stack.push(at)
    while (stack.length) {
      const at = stack.pop()
      for (const next of [at - 1, at + 1, at - nx, at + nx, at - nx * ny, at + nx * ny]) {
        if (next < 0 || next >= values.length || open[next] || side[next] < 0 || values[next] >= step) continue
        open[next] = 1
        stack.push(next)
      }
    }
    for (let at = 0; at < values.length; at++) if (!open[at]) values[at] = -values[at]
    this.side = null
    return this
  }

  at(x, y, z) {
    const { low, step, size: [nx, ny, nz], values } = this
    const [fx, fy, fz] = [(x - low[0]) / step, (y - low[1]) / step, (z - low[2]) / step]
    if (fx < 0 || fy < 0 || fz < 0 || fx >= nx - 1 || fy >= ny - 1 || fz >= nz - 1) return this.reach
    const [i, j, k] = [floor(fx), floor(fy), floor(fz)]
    const [u, v, w] = [fx - i, fy - j, fz - k]
    const o = i + nx * (j + ny * k)
    const n = nx * ny
    const row = (q) => values[q] * (1 - u) + values[q + 1] * u
    return (row(o) * (1 - v) + row(o + nx) * v) * (1 - w) + (row(o + n) * (1 - v) + row(o + n + nx) * v) * w
  }
}

export const MIDDLE = 0.5 // The z of the line that the skirt and the sash go around.

/** How far the clothes of the model reach, for every height and direction. Our clothes stay outside of that. */
export function measureWaist(body) {
  const [HIGH, ROUND] = [170, 72]
  const table = Array.from({ length: HIGH }, () => new Float32Array(ROUND))
  for (const t of body.triangles) {
    if (t.some((i) => PARTS[body.part[i]] === 'arms' || PARTS[body.part[i]] === 'hands')) continue
    const [a, b, c] = t.map((i) => body.points[i])
    for (let s = 0; s <= 8; s++) for (let q = 0; q <= 8 - s; q++) {
      const [u, v] = [s / 8, q / 8]
      const p = a.clone().multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v)
      if (p.y < 0 || p.y >= HIGH) continue
      const k = floor(((atan2(p.x, p.z - MIDDLE) / PI + 1) / 2) * ROUND) % ROUND
      const row = table[floor(p.y)]
      row[k] = max(row[k], hypot(p.x, p.z - MIDDLE))
    }
  }
  const smooth = table.map((_, y) => Float32Array.from({ length: ROUND }, (_, k) => {
    let [sum, weight] = [0, 0]
    for (let dy = -4; dy <= 4; dy++) for (let dk = -3; dk <= 3; dk++) {
      const value = table[clamp(y + dy, 0, HIGH - 1)][(k + dk + ROUND) % ROUND]
      if (!value) continue
      const w = exp(-(dy * dy) / 8 - (dk * dk) / 4)
      sum += value * w
      weight += w
    }
    return weight ? sum / weight : 12
  }))
  return (angle, y) => {
    const [fy, fk] = [clamp(y - 0.5, 0, HIGH - 1.01), (((angle / PI + 1) / 2) * ROUND - 0.5 + ROUND) % ROUND]
    const [j, k] = [floor(fy), floor(fk)]
    const read = (a) => mix(smooth[a][k % ROUND], smooth[a][(k + 1) % ROUND], fk - k)
    return mix(read(j), read(j + 1), fy - j)
  }
}

export const HEM = 38
export const BASE = -4

/** Measures one part of the body. The last one is the whole body, and also knows what is inside. */
export const SKINS = [...PARTS, 'solid']
export function measureSkin(body, name, ready) {
  const whole = name === 'solid'
  const skin = new Skin(body, whole ? null : PARTS.indexOf(name), whole ? 0.42 : 0.6, whole || name === 'head' ? 2.5 : 5, ready)
  return whole && !ready ? skin.fillInside(body.gaps) : skin
}

/** Long cloth wound around the head. */
export function turbanRoll(x, y, z) {
  const turns = fold(((y - 170) - abs(x) * 0.42 + z * 0.12) * 2.05) * 1.15 + noise(x * 0.3, y * 0.3) * 0.2
  const roll = ball(x, y, z, 0, 178.6, -1.2, 12.1, 8.4, 13.9) - turns
  return both(roll, 171.8 + (z - 13) * 0.24 - y, 1.6)
}

/** The eyes, brows and lips, with the face looking straight ahead. */
export function makeFace() {
  const brows = [-1, 1].map((s) => curve([[s * 1.3, 170.25, 12.7, 0.36], [s * 3.2, 170.9, 12.4, 0.5], [s * 5.4, 170.3, 11.2, 0.3]]))
  const lids = [-1, 1].flatMap((s) => [
    curve([[s * 1.6, 168.1, 11.9, 0.3], [s * 2.6, 168.7, 12.2, 0.42], [s * 4, 168.8, 12, 0.42], [s * 5.4, 168.2, 10.9, 0.3]]),
    curve([[s * 1.6, 168, 11.8, 0.2], [s * 2.7, 167.4, 11.8, 0.26], [s * 4.1, 167.35, 11.6, 0.26], [s * 5.4, 168.1, 10.8, 0.2]]),
  ])
  const lip = curve([[-2.5, 161.5, 12.3, 0.4], [-1.1, 161.2, 13.2, 0.7], [0, 161.25, 13.45, 0.7], [1.1, 161.2, 13.2, 0.7], [2.5, 161.5, 12.3, 0.4]])
  /** Lips, eyelids and brows. The model's eyes and mouth are thin sheets, and bronze needs solid ones. */
  const features = ([x, y, z], d) => {
    if (z < 6 || y < 158 || y > 174) return d
    d = join(d, min(ball(abs(x), y, z, 3.45, 168.25, 10.35, 2.1, 1.55, 1.85), ball(x, y, z, 0, 162, 11.2, 3.5, 1.7, 2.05)), 0.3)
    for (const r of [...brows, ...lids, lip]) d = join(d, rope(x, y, z, r), 0.55)
    return d
  }
  /** Small hollows for the eyes, so he looks at you even though everything is bronze. */
  const eyes = ([x, y, z]) => {
    return ball(abs(x), y, z, 3.4, 168.05, 12.3, 0.48, 0.48, 0.62)
  }
  return { features, eyes }
}

/** skins: the memory of every measured part, by name. */
export function kempegowda(body, memory) {
  const skins = Object.fromEntries(SKINS.map((name) => [name, measureSkin(body, name, memory[name])]))
  const { solid } = skins
  const waist = measureWaist(body)
  const j = body.joints
  const f = body.toFace.elements

  /** The chest of the tunic, before ornaments. */
  const chest = (x, y, z) => skins.torso.at(x, y, z) - mix(1.7, 0.35, ease(143, 150, y))
  /** The front of the chest at x, y, so that ornaments lie on it. */
  const front = (x, y) => {
    let z = 34
    while (z > -10 && min(chest(x, y, z), skins.head.at(x, y, z)) > 0.05) z -= 0.1
    return z
  }
  const lay = (points, out = 0) => points.map(([x, y, r]) => [x, y, front(x, y) + out, r])

  /** A string of beads that hangs over the chest, all the same distance apart. */
  const beads = (wide, top, low, r) => {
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
  const necklaces = [...beads(8.2, 148, 138.5, 0.8), ...beads(11.5, 147, 125.5, 0.95)]
  const pendant = [0, 124, front(0, 124) + 0.4]
  const flap = curve(lay([[-2.5, 146.5, 0.62], [1, 139, 0.62], [6, 128, 0.62], [11, 117, 0.62], [14, 108, 0.62]]))
  const clasps = [-1, 1].map((s) => [s * 14.5, 140, front(s * 14.5, 140) + 0.5])
  const cord = curve(lay([[-14.5, 139.5, 0.55], [-8, 134.6, 0.55], [0, 132.8, 0.55], [8, 134.6, 0.55], [14.5, 139.5, 0.55]], 0.7))

  // The sword stands on the base, under his left palm.
  const palm = j.L_Hand.clone().lerp(j.L_Finger2, 0.72)
  const [sx, sz, top] = [palm.x, palm.z, palm.y - 4.6]
  const guard = top - 12
  const bladeAt = (y) => sx + 4.5 * sin(PI * clamp((guard - y) / guard)) * 0.8

  // The plan is rolled around a line through his right fist.
  const fist = j.R_Finger2.clone().add(j.R_Finger22).multiplyScalar(0.5)
  const [rx, ry, rz] = [fist.x, fist.y - 0.1, fist.z - 0.6]
  const [left, right] = [rx - 5.5, rx + 33]
  const [sheetLeft, sheetRight, sheetLong] = [rx + 6.5, rx + 31.5, 33]
  const sheetZ = (v) => rz + 2.1 + 1.5 * sin(v * 0.085) + 0.5 * sin(v * 0.27 + 1)

  const moustache = [-1, 1].map((s) => curve([[s * 0.35, 163.3, 14.1, 0.85], [s * 2.2, 163, 13.8, 1.35], [s * 4.4, 162, 12.6, 1.3], [s * 6.4, 162.2, 11.4, 0.98], [s * 7.9, 163.9, 10.8, 0.62], [s * 8.4, 165.8, 10.8, 0.25]]))
  const shoes = [['L', 1], ['R', -1]].map(([side, s]) => {
    const { x, z } = j[`${side}_Toe0`]
    return curve([[x + s * 0.6, 2.2, z + 4, 2.2], [x + s * 1, 2.1, z + 8.5, 1.8], [x + s * 1.2, 3.4, z + 12, 1.15], [x + s * 1.2, 5.8, z + 12.8, 0.75], [x + s * 1.1, 7, z + 11.2, 0.5]])
  })

  const arm = (side) => {
    const [a, b, c] = [j[`${side}_UpperArm`], j[`${side}_Forearm`], j[`${side}_Hand`]]
    const [ab, bc] = [b.clone().sub(a), c.clone().sub(b)]
    const [l1, l2] = [ab.length(), bc.length()]
    ab.normalize()
    bc.normalize()
    /** How far down the sleeve we are: 0 at the shoulder, 1 at the elbow, 2 at the wrist. */
    return (x, y, z) => {
      const s = clamp(((x - a.x) * ab.x + (y - a.y) * ab.y + (z - a.z) * ab.z) / l1)
      const t = ((x - b.x) * bc.x + (y - b.y) * bc.y + (z - b.z) * bc.z) / l2
      return t > 0 ? 1 + t : s
    }
  }
  const sleeve = { L: arm('L'), R: arm('R') }

  /** The turban, moustache and ear rings, with the face looking straight ahead. */
  const headwear = (px, py, pz) => {
    const x = f[0] * px + f[4] * py + f[8] * pz + f[12]
    const y = f[1] * px + f[5] * py + f[9] * pz + f[13]
    const z = f[2] * px + f[6] * py + f[10] * pz + f[14]
    let d = 1e9
    if (y > 158) {
      // The turns of the cloth cross above the forehead.
      d = turbanRoll(x, y, z)
      // The end of the cloth stands up out of the middle like a pleated crown.
      const a = atan2(x, z + 2)
      const crown = ball(x, y, z, 0, 183.5, -2.4, 8.6, 7.6, 9.6) - fold(a * 13 + (y - 183) * 0.35) * 0.95
      d = join(d, crown, 1)
      // A jewel with a feather on the front.
      const face = 13.6
      d = min(d, ball(x, y, z, 0, 178.4, face + 0.2, 2.1, 2.7, 1.1), ball(x, y, z, 0, 178.4, face + 1.1, 1.05, 1.5, 0.9))
      for (let i = 0; i < 9; i++) d = min(d, ball(x, y, z, 2.6 * sin(i * 0.698), 178.4 + 3.2 * cos(i * 0.698), face, 0.55))
      const up = clamp((y - 181) / 13)
      const wide = 2.5 * sin(PI * clamp(0.12 + up * 0.88)) ** 0.7
      const lean = face - 0.9 - 1.8 * sin(up * PI * 0.8)
      d = join(d, max(hypot(max(0, abs(x) - wide * 0.7), z - lean) - 0.65 - 0.16 * cos((y - abs(x) * 1.2) * 2.6), 180 - y, y - 194 + x * x * 0.4), 0.5)
    }
    if (y > 155 && y < 175) {
      if (z > 5) {
        for (const r of moustache) d = min(d, rope(x, y, z, r) - 0.09 * sin(y * 5 + abs(x) * 3))
      }
      d = min(d, ball(abs(x), y, z, 8.1, 162.3, 0.6, 1.0), ball(abs(x), y, z, 8.2, 160.4, 0.6, 0.7, 1.2, 0.7))
    }
    return d
  }
  const { features, eyes } = makeFace()
  const face = (x, y, z) => [f[0] * x + f[4] * y + f[8] * z + f[12], f[1] * x + f[5] * y + f[9] * z + f[13], f[2] * x + f[6] * y + f[10] * z + f[14]]

  /** How far out the skirt of the tunic hangs, without its folds. */
  const skirtSize = (angle, y) => {
    const down = clamp((103 - y) / (103 - HEM))
    const [a, b] = [mix(18, 27, down ** 0.8), mix(14.5, 23.5, down ** 0.8)]
    const shape = 1 / hypot(sin(angle) / a, cos(angle) / b)
    return max(shape, waist(angle, max(y, 55)) + 1.4)
  }

  const cloakZ = [[0, -35], [10, -34], [40, -30.5], [80, -25.5], [110, -21.5], [128, -19], [140, -14], [150, -7]]
  const cloakWide = [[8, 39], [60, 33], [100, 28], [125, 25], [140, 21], [150, 13]]

  return function distance(x, y, z) {
    const skin = solid.at(x, y, z)
    let d = skin
    const angle = atan2(x, z - MIDDLE)
    const out = hypot(x, z - MIDDLE)

    if (y > 98 && y < 156) {
      // Tunic over the chest: soft folds run from the shoulders to the sash.
      const s = x < 0 ? -1 : 1
      const pull = atan2(y - 144, abs(x) - 21)
      const depth = 0.75 * ease(146, 128, y) * ease(4, 9, abs(x) + ease(128, 108, y) * 6)
      const cloth = chest(x, y, z) - depth * fold(pull * 19 + s * 0.8 + noise(x * 0.1, y * 0.08) * 1.6)
      d = join(d, cloth, 1.2)
      if (z > 0 && y > 104) d = join(d, rope(x, y, z, flap), 0.5)
    }
    if (y > 88 && y < 156) {
      const side = x > 0 ? 'L' : 'R'
      const t = sleeve[side](x, y, z)
      if (abs(x) > 17) {
        // Sleeves: wrinkles gather at the elbow and above the wrist.
        const gather = 0.25 + 0.75 * exp(-(((t - 1.02) / 0.24) ** 2)) + 0.75 * ease(1.45, 1.85, t)
        const wave = fold(t * 34 + noise(x * 0.16 + 9, z * 0.16) * 2.6 + y * 0.12)
        const cut = (t - 1.93) * 26
        d = join(d, both(skins.arms.at(x, y, z) - 1.15 - gather * wave * 0.95, cut, 0.8), 1.4)
        // A plain bangle on each wrist.
        if (t > 1.9 && t < 2.1) d = min(d, max(min(skins.arms.at(x, y, z), skins.hands.at(x, y, z)) - 1.15, abs(t - 1.985) * 26 - 0.95))
      }
    }
    if (y > HEM - 4 && y < 106) {
      const down = clamp((103 - y) / (103 - HEM))
      const size = skirtSize(angle, y)
      // Pleats start small under the sash and open towards the hem.
      const phase = angle * 21 + noise(angle * 2.2, 3.7 + y * 0.012) * 2.4
      const deep = mix(0.5, 3.1, down) * (0.72 + 0.28 * noise(angle * 3.3, 11.2))
      const pleats = (fold(phase) - 0.75) * deep
      const band = 0.4 * ease(HEM + 6, HEM + 5.4, y) - 0.3 * ease(0.5, 0.2, abs(y - HEM - 7.2))
      const edge = 0.55 * ease(0.075, 0.06, abs(angle - 0.42 - down * 0.05))
      const surface = size + pleats + max(band, edge)
      const slope = 0.86
      const hem = HEM + 0.9 * sin(angle * 3 + 1) - y
      let skirt = max((out - surface) * slope, hem, y - 105)
      // Hollow inside, because people look up at it.
      const hollow = max((out - surface + 1.9) * slope, y - HEM - 26)
      skirt = max(skirt, -hollow)
      d = join(d, skirt, 0.8)
    }
    if (y > 92 && y < 114) {
      // The sash: a long cloth wound a few times around the waist.
      const middle = 102.5 + 1.6 * sin(angle + 0.6)
      const size = max(waist(angle, y), skirtSize(angle, 101)) + 1.1
      const turns = fold((y - middle + 1.4 * sin(angle * 2)) * 2.15 + noise(angle * 2, y * 0.2) * 0.8) * 0.95
      const sash = both((out - size - turns) * 0.9, abs(y - middle) - 5.6, 2.2)
      d = min(d, sash)
    }
    if (y > 54 && y < 108 && z > 4 && x > -3 && x < 22) {
      // Its knot, and the two ends that hang in front.
      const knot = 0.37
      const size = skirtSize(angle, min(y, 100)) + 1
      const [kx, kz] = [sin(knot) * (size + 1.6), cos(knot) * (size + 1.6) + MIDDLE]
      d = min(d, ball(x, y, z, kx, 101, kz, 3.1, 3.5, 2.6) - 0.35 * fold((x + y) * 2))
      for (const [turn, low, wide] of [[0.27, 60, 0.13], [0.52, 68, 0.11]]) {
        const mid = turn + 0.02 * sin(y * 0.12 + turn * 9)
        const w = wide * mix(0.6, 1.15, clamp((100 - y) / 35))
        const across = (angle - mid) / w
        const ripple = fold(across * 7 + sin(y * 0.09)) * 1.15
        const end = low + 1.2 * abs(sin(across * 6)) - y
        const tail = max(abs(out - size - 1.1 - ripple * 0.7) - 0.75, (abs(across) - 1) * w * size, end, y - 101)
        d = min(d, tail * 0.85)
      }
    }
    if (y > 6 && y < 60) {
      // Loose trousers, gathered above the ankles.
      const gather = ease(34, 14, y)
      const wave = fold(y * 1.55 + noise(x * 0.18, z * 0.18 + y * 0.05) * 3)
      d = join(d, both(skins.legs.at(x, y, z) - 0.5 - (0.35 + gather * 0.85) * wave, 11.5 - y, 1), 0.8)
    }
    if (y < 14) {
      // Leather shoes with a curled toe.
      d = join(d, both(skins.feet.at(x, y, z) - 0.55, y - 9.5 - (z < 2 ? 1 : 0), 0.8), 0.6)
      for (const toe of shoes) d = join(d, rope(x, y, z, toe), 1.3)
    }
    if (y > 155 && y < 178 && z > 3) d = features(face(x, y, z), d)
    if (y > 155) d = min(d, headwear(x, y, z))
    if (y > 160 && z > 5) d = both(d, -eyes(face(x, y, z)), 0.12)

    if (z < 9 && y > 6 && y < 158) {
      // The cloak falls from the shoulders. Its folds fan out towards the ground.
      const wide = along(cloakWide, y)
      const u = x / wide
      const free = ease(146, 95, y)
      const phase = u * 25 + noise(u * 2.6, y * 0.011 + 5) * 2.8
      const swing = (fold(phase) - 0.7) * mix(0.9, 6.2, free) * (0.75 + 0.25 * noise(u * 4 + 7, 2)) * ease(1, 0.8, abs(u))
      const swag = 0.9 * fold((y + 0.022 * x * x) * 0.62 + noise(x * 0.07, y * 0.07)) * ease(100, 118, y) * ease(146, 138, y)
      const wrap = 11 * max(0, abs(u) - 0.35) ** 2
      const depth = along(cloakZ, y) + wrap - swing - swag
      const bottom = 9 + 1.6 * sin(u * 7 + 1) - y
      const border = 0.35 * ease(16.5, 16, y - 1.6 * sin(u * 7 + 1))
      const sheet = max((abs(z - depth) - 1.1 - border) * 0.62, (abs(u) - 1) * wide * 0.8, bottom, y - 151)
      // Over the shoulders it lies on the tunic.
      const reachDown = 133 + 0.016 * (abs(x) - 8) ** 2 - y
      const opening = z - mix(4.5, 6.5, ease(150, 140, y))
      const inner = 8.8 - ease(150, 141, y) * 9 - hypot(x, z + 1)
      const over = min(skins.torso.at(x, y, z), skins.arms.at(x, y, z)) - 2.1 - 0.95 * fold(abs(x) * 0.95 + z * 0.3 + y * 0.16)
      const mantle = both(both(over, both(reachDown, opening, 6), 2), max(inner, hypot(x, (y - 131) * 0.9) - 27, y - 152), 2)
      d = min(d, join(sheet, mantle, 3))
    }
    if (y > 116 && y < 152 && z > 0) {
      for (const [bx, by, bz, r] of necklaces) if (abs(x - bx) < 3 && abs(y - by) < 3) d = min(d, ball(x, y, z, bx, by, bz, r))
      d = min(d, ball(x, y, z, ...pendant, 2.1, 2.5, 1.1), ball(x, y, z, pendant[0], pendant[1], pendant[2] + 0.9, 0.95))
      for (const [cx, cy, cz] of clasps) d = min(d, ball(x, y, z, cx, cy, cz, 2.5, 2.5, 1.3), ball(x, y, z, cx, cy, cz + 0.9, 1.1))
      d = min(d, rope(x, y, z, cord) - 0.12 * sin((x + y) * 4))
    }

    if (x > 24 && y < 104 && z > 0) {
      // Handle, guard and curved sheath.
      const r = hypot(x - sx, z - sz)
      const grip = max(r - 1.45 - 0.2 * cos(y * 3.4), guard - y, y - top)
      const pommel = min(ball(x, y, z, sx, top - 0.6, sz, 3.4, 1.5, 3.4), ball(x, y, z, sx, top + 0.9, sz, 1.7))
      const cross = min(rope(x, y, z, [[sx - 6.4, guard, sz, 1.25], [sx, guard + 0.4, sz, 1.5], [sx + 6.4, guard, sz, 1.25]]), ball(abs(x - sx), y, z, 6.6, guard, sz, 1.6))
      d = min(d, grip, pommel, cross)
      if (y < guard + 1) {
        const w = mix(2.2, 3.1, clamp(y / 20))
        const mid = bladeAt(y)
        const flat = (hypot((x - mid) / w, (z - sz) / 1.55) - 1) * 1.55
        const ring = [guard - 3, guard - 17, 30, 5].some((at) => abs(y - at) < 1.3) ? 0.55 : 0
        d = min(d, max(flat - ring, y - guard, -1.5 - y) * 0.9)
      }
    }
    if (x > left - 4 && x < right + 4 && y > ry - 44 && y < ry + 6 && z > rz - 8) {
      // The plan of the new town. The roll goes through his fist.
      const [oy, oz] = [y - ry, z - rz]
      const r = hypot(oy, oz)
      const layers = 0.35 * ease(1.3, 0.2, min(x - left, right - x)) * sin(r * 5.2 + atan2(oy, oz))
      d = min(d, max(r - (x > sheetLeft - 1.5 ? 2.5 : 1.75), left - x, x - right) + max(0, layers) * 0.6)
      const v = -oy
      const edge = 0.35 * noise(y * 0.35, 3)
      const box = max(sheetLeft + edge - x, x - sheetRight - edge, -v, v - sheetLong)
      const zs = sheetZ(v)
      if (box < 3) {
        // Old Bengaluru: a wall with four gates and towers, two main streets that cross, lanes and a lake.
        const [a, b] = [x - (sheetLeft + sheetRight) / 2, v - 15.8]
        const wall = ((abs(a) / 8.8) ** 3 + (abs(b) / 9.6) ** 3) ** (1 / 3)
        const within = wall * 9 - 8.6
        const lane = (from, to, off, up) => max(abs((up ? a : b) - off) - 0.24, from - (up ? b : a), (up ? b : a) - to)
        const gate = (gx, gy) => max(abs(a - gx), abs(b - gy)) - 1.15
        const lines = min(
          abs(wall - 1) * 9 - 0.45,
          max(abs(a + 0.35 * sin(b * 0.4)) - 0.5, within), max(abs(b - 0.6 - 0.3 * sin(a * 0.5)) - 0.5, within),
          lane(-7.5, 0, -4.4), lane(0, 6.5, -5.6), lane(0, 7.8, 4.6), lane(-6.5, 0, 6), lane(-8, 0.5, -4.6, true), lane(0.5, 8, -3.6, true), lane(-5.6, 0.5, 4.3, true), lane(0.5, 4.6, 5.2, true),
          gate(0, -9.6), gate(0, 9.6), gate(-8.8, 0.6), gate(8.8, 0.6),
          abs(hypot((a - 7.6) / 1.5, b - 13) - 2) - 0.35, max(abs(b - 13) - 0.3, abs(a + 5) - 5), max(abs(b - 14.6) - 0.3, abs(a + 6) - 4),
        )
        const raised = 0.5 * ease(0.15, -0.15, lines)
        d = min(d, max(abs(z - zs) - 0.5 - (z > zs ? raised : 0), box) * 0.9)
      }
      // The lower end curls up again.
      const [cy, cz] = [y - (ry - sheetLong), z - sheetZ(sheetLong) - 1.1]
      d = min(d, max(hypot(cy, cz) - 1.6, sheetLeft - x, x - sheetRight))
    }
    if (y < 1) {
      // Everything stands on one thin plate, so the feet are really on the ground.
      const plate = hypot(max(0, abs(x) - 30), max(0, abs(z + 1) - 22)) - 14
      d = min(d, both(plate, max(y, BASE - y), 0.8))
    }
    return d
  }
}
