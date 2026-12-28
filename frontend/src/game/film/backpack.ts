import * as THREE from 'three'

/**
 * A canvas rucksack for someone who has just arrived: teal cloth, tan leather, brass buckles and a steel bottle.
 * The straps are laid over the real shape of this person's shoulders, and the bag hangs on the spine, so it moves with the body.
 * All sizes are in metres. In the space of a person, -z is the front and +z is the back.
 */

type Hit = { at: THREE.Vector3; up: THREE.Vector3 }
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

// --- Cloth, leather and metal

/** Draws a small picture that can repeat, once for the colour and once for the bumps. */
function texture(size: number, paint: (x: number, y: number) => number, repeat: number, colour: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const pen = canvas.getContext('2d')!
  const image = pen.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    const value = 255 * Math.min(1, Math.max(0, paint(i % size, Math.floor(i / size))))
    image.data.set([value, value, value, 255], i * 4)
  }
  pen.putImageData(image, 0, 0)
  const made = new THREE.CanvasTexture(canvas)
  made.wrapS = made.wrapT = THREE.RepeatWrapping
  made.repeat.set(repeat, repeat)
  made.anisotropy = 8
  if (colour) made.colorSpace = THREE.SRGBColorSpace
  return made
}

/** Soft spots that fit together at the edges of the picture. */
const spots = (x: number, y: number, size: number, seed: number) => {
  const a = (x / size) * Math.PI * 2, b = (y / size) * Math.PI * 2
  return (Math.sin(a * 2 + seed + Math.sin(b * 3)) + Math.sin(b * 2 + seed * 2 + Math.sin(a * 3 + 1)) + Math.sin(a * 5 - b * 4 + seed) * 0.6) / 2.6
}

function materials() {
  const weave = (x: number, y: number) => {
    const over = (Math.floor(x / 4) + Math.floor(y / 4)) % 2
    return 0.35 + 0.5 * Math.sin((((over ? x : y) % 4) + 0.5) / 4 * Math.PI) + Math.random() * 0.15
  }
  const cloth = (color: number) => new THREE.MeshStandardMaterial({
    color, roughness: 0.94, side: THREE.DoubleSide,
    map: texture(256, (x, y) => 0.86 + 0.06 * spots(x, y, 256, 1) + Math.random() * 0.09, 2.3, true),
    bumpMap: texture(256, weave, 7, false), bumpScale: 0.55,
  })
  const leather = new THREE.MeshStandardMaterial({
    color: 0xa3602f, roughness: 0.52, side: THREE.DoubleSide,
    map: texture(256, (x, y) => 0.86 + 0.09 * spots(x, y, 256, 4) + Math.random() * 0.05, 1.7, true),
    bumpMap: texture(256, (x, y) => 0.5 + 0.2 * spots(x * 4, y * 4, 256, 2) + Math.random() * 0.25, 8, false), bumpScale: 0.5,
  })
  return {
    canvas: cloth(0x2f686b), pocket: cloth(0x2a5e62), lining: cloth(0x1f3f43), leather,
    web: new THREE.MeshStandardMaterial({ color: 0x2b2a2c, roughness: 0.9 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd2a04c, roughness: 0.3, metalness: 0.9 }),
    steel: new THREE.MeshStandardMaterial({ color: 0xc9d0d2, roughness: 0.28, metalness: 0.85 }),
    thread: new THREE.MeshStandardMaterial({ color: 0xe9d6ae, roughness: 0.8 }),
  }
}

// --- Shapes

/** How far a soft-cornered box reaches in this direction. A higher n gives sharper corners. */
const reach = (angle: number, n: number) => (Math.abs(Math.cos(angle)) ** n + Math.abs(Math.sin(angle)) ** n) ** (-1 / n)

type Cushion = { x: number; y: number; z: number; w: number; h: number; d: number; round?: number; top?: number; sag?: number; crumple?: number }

/** A point on a stuffed bag. a goes around it, b goes from the bottom (-90°) to the top (90°). */
function onCushion({ x, y, z, w, h, d, round = 4, top = 1, sag = 0, crumple = 0 }: Cushion, a: number, b: number, more = 0) {
  const up = reach(b, 4.5) * Math.sin(b), ring = Math.max(0, reach(b, 4.5) * Math.cos(b)), out = reach(a, round) * ring
  const narrow = 1 + (top - 1) * (up + 1) / 2, belly = 1 + sag * (1 - up) / 2
  // Small soft folds, so the cloth does not look like plastic.
  const fold = crumple * ring * (Math.sin(a * 7 + up * 5) * 0.5 + Math.sin(a * 3 - up * 11 + 2) * 0.6 + Math.sin(up * 17 + a * 5) * 0.35)
  return v3(
    x + Math.cos(a) * out * (w / 2 * narrow + more + fold),
    y + up * (h / 2 + more),
    z + Math.sin(a) * out * (d / 2 * narrow * belly + more + fold),
  )
}

/** Joins rows of points to a smooth surface. The texture is laid on in metres, so the cloth looks the same everywhere. */
function surface(rows: THREE.Vector3[][]) {
  const across = rows[0].length, places: number[] = [], uv: number[] = [], index: number[] = []
  rows.forEach((row, r) => row.forEach((p, i) => {
    places.push(p.x, p.y, p.z)
    uv.push(i / (across - 1) * 4, (p.y + (r / rows.length) * 0.02) * 4)
  }))
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i + 1 < across; i++) {
    const a = r * across + i, b = a + across
    index.push(a, b, a + 1, a + 1, b, b + 1)
  }
  const made = new THREE.BufferGeometry()
  made.setAttribute('position', new THREE.Float32BufferAttribute(places, 3))
  made.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  made.setIndex(index)
  made.computeVertexNormals()
  // The first and the last column are the same line, so they need the same light.
  const normal = made.getAttribute('normal')
  if (rows.every((row) => row[0].distanceTo(row[across - 1]) < 1e-5)) for (let r = 0; r < rows.length; r++) {
    const a = r * across, b = a + across - 1
    const both = v3(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize()
    normal.setXYZ(a, both.x, both.y, both.z); normal.setXYZ(b, both.x, both.y, both.z)
  }
  return made
}

const AROUND = 96
/** The part of a cushion between two heights. Each height may be different on every side. */
function shell(bag: Cushion, from: (a: number) => number, to: (a: number) => number, more = 0, steps = 48) {
  return surface(Array.from({ length: steps + 1 }, (_, r) => Array.from({ length: AROUND + 1 }, (_, i) => {
    const a = (i / AROUND) * Math.PI * 2
    return onCushion(bag, a, from(a) + (to(a) - from(a)) * (r / steps), more)
  })))
}
const whole = (bag: Cushion, more = 0) => shell(bag, () => -Math.PI / 2, () => Math.PI / 2, more)

/** A flat band with soft edges along a line of points. `up` is the side that looks away from the body. */
function band(points: Hit[], width: number, thick: number) {
  const line = new THREE.CatmullRomCurve3(points.map((p) => p.at)), ups = new THREE.CatmullRomCurve3(points.map((p) => p.up))
  const steps = points.length * 10, sides = 12
  return surface(Array.from({ length: steps + 1 }, (_, s) => {
    const t = s / steps, at = line.getPoint(t), along = line.getTangent(t)
    const side = along.clone().cross(ups.getPoint(t)).normalize(), up = side.clone().cross(along).normalize()
    const end = Math.min(1, Math.sin(Math.min(t, 1 - t) * steps / 3 * Math.PI / 2 + 0.25) || 1), full = Math.min(t, 1 - t) * steps > 3 ? 1 : end
    return Array.from({ length: sides + 1 }, (_, i) => {
      const a = (i / sides) * Math.PI * 2, far = reach(a, 3.4)
      return at.clone().addScaledVector(side, Math.cos(a) * far * width / 2 * full).addScaledVector(up, Math.sin(a) * far * thick / 2 * full)
    })
  }))
}

const tube = (points: THREE.Vector3[], r: number, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), points.length * 4, r, 8, closed)

// --- The bag

const BACK = 0.104
const MAIN: Cushion = { x: 0, y: 1.17, z: BACK + 0.083, w: 0.3, h: 0.46, d: 0.165, round: 3.6, top: 0.9, sag: 0.16, crumple: 0.0032 }
const POCKET: Cushion = { x: 0, y: 1.053, z: BACK + 0.187, w: 0.215, h: 0.17, d: 0.07, round: 3.4, top: 0.96, sag: 0.12, crumple: 0.0018 }

/** Puts the bag on this person. They should stand still and upright now. Null while the body is still loading. */
export function wearBackpack(root: THREE.Object3D) {
  let body: THREE.SkinnedMesh | undefined
  root.traverse((each) => { if (each instanceof THREE.SkinnedMesh && each.name === 'near') body = each })
  const spine = body?.skeleton.bones.find((bone) => /Spine2$/.test(bone.name))
  if (!body || !spine) return null
  root.updateMatrixWorld(true)

  const stuff = materials(), bag = new THREE.Group()
  const add = (shape: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(shape, material)
    mesh.castShadow = mesh.receiveShadow = true
    bag.add(mesh)
    return mesh
  }
  const angle = (up: number) => Math.atan2(up, (1 - Math.abs(up) ** 4.5) ** (1 / 4.5))

  // The bag itself, with a leather bottom.
  const main = add(whole(MAIN), stuff.canvas)
  add(shell(MAIN, () => -Math.PI / 2, () => angle(-0.66), 0.0022, 20), stuff.leather)
  const pocket = add(whole(POCKET), stuff.pocket)

  // The flap closes over the top and hangs down at the front, with a leather edge and a line of stitches.
  const front = (a: number) => THREE.MathUtils.smoothstep(Math.sin(a), 0.05, 0.93)
  const edge = (a: number) => angle(0.84 - front(a) * 0.66 + 0.06 * THREE.MathUtils.smoothstep(-Math.sin(a), 0, 0.9))
  const flap = add(shell(MAIN, edge, () => Math.PI / 2, 0.008, 40), stuff.canvas)
  const around = (height: (a: number) => number, more: number, on = MAIN, count = 72) => Array.from({ length: count }, (_, i) => { const a = (i / count) * Math.PI * 2; return onCushion(on, a, height(a), more) })
  add(tube(around(edge, 0.0075), 0.0042, true), stuff.leather)
  add(tube(around(() => angle(0.72), 0.001, POCKET), 0.0026, true), stuff.leather)

  const stitches = (line: THREE.Vector3[], closed = false) => {
    const curve = new THREE.CatmullRomCurve3(line, closed), count = Math.round(curve.getLength() / 0.0085)
    const mesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.0009, 0.0042, 2, 5), stuff.thread, count)
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, new THREE.Matrix4().compose(curve.getPointAt(i / count), new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), curve.getTangentAt(i / count)), v3(1, 1, 1)))
    bag.add(mesh)
  }
  stitches(around((a) => edge(a) + 0.055, 0.0088), true)

  /** The outside of what is there already, seen from behind the person. */
  const ray = new THREE.Raycaster()
  const outside = (x: number, y: number, on: THREE.Object3D[]) => {
    ray.set(v3(x, y, 1), v3(0, 0, -1))
    return ray.intersectObjects(on)[0]?.point.z ?? BACK + 0.17
  }

  // Two leather straps with brass buckles hold the flap.
  for (const x of [-0.068, 0.068]) {
    const line = [1.352, 1.33, 1.3, 1.26, 1.22, 1.18, 1.15, 1.125, 1.1, 1.07, 1.04].map((y) => ({ at: v3(x, y, outside(x, y, [flap, main, pocket]) + 0.0035), up: v3(0, 0.05, 1) }))
    // Leather bends softly: it never follows a sharp step.
    for (let pass = 0; pass < 3; pass++) for (let i = 1; i + 1 < line.length; i++) line[i].at.z = Math.max(line[i].at.z, (line[i - 1].at.z + line[i + 1].at.z) / 2)
    add(band(line, 0.024, 0.0045), stuff.leather)
    for (const s of [-1, 1]) stitches(line.slice(0, 8).map(({ at }) => at.clone().add(v3(s * 0.0092, 0, 0.0026))))
    const z = line[6].at.z + 0.005
    const [w, h] = [0.0185, 0.0165]
    add(tube([v3(x - w, 1.152 - h, z), v3(x, 1.152 - h, z), v3(x + w, 1.152 - h, z), v3(x + w, 1.152, z), v3(x + w, 1.152 + h, z), v3(x, 1.152 + h, z), v3(x - w, 1.152 + h, z), v3(x - w, 1.152, z)], 0.0024, true), stuff.brass)
    add(tube([v3(x, 1.152 - h, z), v3(x, 1.152, z + 0.003), v3(x, 1.152 + h, z + 0.001)], 0.0016), stuff.brass)
    add(new THREE.SphereGeometry(0.0042, 12, 8).translate(x, 1.055, line[9].at.z + 0.0035), stuff.brass)
  }

  // A small leather patch, a pocket on each side, and a bottle.
  const low = { x: 0, y: 1.035, z: outside(0, 1.035, [pocket]) }
  add(band([-0.028, -0.014, 0, 0.014, 0.028].map((x) => ({ at: v3(x, low.y, outside(x, low.y, [pocket]) + 0.003), up: v3(0, 0, 1) })), 0.032, 0.0035), stuff.leather)
  stitches([v3(-0.022, low.y - 0.011, low.z + 0.0055), v3(0.022, low.y - 0.011, low.z + 0.0055), v3(0.022, low.y + 0.011, low.z + 0.0055), v3(-0.022, low.y + 0.011, low.z + 0.0055)].flatMap((p, i, all) => [p, p.clone().lerp(all[(i + 1) % 4], 0.5)]), true)
  for (const s of [-1, 1]) {
    const side: Cushion = { x: s * 0.158, y: 1.035, z: BACK + 0.09, w: 0.088, h: 0.15, d: 0.11, round: 2.5, sag: 0.1, crumple: 0.0012 }
    add(shell(side, () => -Math.PI / 2, () => angle(0.7), 0, 30), stuff.pocket)
    add(tube(around(() => angle(0.7), 0.0005, side, 40), 0.0032, true), stuff.leather)
  }
  const bottle = [[0, 0], [0.026, 0], [0.03, 0.004], [0.031, 0.02], [0.031, 0.15], [0.029, 0.165], [0.021, 0.178], [0.0185, 0.184], [0.0185, 0.19]]
  add(new THREE.LatheGeometry(bottle.map(([x, y]) => new THREE.Vector2(x, y)), 32).translate(0.159, 0.99, BACK + 0.09), stuff.steel)
  add(new THREE.CylinderGeometry(0.021, 0.021, 0.026, 28).translate(0.159, 1.19, BACK + 0.09), stuff.leather)
  add(new THREE.TorusGeometry(0.0215, 0.0016, 8, 28).rotateX(Math.PI / 2).translate(0.159, 1.178, BACK + 0.09), stuff.brass)

  // The handle to carry it by hand.
  add(tube([v3(-0.045, 1.386, BACK + 0.028), v3(-0.036, 1.418, BACK + 0.026), v3(0, 1.43, BACK + 0.025), v3(0.036, 1.418, BACK + 0.026), v3(0.045, 1.386, BACK + 0.028)], 0.0062), stuff.leather)

  // The shoulder straps lie on the shirt: we look for the shirt from above, from the front and from the side.
  const shirt = torso(root, body)
  const find = (from: THREE.Vector3, way: THREE.Vector3): Hit | null => {
    ray.set(from, way)
    const hit = ray.intersectObject(shirt)[0]
    if (!hit) return null
    const up = hit.face!.normal.clone()
    if (up.dot(way) > 0) up.negate()
    return { at: hit.point.clone(), up: up.lerp(way.clone().negate(), 0.4).normalize() }
  }
  for (const s of [-1, 1]) {
    const line = [
      ...[0.075, 0.04, 0, -0.035].map((z) => find(v3(s * 0.1, 2, z), v3(0, -1, 0))),
      ...[[0.106, 1.34], [0.112, 1.3], [0.118, 1.25], [0.124, 1.2], [0.131, 1.15], [0.138, 1.1]].map(([x, y]) => find(v3(s * x, y, -1), v3(0, 0, 1))),
      ...[[1.065, -0.05], [1.04, 0], [1.015, 0.05]].map(([y, z]) => find(v3(s * 1, y, z), v3(-s, 0, 0))),
    ].filter((each): each is Hit => each !== null)
    if (line.length < 13) return null // Not standing upright yet.
    // Straps are pulled tight, so they skip the small folds of the shirt.
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i + 1 < line.length; i++) { const between = line[i - 1].at.clone().add(line[i + 1].at).multiplyScalar(0.5); line[i].at.addScaledVector(line[i].up, Math.max(0, between.sub(line[i].at).dot(line[i].up)) * 0.6) }
    const lifted = (by: number) => line.map(({ at, up }) => ({ at: at.clone().addScaledVector(up, by), up }))
    const pad = [{ at: v3(s * 0.085, 1.345, BACK + 0.022), up: v3(0, 0.75, 0.65) }, ...lifted(0.008).slice(0, 8)]
    add(band(pad, 0.058, 0.014), stuff.canvas)
    add(band(pad.slice(1, -1).map(({ at, up }) => ({ at: at.clone().addScaledVector(up, 0.0078), up })), 0.022, 0.003), stuff.leather)
    const thin = [7, 9, 11].map((i) => lifted(i === 9 ? 0.016 : 0.012)[i]).concat([{ at: v3(s * 0.142, 0.985, BACK + 0.03), up: v3(s, 0, 0) }])
    add(band(thin, 0.024, 0.004), stuff.web)
    const joint = lifted(0.013)[7], turn = new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), joint.up)
    const ring = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([x, y]) => v3(x * 0.0175, y * 0.012, 0).applyQuaternion(turn).add(joint.at))
    add(tube(ring, 0.0024, true), stuff.brass)
  }
  shirt.geometry.dispose()

  // Built in the space of the person; from now on the spine carries it.
  root.add(bag)
  spine.attach(bag)
  return bag
}

/** The shirt as it is at this moment, without arms, legs and head. */
function torso(root: THREE.Object3D, body: THREE.SkinnedMesh) {
  const { position, skinIndex, skinWeight } = body.geometry.attributes
  const home = root.matrixWorld.clone().invert().multiply(body.matrixWorld)
  const places: number[] = [], wanted: boolean[] = [], at = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i)
    body.applyBoneTransform(i, at)
    at.applyMatrix4(home)
    places.push(at.x, at.y, at.z)
    let heaviest = 0
    for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, heaviest)) heaviest = k
    wanted.push(/Spine|Neck|Clavicle|Pelvis/.test(body.skeleton.bones[skinIndex.getComponent(i, heaviest)].name))
  }
  const index = body.geometry.index!, kept: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    if (corners.every((c) => wanted[c])) kept.push(...corners)
  }
  const shape = new THREE.BufferGeometry()
  shape.setAttribute('position', new THREE.Float32BufferAttribute(places, 3))
  shape.setIndex(kept)
  return new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
}
