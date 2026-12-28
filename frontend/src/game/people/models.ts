import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { PLAYER_LOOKS } from './looks.ts'

// Loads the realistic people and animals from public/models. Each file is fetched once and shared by everyone who uses it.
// They come from the Microsoft Rocketbox library (MIT). The sarees and veshtis are ours. See CREDITS.md.

/** The library's people are a little tall for Bengaluru. */
const SCALE = 0.95
const FOLDER = '/models/'

/** Phones get pictures with a quarter of the pixels, to save memory. */
let pictureShare = 1
export function setPictureShare(share: number) {
  pictureShare = share
}

const files = new GLTFLoader()
const originals = new Map<string, Promise<THREE.Group>>()
const motions = new Map<string, Promise<THREE.AnimationClip[]>>()

async function loadPicture(name: string) {
  const reply = await fetch(`${FOLDER}${name}.webp`)
  if (!reply.ok) throw new Error(`No picture for ${name}`)
  let bitmap = await createImageBitmap(await reply.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none' })
  if (pictureShare < 1) {
    bitmap = await createImageBitmap(bitmap, { resizeWidth: bitmap.width * pictureShare, resizeHeight: bitmap.height * pictureShare, resizeQuality: 'medium', premultiplyAlpha: 'none' })
  }
  const picture = new THREE.Texture(bitmap)
  picture.flipY = false // Already done above, away from the main thread.
  picture.colorSpace = THREE.SRGBColorSpace
  picture.anisotropy = 4
  picture.needsUpdate = true
  return picture
}

/** The first few people come at once. The others wait a moment, so that the city and the road arrive before them. */
const AT_ONCE = 8
const players = new Set(PLAYER_LOOKS.map(({ look }) => look.model))
let asked = 0
let moment: Promise<void> | null = null
function takeTurn(name: string) {
  moment ??= new Promise((done) => setTimeout(done, 5000))
  return players.has(name) || asked++ < AT_ONCE ? null : moment
}

async function loadOriginal(name: string) {
  await takeTurn(name)
  const [file, map] = await Promise.all([files.loadAsync(`${FOLDER}${name}.glb`), loadPicture(name)])
  // One material for the whole body. Hair is cut out of the picture where it is see-through.
  const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, roughness: 0.86, side: THREE.DoubleSide })
  material.userData.shared = true
  const root = file.scene.children.length === 1 && file.scene.children[0].name === name ? (file.scene.children[0] as THREE.Group) : file.scene
  root.scale.multiplyScalar(SCALE)
  root.traverse((part) => {
    if (!(part instanceof THREE.SkinnedMesh)) return
    part.material = material
    part.geometry.userData.shared = true
  })
  return root
}

/** A new body of its own, with the same shape and picture as the others of that name. */
export async function loadModel(name: string) {
  let original = originals.get(name)
  if (!original) {
    original = loadOriginal(name)
    originals.set(name, original)
    original.catch(() => originals.delete(name)) // Try again next time.
  }
  const body = clone(await original) as THREE.Group
  const near = body.getObjectByName('near') as THREE.SkinnedMesh
  const far = body.getObjectByName('far') as THREE.SkinnedMesh
  far.skeleton = near.skeleton // The simple version moves with the same bones.
  far.visible = false
  // Big enough for every pose, so three.js doesn't have to measure moving bodies.
  for (const mesh of [near, far]) mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 90, 0), 130)
  return { body, near, far }
}

/** Walking, talking and other motions, recorded from real people. */
export function loadMotions(female: boolean) {
  const name = female ? 'motions-f' : 'motions-m'
  let found = motions.get(name)
  if (!found) {
    found = files.loadAsync(`${FOLDER}${name}.glb`).then((file) => file.animations)
    motions.set(name, found)
    found.catch(() => motions.delete(name))
  }
  return found
}

/** Someone sitting, frozen in one shape. It costs far less to draw than a moving body. */
type Seated = { near: THREE.BufferGeometry; far: THREE.BufferGeometry; map: THREE.Texture; crown: THREE.Vector3 }
const seatedPeople = new Map<string, Promise<Seated>>()

/** Where the left and right ankle are, seen from the hips. */
export type Feet = [[number, number, number], [number, number, number]]

/** The hips are at 0, 0, 0. With reach, both hands go forward to a handlebar or wheel. */
export function loadSeated(name: string, female: boolean, reach: boolean, feet?: Feet) {
  const key = `${name} ${reach} ${feet}`
  let found = seatedPeople.get(key)
  if (!found) {
    found = freeze(name, female, reach, feet)
    seatedPeople.set(key, found)
    found.catch(() => seatedPeople.delete(key))
  }
  return found
}

async function freeze(name: string, female: boolean, reach: boolean, feet?: Feet): Promise<Seated> {
  const [{ body, near, far }, clips] = await Promise.all([loadModel(name), loadMotions(female)])
  const mixer = new THREE.AnimationMixer(body)
  mixer.clipAction(clips.find((clip) => clip.name.startsWith('sit'))!).play()
  mixer.setTime(1)
  body.updateMatrixWorld(true)
  const bone = (part: string) => body.getObjectByName(part) ?? body.getObjectByName(part.replaceAll('_', ' '))!
  const spot = (part: string) => bone(part).getWorldPosition(new THREE.Vector3())
  const hips = spot('Bip01')
  const X = new THREE.Vector3(1, 0, 0)
  if (reach) {
    // Lean forward a little, with the eyes still on the road.
    turnBy(bone('Bip01_Spine'), new THREE.Quaternion().setFromAxisAngle(X, -LEAN))
    turnBy(bone('Bip01_Neck'), new THREE.Quaternion().setFromAxisAngle(X, LEAN * 0.8))
    for (const [side, x] of [['L', -0.275], ['R', 0.275]] as const) {
      const [upper, lower, palm] = ['UpperArm', 'Forearm', 'Hand'].map((part) => bone(`Bip01_${side}_${part}`))
      bend(upper, lower, palm, new THREE.Vector3(x, hips.y + 0.172, hips.z - 0.485), new THREE.Vector3(x, -0.6, 0.1))
      // The hand itself points straight ahead.
      turnBy(palm, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0).transformDirection(palm.matrixWorld), new THREE.Vector3(0, 0, -1)))
    }
  }
  feet?.forEach(([x, y, z], i) => {
    const [upper, lower, foot, toe] = ['Thigh', 'Calf', 'Foot', 'Toe0'].map((part) => bone(`Bip01_${i ? 'R' : 'L'}_${part}`))
    bend(upper, lower, foot, new THREE.Vector3(x, y, z).add(hips), new THREE.Vector3(x * 0.8, 0.3, -1))
    if (toe) point(foot, toe, foot.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(x * 0.1, -0.09, -0.16)))
  })
  const hands = (reach ? ['L', 'R'] : []).map((side) => ({ bone: near.skeleton.bones.indexOf(bone(`Bip01_${side}_Hand`) as THREE.Bone), wrist: spot(`Bip01_${side}_Hand`) }))
  const shape = (mesh: THREE.SkinnedMesh) => {
    const from = mesh.geometry
    const [joints, weights] = [from.getAttribute('skinIndex'), from.getAttribute('skinWeight')]
    const [position, normal] = [from.getAttribute('position'), from.getAttribute('normal')]
    const places = new Float32Array(position.count * 3)
    const normals = new Float32Array(position.count * 3)
    const [p, n] = [new THREE.Vector3(), new THREE.Vector3()]
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i)
      n.fromBufferAttribute(normal, i).add(p)
      mesh.applyBoneTransform(i, p)
      mesh.applyBoneTransform(i, n)
      p.applyMatrix4(mesh.matrixWorld)
      n.applyMatrix4(mesh.matrixWorld).sub(p).normalize()
      for (const hand of hands) {
        let share = 0
        for (let k = 0; k < 4; k++) if (joints.getComponent(i, k) === hand.bone) share += weights.getComponent(i, k)
        if (share > 0.5) closeHand(p, n, hand.wrist)
      }
      p.sub(hips).toArray(places, i * 3)
      n.toArray(normals, i * 3)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(places, 3))
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    geometry.setAttribute('uv', from.getAttribute('uv'))
    geometry.setIndex(from.index)
    return geometry
  }
  return { near: shape(near), far: shape(far), map: (near.material as THREE.MeshStandardMaterial).map!, crown: spot('Bip01_Head').sub(hips) }
}

/** How far a driver leans forward, in radians. */
const LEAN = 0.2

/**
 * Bends an arm or a leg so that its end is at the target. The two bones and the way to the target are the
 * three sides of a triangle, so there is one place for the elbow or knee on the side that it should point to.
 */
export function bend(upper: THREE.Object3D, lower: THREE.Object3D, end: THREE.Object3D, target: THREE.Vector3, side: THREE.Vector3) {
  const [top, middle, bottom] = [upper, lower, end].map((bone) => bone.getWorldPosition(new THREE.Vector3()))
  const [a, b] = [top.distanceTo(middle), middle.distanceTo(bottom)]
  const line = target.clone().sub(top)
  const length = Math.min(line.length(), (a + b) * 0.995)
  line.normalize()
  const along = (a * a - b * b + length * length) / (2 * length)
  const out = side.addScaledVector(line, -side.dot(line)).normalize()
  point(upper, lower, top.clone().addScaledVector(line, along).addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along))))
  point(lower, end, target)
}

/** Where a hand holds a grip: fingers start this far from the wrist, and curl around a bar of this size. In metres. */
const KNUCKLES = 0.08
const CURL = 0.03

/** These bodies have no finger bones, so the front of the hand is rolled around the grip point by point. */
function closeHand(p: THREE.Vector3, n: THREE.Vector3, wrist: THREE.Vector3) {
  const past = wrist.z - p.z - KNUCKLES
  if (past <= 0) return
  const angle = Math.min(past / CURL, 3.9)
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
  const out = CURL + p.y - wrist.y
  p.set(p.x, wrist.y - CURL + out * cos, wrist.z - KNUCKLES - out * sin)
  n.set(n.x, n.y * cos + n.z * sin, n.z * cos - n.y * sin)
}

/** The middle of a handle in a closed hand, seen from the hand bone, in the model's centimetres. In the right hand it points along z, in the left hand the other way. */
export const HANDLE = new THREE.Vector3(8, 3.4, 0)
const closedHands = { right: new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>(), both: new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>() }

/** The same body with its right hand, or both hands, closed around a handle. Made once for each model. */
export function withClosedHand(mesh: THREE.SkinnedMesh, from: THREE.BufferGeometry, which: 'right' | 'both'): THREE.BufferGeometry {
  let closed = closedHands[which].get(from)
  if (closed) return closed
  closed = from.clone()
  closed.userData.shared = true
  const hands = (which === 'both' ? ['L', 'R'] : ['R']).map((side) => {
    const hand = mesh.skeleton.bones.findIndex((bone) => new RegExp(`${side}[_ ]Hand$`).test(bone.name))
    const inward = mesh.skeleton.boneInverses[hand].clone().multiply(mesh.bindMatrix)
    return { hand, inward, outward: inward.clone().invert() }
  })
  const [joints, weights] = [from.getAttribute('skinIndex'), from.getAttribute('skinWeight')]
  const [position, normal] = [from.getAttribute('position'), from.getAttribute('normal')]
  const [places, normals] = [new Float32Array(position.count * 3), new Float32Array(position.count * 3)]
  const [p, n] = [new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    n.fromBufferAttribute(normal, i)
    for (const { hand, inward, outward } of hands) {
      let share = 0
      for (let k = 0; k < 4; k++) if (joints.getComponent(i, k) === hand) share += weights.getComponent(i, k)
      if (share <= 0.5) continue
      p.applyMatrix4(inward)
      const past = p.x - HANDLE.x
      if (past > 0) {
        n.transformDirection(inward)
        // Roll the fingers around the handle. They never go inside it.
        const out = Math.max(1.3, HANDLE.y - p.y)
        const angle = Math.min(past / 2.6, 3.9)
        const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
        p.set(HANDLE.x + out * sin, HANDLE.y - out * cos, p.z)
        n.set(n.x * cos - n.y * sin, n.x * sin + n.y * cos, n.z).transformDirection(outward)
      }
      p.applyMatrix4(outward)
    }
    p.toArray(places, i * 3)
    n.toArray(normals, i * 3)
  }
  closed.setAttribute('position', new THREE.BufferAttribute(places, 3))
  closed.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  closedHands[which].set(from, closed)
  return closed
}

/** Turns a bone until its child points at the target. */
function point(bone: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3) {
  const from = bone.getWorldPosition(new THREE.Vector3())
  const now = child.getWorldPosition(new THREE.Vector3()).sub(from).normalize()
  turnBy(bone, new THREE.Quaternion().setFromUnitVectors(now, target.clone().sub(from).normalize()))
}

/** Turns a bone as seen from the outside. */
export function turnBy(bone: THREE.Object3D, turn: THREE.Quaternion) {
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion())
  bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent))
  bone.updateMatrixWorld(true)
}
