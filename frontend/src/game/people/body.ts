import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Look } from './looks.ts'

// One body is one skinned mesh: all clothes and the face in a single shape, bent by 11 bones.
// So a person costs one draw call, and people with the same look share the same shape.

export const HIPS = 0, CHEST = 1, HEAD = 2, THIGHS = [3, 5], SHINS = [4, 6], ARMS = [7, 9], FOREARMS = [8, 10]
/** Where each bone turns, on a person of 1.72 metres, and which bone carries it. */
const JOINTS: [number, number, number, number][] = [
  [0, 0.92, 0, -1], [0, 1, 0, HIPS], [0, 1.47, 0, CHEST],
  [-0.092, 0.88, 0, HIPS], [-0.092, 0.48, 0, 3], [0.092, 0.88, 0, HIPS], [0.092, 0.48, 0, 5],
  [-0.19, 1.37, 0, CHEST], [-0.203, 1.12, 0, 7], [0.19, 1.37, 0, CHEST], [0.203, 1.12, 0, 9],
]

export const CLOTH = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, envMapIntensity: 0.45 })

/** Which bones move a point, and how much: [bone, share, bone, share, ...] */
type Weigh = number | ((x: number, y: number, z: number) => number[])
type Tilt = { rx?: number; ry?: number; rz?: number; sx?: number; sy?: number; sz?: number }

const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

class BodyBuilder {
  private readonly parts: THREE.BufferGeometry[] = []

  add(shape: THREE.BufferGeometry, x: number, y: number, z: number, color: number, weigh: Weigh, { rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 }: Tilt = {}) {
    const part = shape.index ? shape.toNonIndexed() : shape
    part.deleteAttribute('uv')
    part.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)))
    const place = part.getAttribute('position')
    const { r, g, b } = new THREE.Color(color)
    const colors = new Float32Array(place.count * 3)
    const bones = new Uint8Array(place.count * 4)
    const shares = new Float32Array(place.count * 4)
    for (let i = 0; i < place.count; i++) {
      colors.set([r, g, b], i * 3)
      const list = typeof weigh === 'number' ? [weigh, 1] : weigh(place.getX(i), place.getY(i), place.getZ(i))
      for (let k = 0; k < list.length; k += 2) {
        bones[i * 4 + k / 2] = list[k]
        shares[i * 4 + k / 2] = list[k + 1]
      }
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    part.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4))
    part.setAttribute('skinWeight', new THREE.BufferAttribute(shares, 4))
    this.parts.push(part)
    return this
  }

  /** A smooth round shape from a list of [radius, height], squashed from front to back. */
  turned(profile: [number, number][], x: number, z: number, color: number, weigh: Weigh, deep = 1, sides = 14) {
    return this.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides), x, 0, z, color, weigh, { sz: deep })
  }

  ball(x: number, y: number, z: number, r: number, color: number, weigh: Weigh, tilt: Tilt = {}) {
    return this.add(new THREE.SphereGeometry(r, 12, 9), x, y, z, color, weigh, tilt)
  }

  block(x: number, y: number, z: number, w: number, h: number, d: number, color: number, weigh: Weigh, r = 0.02, tilt: Tilt = {}) {
    return this.add(new RoundedBoxGeometry(w, h, d, 1, r), x, y, z, color, weigh, tilt)
  }

  join() {
    const joined = mergeGeometries(this.parts)
    this.parts.forEach((part) => part.dispose())
    return joined
  }
}

const dark = (color: number, by = 0.78) => new THREE.Color(color).multiplyScalar(by).getHex()

function shapeOf(look: Look) {
  const b = new BodyBuilder()
  const { skin, top, topColor, trim, bottom, bottomColor, female = false, extras = [] } = look
  const has = (extra: NonNullable<Look['extras']>[number]) => extras.includes(extra)
  const trunk: Weigh = (_x, y) => {
    const up = smooth(0.94, 1.1, y)
    return [HIPS, 1 - up, CHEST, up]
  }
  const leg = (side: 0 | 1): Weigh => (_x, y) => {
    const low = 1 - smooth(0.41, 0.55, y)
    const hip = smooth(0.84, 0.96, y)
    return [THIGHS[side], (1 - low) * (1 - hip), SHINS[side], low, HIPS, (1 - low) * hip]
  }
  /** Cloth around both legs follows each leg a little. */
  const drape: Weigh = (x, y) => {
    const right = smooth(-0.13, 0.13, x)
    const down = 1 - smooth(0.45, 0.92, y)
    const low = 1 - smooth(0.2, 0.55, y)
    const hold = 1 - down * 0.72
    return [HIPS, hold, right > 0.5 ? THIGHS[1] : THIGHS[0], (1 - hold) * Math.max(right, 1 - right) * (1 - low * 0.35), right > 0.5 ? THIGHS[0] : THIGHS[1], (1 - hold) * Math.min(right, 1 - right) * (1 - low * 0.35), right > 0.5 ? SHINS[1] : SHINS[0], (1 - hold) * low * 0.35]
  }

  // --- Legs and shoes
  const long = bottom === 'saree' || bottom === 'veshti'
  const cloth = bottom === 'jeans' || bottom === 'trousers' || bottom === 'leggings'
  const slim = bottom === 'leggings' || female ? 0.88 : 1
  for (const side of [0, 1] as const) {
    const x = side ? 0.092 : -0.092
    const legColor = cloth ? bottomColor : skin
    b.turned([[0.052, 0.09], [0.06 * slim, 0.16], ...(long ? [] : [[0.07 * slim, 0.32], [0.068 * slim, 0.46], [0.086 * slim, 0.64], [0.09, 0.8], [0.07, 0.93]] as [number, number][])], x, 0.005, legColor, leg(side), 1.05, 12)
    if (cloth && bottom !== 'leggings') b.turned([[0.063, 0.075], [0.072, 0.08], [0.071, 0.13]], x, 0.005, dark(bottomColor, bottom === 'jeans' ? 1.35 : 0.8), SHINS[side], 1.1, 12)
    // Shoes with a sole.
    b.block(x, 0.055, -0.045, 0.1, 0.085, 0.25, look.shoes, SHINS[side], 0.04)
    b.block(x, 0.018, -0.045, 0.106, 0.034, 0.262, dark(look.shoes, 0.55), SHINS[side], 0.016)
  }

  // --- Trunk
  const [hip, waist, chest, shoulder] = female ? [0.172, 0.126, 0.158, 0.15] : [0.158, 0.15, 0.182, 0.176]
  const trunkShape: [number, number][] = [[hip * 0.97, 0.86], [hip, 0.94], [waist, 1.07], [(waist + chest) / 2, 1.16], [chest, 1.27], [shoulder, 1.37], [shoulder * 0.72, 1.425], [0.062, 1.455]]
  const deep = female ? 0.7 : 0.66
  if (top === 'blouse') {
    b.turned(trunkShape.slice(0, 5), 0, 0, skin, trunk, deep, 18)
    b.turned([[(waist + chest) / 2 + 0.006, 1.17], [chest + 0.006, 1.27], [shoulder + 0.004, 1.37], [shoulder * 0.74, 1.425], [0.08, 1.44]], 0, 0, topColor, trunk, deep, 18)
  } else {
    b.turned(trunkShape, 0, 0, top === 'jacket' ? trim : topColor, trunk, deep, 18)
    // The hem hangs a little outside the trousers.
    if (top !== 'kurta') b.turned([[hip + 0.034, 0.835], [hip + 0.03, 0.92], [waist + 0.012, 1.07]], 0, 0, top === 'jacket' ? topColor : dark(topColor, 0.96), HIPS, deep + 0.05, 18)
  }
  if (female) b.ball(0, 1.258, -0.052, 0.112, top === 'jacket' ? trim : topColor, CHEST, { sx: 1.12, sy: 0.72, sz: 0.78 })

  // --- What is worn on top
  if (top === 'shirt') {
    b.block(0, 1.14, -deep * chest - 0.002, 0.028, 0.44, 0.02, dark(topColor, 0.9), trunk, 0.008, { rx: 0.05 })
    for (let i = 0; i < 4; i++) b.ball(0, 1.02 + i * 0.09, -deep * chest - 0.012 + (3 - i) * 0.004, 0.007, 0xf6f1e4, trunk)
    b.block(0.075, 1.27, -deep * chest + 0.012, 0.07, 0.075, 0.016, dark(topColor, 0.92), CHEST, 0.006, { ry: -0.35 })
  }
  if (top === 'shirt' || top === 'jacket') for (const s of [-1, 1]) b.block(s * 0.045, 1.44, -0.058, 0.07, 0.035, 0.05, top === 'jacket' ? topColor : trim, CHEST, 0.012, { rz: s * 0.55, ry: s * 0.5 })
  if (top === 'tee') b.add(new THREE.TorusGeometry(0.068, 0.012, 6, 16), 0, 1.442, -0.004, trim, CHEST, { rx: Math.PI / 2 })
  if (top === 'jacket') {
    // Two open halves, so the shirt below shows.
    const half = (from: number) => new THREE.LatheGeometry([[hip + 0.036, 0.86], [waist + 0.03, 1.07], [chest + 0.016, 1.27], [shoulder + 0.014, 1.37], [shoulder * 0.74, 1.432]].map(([r, y]) => new THREE.Vector2(r, y)), 14, from, Math.PI * 1.62)
    b.add(half(Math.PI * 1.19), 0, 0, 0, topColor, trunk, { sz: deep + 0.03 })
    b.turned([[hip + 0.04, 0.84], [hip + 0.042, 0.88], [hip + 0.034, 0.9]], 0, 0, dark(topColor, 0.75), trunk, deep + 0.03, 16)
  }
  if (top === 'kurta') {
    b.turned([[hip + 0.055, 0.52], [hip + 0.035, 0.7], [hip + 0.01, 0.92], [waist + 0.006, 1.06]], 0, 0, topColor, drape, 0.78, 18)
    b.turned([[hip + 0.058, 0.505], [hip + 0.058, 0.54]], 0, 0, trim, drape, 0.78, 18)
    b.block(0, 1.3, -deep * chest - 0.004, 0.045, 0.2, 0.016, trim, CHEST, 0.007, { rx: -0.05 })
    b.add(new THREE.TorusGeometry(0.064, 0.011, 6, 16), 0, 1.45, 0, trim, CHEST, { rx: Math.PI / 2 })
  }
  if (bottom === 'jeans' || bottom === 'trousers') b.turned([[hip + 0.003, 0.9], [hip + 0.005, 0.94]], 0, 0, 0x2a201c, HIPS, deep, 16)
  if (bottom === 'saree') {
    b.turned([[0.2, 0.06], [0.185, 0.25], [0.172, 0.55], [0.182, 0.8], [0.172, 0.95], [0.142, 1.04]], 0, 0, bottomColor, drape, 0.82, 20)
    b.turned([[0.204, 0.055], [0.2, 0.14]], 0, 0, trim, drape, 0.82, 20)
    for (let i = -2; i <= 2; i++) b.block(i * 0.022, 0.5, -0.15, 0.014, 0.86, 0.022, dark(bottomColor, i % 2 ? 0.8 : 0.92), drape, 0.006)
    // The loose end goes over the left shoulder and hangs behind.
    b.add(new THREE.TorusGeometry(0.2, 0.045, 7, 26), 0.005, 1.2, 0, bottomColor, trunk, { rx: Math.PI / 2, ry: 0.78, sy: 0.74, sz: 1.5 })
    b.block(-0.1, 1.08, 0.135, 0.17, 0.62, 0.022, bottomColor, trunk, 0.01, { rx: -0.05 })
    b.block(-0.1, 0.79, 0.15, 0.17, 0.05, 0.026, trim, trunk, 0.01)
  }
  if (bottom === 'veshti') {
    b.turned([[0.186, 0.08], [0.178, 0.4], [0.18, 0.78], [0.168, 0.95], [0.152, 1]], 0, 0, bottomColor, drape, 0.8, 18)
    b.turned([[0.189, 0.075], [0.188, 0.115]], 0, 0, trim, drape, 0.8, 18)
    b.block(0.05, 0.5, -0.152, 0.02, 0.84, 0.014, trim, drape, 0.006)
  }
  if (bottom === 'skirt') b.turned([[0.23, 0.44], [0.2, 0.65], [0.168, 0.92], [0.142, 1.01]], 0, 0, bottomColor, drape, 0.84, 18)

  // --- Arms and hands
  const sleeve = top === 'tee' || top === 'blouse' || (top === 'shirt' && !has('tie') && look.shoes !== 0x3a241a) ? 'short' : 'long'
  for (const side of [0, 1] as const) {
    const s = side ? 1 : -1
    const arm: Weigh = (_x, y) => {
      const low = 1 - smooth(1.06, 1.18, y)
      return [ARMS[side], 1 - low, FOREARMS[side], low]
    }
    const thin = female ? 0.84 : 1
    const cuff = sleeve === 'short' ? (top === 'blouse' ? 1.27 : 1.2) : 0.9
    const wide = 0.012
    // Skin only below the sleeve, so it never shows through.
    const bare: [number, number][] = [[0.027, 0.87], [0.034 * thin, 0.95], [0.041 * thin, 1.08], [0.043 * thin, 1.14], [0.046 * thin, 1.24], [0.047 * thin, 1.31]]
    b.turned(bare.filter(([, y]) => y < Math.max(0.96, cuff + 0.06)), s * 0.203, 0, skin, arm, 1, 10)
    b.turned([[(sleeve === 'short' ? 0.05 : 0.036) * thin + wide, cuff], [0.046 * thin + wide, Math.max(cuff + 0.02, 1.1)], [0.05 * thin + wide, 1.29], [0.05 * thin + wide * 0.8, 1.36], [0.034, 1.402], [0.004, 1.416]], s * 0.201, 0, topColor, arm, 1, 12)
    if (sleeve === 'long') b.turned([[0.047, 0.895], [0.049, 0.93]], s * 0.203, 0, top === 'shirt' ? trim : dark(topColor, 0.8), FOREARMS[side], 1, 12)
    // Shoulder, palm, fingers and thumb.
    b.ball(s * 0.18, 1.372, 0, 0.06 * thin, topColor, (_x) => [CHEST, 0.45, ARMS[side], 0.55], { sy: 0.85 })
    b.block(s * 0.205, 0.835, -0.004, 0.034, 0.085, 0.07, skin, FOREARMS[side], 0.015)
    b.block(s * 0.203, 0.775, -0.006, 0.03, 0.07, 0.062, skin, FOREARMS[side], 0.014)
    b.block(s * 0.19, 0.82, -0.045, 0.024, 0.06, 0.024, skin, FOREARMS[side], 0.01, { rx: 0.4 })
    if (female && top === 'blouse') b.add(new THREE.TorusGeometry(0.034, 0.006, 5, 12), s * 0.203, 0.9, 0, 0xf2c14e, FOREARMS[side], { rx: Math.PI / 2 })
  }

  head(b, look)

  // --- Things people carry or wear
  if (has('backpack')) {
    b.block(0, 1.2, 0.175, 0.27, 0.38, 0.15, 0x8c3b4e, CHEST, 0.05)
    b.block(0, 1.12, 0.255, 0.2, 0.17, 0.05, 0x6e2c3c, CHEST, 0.02)
    for (const s of [-1, 1]) b.block(s * 0.105, 1.29, -0.095, 0.035, 0.28, 0.018, 0x6e2c3c, CHEST, 0.008, { rz: s * 0.08, rx: -0.12 })
  }
  if (has('sling')) {
    for (const front of [-1, 1]) b.block(0.035, 1.195, front * (deep * chest + 0.012), 0.032, 0.56, 0.012, 0x4a2f22, trunk, 0.005, { rz: 0.56 })
    b.block(-0.118, 1.425, 0, 0.034, 0.014, 0.2, 0x4a2f22, CHEST, 0.005, { rz: 0.3 })
    b.block(0.2, 0.92, 0.04, 0.07, 0.2, 0.26, 0x6b4430, HIPS, 0.03)
  }
  if (has('dupatta')) {
    for (const s of [-1, 1]) {
      b.block(s * 0.085, 1.2, -deep * chest - 0.018, 0.075, 0.42, 0.018, trim, trunk, 0.008, { rz: s * -0.05 })
      b.block(s * 0.1, 1.15, deep * chest + 0.012, 0.09, 0.5, 0.018, trim, trunk, 0.008)
    }
    b.add(new THREE.TorusGeometry(0.1, 0.03, 6, 14, Math.PI), 0, 1.415, 0, trim, CHEST, { sx: 1.05, sy: 0.3, sz: 1.6 })
  }
  if (has('apron')) {
    b.block(0, 1.1, -deep * chest - 0.012, 0.24, 0.42, 0.016, trim, trunk, 0.007)
    b.turned([[hip + 0.03, 0.62], [hip + 0.02, 0.96]], 0, -0.01, trim, drape, 0.76, 16)
  }
  if (has('tie')) b.block(0, 1.26, -deep * chest - 0.014, 0.045, 0.32, 0.014, trim, CHEST, 0.006, { rx: -0.03 })
  if (has('towel')) {
    b.block(-0.13, 1.29, -0.115, 0.075, 0.3, 0.018, trim, CHEST, 0.008)
    b.block(-0.13, 1.42, 0, 0.08, 0.03, 0.2, trim, CHEST, 0.012)
    b.block(-0.13, 1.24, 0.125, 0.075, 0.38, 0.018, trim, CHEST, 0.008)
  }
  const geometry = b.join()
  geometry.computeBoundingSphere()
  return { geometry, long }
}

function head(b: BodyBuilder, look: Look) {
  const { skin, hair, hairStyle, female = false, face, extras = [] } = look
  const lip = new THREE.Color(skin).lerp(new THREE.Color(0xa83c44), female ? 0.6 : 0.35).getHex()
  b.turned([[0.052, 1.42], [0.046, 1.47], [0.05, 1.52]], 0, 0.008, skin, HEAD, 1, 12)
  // Skull, cheeks and chin make one egg shape.
  b.add(new THREE.SphereGeometry(0.112, 20, 16), 0, 1.635, 0, skin, HEAD, { sy: 1.12, sz: 1.05 })
  b.add(new THREE.SphereGeometry(0.084, 16, 12), 0, 1.572, -0.022, skin, HEAD, { sx: female ? 0.92 : 1.02, sy: 0.92 })
  for (const s of [-1, 1]) {
    b.ball(s * 0.112, 1.615, 0.01, 0.024, skin, HEAD, { sx: 0.5, sy: 1.2 })
    b.ball(s * 0.041, 1.632, -0.101, 0.0205, 0xfaf6f0, HEAD, { sy: 0.78, sz: 0.55 })
    b.ball(s * 0.04, 1.631, -0.1095, 0.0115, 0x2a1810, HEAD, { sz: 0.5 })
    b.ball(s * 0.037, 1.635, -0.1145, 0.0032, 0xffffff, HEAD)
    b.block(s * 0.042, 1.664, -0.106, female ? 0.036 : 0.042, female ? 0.006 : 0.01, 0.012, dark(hair, 0.9), HEAD, 0.003, { rz: s * 0.03, ry: s * -0.35 })
    if (female) b.block(s * 0.042, 1.6485, -0.112, 0.04, 0.004, 0.008, 0x1d1718, HEAD, 0.002, { ry: s * -0.35 })
  }
  b.ball(0, 1.605, -0.118, 0.0165, dark(skin, 0.94), HEAD, { sy: 1.25 })
  // A gentle smile: three small pieces.
  b.add(new THREE.TorusGeometry(0.034, 0.0042, 5, 12, 1.7), 0, 1.588, -0.103, lip, HEAD, { rz: -Math.PI / 2 - 0.85, rx: 0.12 })
  if (face === 'moustache' || face === 'beard') for (const s of [-1, 1]) b.block(s * 0.016, 1.577, -0.108, 0.036, 0.011, 0.012, hair, HEAD, 0.005, { rz: s * -0.22, ry: s * -0.3 })
  if (face === 'beard') b.add(new THREE.SphereGeometry(0.0885, 16, 10, 0, Math.PI * 2, 1.75, 1.4), 0, 1.572, -0.02, hair, HEAD, { sy: 0.95 })
  if (face === 'bindi') b.ball(0, 1.672, -0.1165, 0.006, 0xc21f3a, HEAD, { sz: 0.5 })
  if (extras.includes('glasses')) {
    for (const s of [-1, 1]) {
      b.add(new THREE.TorusGeometry(0.026, 0.0035, 5, 16), s * 0.041, 1.63, -0.122, 0x20181a, HEAD, { ry: s * -0.12 })
      b.block(s * 0.092, 1.634, -0.066, 0.006, 0.006, 0.12, 0x20181a, HEAD, 0.002)
    }
    b.block(0, 1.634, -0.126, 0.03, 0.005, 0.005, 0x20181a, HEAD, 0.002)
  }

  // --- Hair: a cap that sits high on the forehead and low at the neck
  const cap = (r: number, open: number, tilt: number, deep = 1.06) => b.add(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, open), 0, 1.638, 0.008, hair, HEAD, { rx: tilt, sy: 1.12, sz: deep })
  if (hairStyle === 'thin') {
    b.add(new THREE.SphereGeometry(0.117, 18, 8, 0, Math.PI * 2, 1.15, 0.75), 0, 1.632, 0.012, hair, HEAD, { rx: 0.35, sy: 1.08, sz: 1.04 })
  } else {
    cap(0.1215, 1.5, 0.42)
    b.ball(0, 1.6, 0.045, 0.1, hair, HEAD, { sy: 1.05, sz: 0.85 })
  }
  if (hairStyle === 'side') {
    b.ball(0.022, 1.727, -0.052, 0.082, hair, HEAD, { sy: 0.5, rz: -0.3 })
    b.ball(-0.06, 1.72, -0.04, 0.052, hair, HEAD, { sy: 0.55, rz: 0.5 })
  }
  if (hairStyle === 'short') b.ball(0, 1.722, -0.035, 0.08, hair, HEAD, { sy: 0.55, sx: 1.12 })
  if (hairStyle === 'curly') {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4
      const up = 0.35 + 0.65 * (i / 16)
      const out = Math.sqrt(1 - up * up) * 0.115
      b.ball(Math.cos(a) * out, 1.645 + up * 0.118, 0.012 + Math.sin(a) * out, 0.042, hair, HEAD)
    }
  }
  if (hairStyle === 'long' || hairStyle === 'plait' || hairStyle === 'bun') {
    // A middle parting: two smooth halves over the forehead.
    for (const s of [-1, 1]) b.ball(s * 0.058, 1.715, -0.052, 0.062, hair, HEAD, { sx: 1.05, sy: 0.62, sz: 1, rz: s * -0.5 })
  }
  if (hairStyle === 'long') {
    b.block(0, 1.47, 0.09, 0.2, 0.34, 0.075, hair, HEAD, 0.036, { rx: 0.06 })
    for (const s of [-1, 1]) b.block(s * 0.1, 1.55, 0.03, 0.045, 0.24, 0.1, hair, HEAD, 0.022)
  }
  if (hairStyle === 'bun') b.ball(0, 1.655, 0.142, 0.06, hair, HEAD, { sz: 0.85 })
  if (hairStyle === 'plait') for (let i = 0; i < 7; i++) b.ball(0, 1.53 - i * 0.062, 0.125 + Math.min(i, 2) * 0.012, 0.036 - i * 0.0022, hair, i < 1 ? HEAD : CHEST, { sy: 1.15 })
  if (hairStyle === 'cap') b.block(0, 1.7, -0.13, 0.15, 0.018, 0.1, look.trim, HEAD, 0.008)
  if (extras.includes('jasmine')) {
    const [y, z] = hairStyle === 'bun' ? [1.655, 0.155] : [1.545, 0.115]
    for (let i = 0; i < 9; i++) b.ball(Math.cos((i / 9) * 6.28) * 0.058, y + Math.sin((i / 9) * 6.28) * 0.034, z + 0.012, 0.0155, 0xfffaf0, HEAD)
  }
}

const shapes = new Map<Look, ReturnType<typeof shapeOf>>()

/** Makes a body with its own bones. The shape is made only once for each look. */
export function makeBody(look: Look) {
  let shape = shapes.get(look)
  if (!shape) {
    shape = shapeOf(look)
    shapes.set(look, shape)
  }
  const bones = JOINTS.map(() => new THREE.Bone())
  JOINTS.forEach(([x, y, z, parent], i) => {
    const [px, py, pz] = parent < 0 ? [0, 0, 0] : JOINTS[parent]
    bones[i].position.set(x - px, y - py, z - pz)
    if (parent >= 0) bones[parent].add(bones[i])
  })
  const mesh = new THREE.SkinnedMesh(shape.geometry, CLOTH)
  mesh.add(bones[0])
  mesh.updateMatrixWorld(true)
  mesh.bind(new THREE.Skeleton(bones))
  mesh.castShadow = mesh.receiveShadow = true
  // Moving arms stay close to the body, so one fixed ball around it is enough.
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3)
  const { height = 1, wide = 1 } = look
  mesh.scale.set(height * wide, height, height * wide)
  return { mesh, bones, long: shape.long }
}

/** The shapes stay for the whole visit, so a new game after changing the quality is quick. */
export const isBodyShape = (geometry: THREE.BufferGeometry) => [...shapes.values()].some((shape) => shape.geometry === geometry)
