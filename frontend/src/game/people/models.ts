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

/** The hips are at 0, 0, 0. With reach, both hands go forward to a handlebar or wheel. */
export function loadSeated(name: string, female: boolean, reach: boolean) {
  const key = `${name} ${reach}`
  let found = seatedPeople.get(key)
  if (!found) {
    found = freeze(name, female, reach)
    seatedPeople.set(key, found)
    found.catch(() => seatedPeople.delete(key))
  }
  return found
}

async function freeze(name: string, female: boolean, reach: boolean): Promise<Seated> {
  const [{ body, near, far }, clips] = await Promise.all([loadModel(name), loadMotions(female)])
  const mixer = new THREE.AnimationMixer(body)
  mixer.clipAction(clips.find((clip) => clip.name.startsWith('sit'))!).play()
  mixer.setTime(1)
  body.updateMatrixWorld(true)
  const bone = (part: string) => body.getObjectByName(part) ?? body.getObjectByName(part.replaceAll('_', ' '))!
  const spot = (part: string) => bone(part).getWorldPosition(new THREE.Vector3())
  const hips = spot('Bip01')
  if (reach) {
    for (const [side, x] of [['L', -0.27], ['R', 0.27]] as const) {
      const hand = new THREE.Vector3(x, hips.y + 0.17, hips.z - 0.52)
      const shoulder = spot(`Bip01_${side}_UpperArm`)
      // The elbow hangs a little below and outside the straight line from the shoulder to the hand.
      const elbow = shoulder.clone().lerp(hand, 0.5).add(new THREE.Vector3(x * 0.3, -0.12, 0.03))
      point(bone(`Bip01_${side}_UpperArm`), bone(`Bip01_${side}_Forearm`), elbow)
      point(bone(`Bip01_${side}_Forearm`), bone(`Bip01_${side}_Hand`), hand)
    }
  }
  const shape = (mesh: THREE.SkinnedMesh) => {
    const from = mesh.geometry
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

/** Turns a bone until its child points at the target. */
function point(bone: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3) {
  const from = bone.getWorldPosition(new THREE.Vector3())
  const now = child.getWorldPosition(new THREE.Vector3()).sub(from).normalize()
  const turn = new THREE.Quaternion().setFromUnitVectors(now, target.clone().sub(from).normalize())
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion())
  bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent))
  bone.updateMatrixWorld(true)
}
