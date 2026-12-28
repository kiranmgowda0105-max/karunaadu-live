// Step 1 of a statue: puts one of the game's human models in a fixed pose and returns its triangles.
// Everything is in centimetres. +y is up, +z is the way he looks, and +x is his left.
import { readFileSync } from 'node:fs'
import * as THREE from 'three'

const V = (x, y, z) => new THREE.Vector3(x, y, z)

/** Which part of the body a bone belongs to. The clothes treat each part in their own way. */
export const PARTS = ['torso', 'arms', 'hands', 'head', 'legs', 'feet']
const partOf = (bone) =>
  /Finger|Hand/.test(bone) ? 2 : /UpperArm|Forearm/.test(bone) ? 1 : /Pelvis|Spine|Clavicle/.test(bone) ? 0 : /Thigh|Calf/.test(bone) ? 4 : /Foot|Toe/.test(bone) ? 5 : 3

/** The people of the game come as web files. They have no finger bones, so their fingers are bent here by hand. */
async function openPerson(file) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js')
  const bytes = readFileSync(file)
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
  const root = new THREE.Group()
  root.add(scene)
  root.scale.setScalar(100) // Metres to centimetres
  root.rotation.y = Math.PI // They look north in their file.
  return root
}

export async function poseBody(file, pose = kempegowda) {
  // The model loader expects a web page. It only needs this much of one.
  globalThis.window ??= globalThis
  globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) }
  const web = file.endsWith('.glb')
  let root
  if (web) root = await openPerson(file)
  else {
    const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js')
    const bytes = readFileSync(file)
    root = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
  }
  root.updateMatrixWorld(true)
  let mesh
  root.traverse((o) => o.isSkinnedMesh && (!web || o.name !== 'far') && (mesh = o))
  const bones = mesh.skeleton.bones
  const bone = (name) => bones.find((b) => b.name === `Bip01_${name}`)
  const at = (name) => bone(name).getWorldPosition(V(0, 0, 0))

  /** Turns a bone, and everything that hangs on it, around a direction in the world. */
  const turn = (name, quaternion) => {
    const b = bone(name)
    const parent = b.parent.getWorldQuaternion(new THREE.Quaternion())
    b.quaternion.premultiply(parent.clone().invert().multiply(quaternion).multiply(parent))
    b.updateMatrixWorld(true)
  }
  const spin = (name, axis, degrees) => turn(name, new THREE.Quaternion().setFromAxisAngle(axis.clone().normalize(), (degrees * Math.PI) / 180))
  const pointTo = (name, child, target) => {
    const from = at(name)
    turn(name, new THREE.Quaternion().setFromUnitVectors(at(child).sub(from).normalize(), target.clone().sub(from).normalize()))
  }
  /** Bends an arm so the wrist reaches a place. The elbow goes towards elbowSide. */
  const reach = (side, wrist, elbowSide) => {
    const shoulder = at(`${side}_UpperArm`)
    const upper = at(`${side}_Forearm`).distanceTo(shoulder)
    const lower = at(`${side}_Hand`).distanceTo(at(`${side}_Forearm`))
    const line = wrist.clone().sub(shoulder)
    const far = Math.min(line.length(), upper + lower - 0.2)
    line.normalize()
    const along = (upper * upper - lower * lower + far * far) / (2 * far)
    const out = elbowSide.clone().addScaledVector(line, -elbowSide.dot(line)).normalize()
    const elbow = shoulder.addScaledVector(line, along).addScaledVector(out, Math.sqrt(Math.max(0, upper * upper - along * along)))
    pointTo(`${side}_UpperArm`, `${side}_Forearm`, elbow)
    pointTo(`${side}_Forearm`, `${side}_Hand`, wrist)
  }
  const headAtRest = bone('Head').matrixWorld.clone()
  // Without finger bones we remember where the fingers point before the pose: outwards, first finger in front.
  const rest = web && Object.fromEntries(['L', 'R'].map((side) => {
    const out = at(`${side}_Hand`).sub(at(`${side}_Forearm`)).normalize()
    return [side, bone(`${side}_Hand`).getWorldQuaternion(new THREE.Quaternion()).invert().multiply(frame(out, V(0, 0, 1)))]
  }))
  /** Where the fingers point, and the line over the knuckles towards the first finger. */
  const handFrame = (side) => {
    if (web) return bone(`${side}_Hand`).getWorldQuaternion(new THREE.Quaternion()).multiply(rest[side])
    const fingers = at(`${side}_Finger2`).sub(at(`${side}_Hand`)).normalize()
    const knuckles = at(`${side}_Finger1`).sub(at(`${side}_Finger4`))
    return frame(fingers, knuckles)
  }
  function frame(fingers, knuckles) {
    const x = fingers.clone().normalize()
    const y = knuckles.clone().addScaledVector(x, -knuckles.dot(x)).normalize()
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)))
  }
  const holdHand = (side, fingers, knuckles) => {
    const wanted = frame(fingers, knuckles)
    const change = wanted.multiply(handFrame(side).invert())
    // The forearm takes part of the twist, as in a real arm.
    const along = at(`${side}_Hand`).sub(at(`${side}_Forearm`)).normalize()
    let twist = 2 * Math.atan2(along.x * change.x + along.y * change.y + along.z * change.z, change.w)
    if (twist > Math.PI) twist -= 2 * Math.PI
    if (twist < -Math.PI) twist += 2 * Math.PI
    spin(`${side}_Forearm`, along, (twist * 0.5 * 180) / Math.PI)
    turn(`${side}_Hand`, frame(fingers, knuckles).multiply(handFrame(side).invert()))
  }
  /** Closes the fingers. degrees is for the three joints of a finger. */
  const curl = (side, finger, degrees) => {
    const across = V(0, 1, 0).applyQuaternion(handFrame(side)).multiplyScalar(side === 'L' ? -1 : 1)
    degrees.forEach((d, i) => spin(`${side}_Finger${finger}${i || ''}`, across, d))
  }
  /** Points the fingers one way and the palm another. */
  const palm = (side, fingers, facing) => holdHand(side, fingers, facing.clone().multiplyScalar(side === 'L' ? 1 : -1).cross(fingers))
  const bends = {}
  /** Closes the whole hand: 0 is flat, 1 is a fist. */
  const close = (side, much) => {
    if (web) return void (bends[side] = much * 200)
    for (const f of [1, 2, 3, 4]) curl(side, f, [62 * much, 82 * much, 50 * much])
    curl(side, 0, [18 * much, 24 * much, 20 * much])
  }

  pose({ V, spin, reach, holdHand, palm, curl, close, at })

  root.updateMatrixWorld(true)
  mesh.skeleton.update()
  const { position, skinIndex, skinWeight, normal } = mesh.geometry.attributes
  const [points, normals, p, n] = [[], [], V(0, 0, 0), V(0, 0, 0)]
  const part = []
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    n.fromBufferAttribute(normal, i).add(p)
    mesh.applyBoneTransform(i, p)
    mesh.applyBoneTransform(i, n)
    p.applyMatrix4(mesh.matrixWorld)
    n.applyMatrix4(mesh.matrixWorld).sub(p).normalize()
    points.push(p.clone())
    normals.push(n.clone())
    let best = 0
    for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k
    part.push(partOf(bones[skinIndex.getComponent(i, best)].name))
  }
  // Web people: bend the fingers around a line across the knuckles.
  for (const [side, degrees] of Object.entries(bends)) {
    const wrist = at(`${side}_Hand`)
    const turned = handFrame(side)
    const back = turned.clone().invert()
    const inwards = side === 'L' ? 1 : -1
    const [knuckle, long] = [9, 9.5]
    const round = long / ((degrees * Math.PI) / 180)
    points.forEach((q, i) => {
      if (PARTS[part[i]] !== 'hands' || q.distanceTo(wrist) > 26) return
      const o = q.clone().sub(wrist).applyQuaternion(back)
      if (o.x < knuckle) return
      const [turn, deep] = [(o.x - knuckle) / round, o.z * inwards]
      o.x = knuckle + Math.sin(turn) * (round - deep)
      o.z = (round - (round - deep) * Math.cos(turn)) * inwards
      q.copy(o.applyQuaternion(turned).add(wrist))
      normals[i].applyQuaternion(back).applyAxisAngle(V(0, 1, 0), -turn * inwards).applyQuaternion(turned)
    })
  }
  // Loose hair and beard are flat see-through pictures. A statue has none of them.
  const names = [mesh.material].flat().map((m) => m.name)
  const triangles = []
  const corner = mesh.geometry.index ? (i) => mesh.geometry.index.getX(i) : (i) => i
  const groups = web ? [{ start: 0, count: mesh.geometry.index.count, materialIndex: 0 }] : mesh.geometry.groups
  for (const { start, count, materialIndex } of groups) {
    if (!web && names[materialIndex].endsWith('_opacity')) continue
    for (let i = start; i < start + count; i += 3) triangles.push([corner(i), corner(i + 1), corner(i + 2)])
  }
  const floor = Math.min(...triangles.flat().map((i) => points[i].y))
  points.forEach((q) => (q.y -= floor))
  const joints = {}
  for (const name of ['L_UpperArm', 'L_Forearm', 'L_Hand', 'L_Finger2', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'R_Finger1', 'R_Finger2', 'R_Finger4', 'R_Finger21', 'R_Finger22', 'L_Finger21', 'L_Foot', 'R_Foot', 'L_Toe0', 'R_Toe0', 'L_Calf', 'R_Calf', 'Neck', 'Head']) {
    if (!bone(name)) continue
    joints[name] = at(name)
    joints[name].y -= floor
  }
  /** The middle of a closed hand, where a stick goes through. */
  const grips = {}
  for (const side of ['L', 'R']) {
    grips[side] = at(`${side}_Hand`).add(V(8.5, 0, side === 'L' ? 3 : -3).applyQuaternion(handFrame(side)))
    grips[side].y -= floor
  }
  // Takes a place in the finished pose back to the head of the unposed model, where the face looks straight ahead.
  const head = bone('Head')
  const toFace = web ? headAtRest.multiply(head.matrixWorld.clone().invert()) : new THREE.Matrix4().multiplyMatrices(head.matrixWorld, mesh.skeleton.boneInverses[bones.indexOf(head)]).invert()
  toFace.multiply(new THREE.Matrix4().makeTranslation(0, floor, 0))
  return { points, normals, triangles, part, joints, grips, toFace }
}

/** The pose of Kempegowda. */
function kempegowda({ V, spin, reach, holdHand, curl }) {
  spin('Spine1', V(1, 0, 0), -2) // Chest out
  spin('Head', V(1, 0, 0), -5) // Chin up
  spin('Head', V(0, 1, 0), -5)
  // One foot a little in front. The foot itself stays flat.
  for (const [side, step] of [['L', 5], ['R', -3]]) {
    spin(`${side}_Thigh`, V(1, 0, 0), -step)
    spin(`${side}_Foot`, V(1, 0, 0), step)
  }
  // His left hand rests on the sword.
  reach('L', V(35, 101, 9), V(1, 0.1, -0.7))
  holdHand('L', V(0.05, -0.3, 1), V(-1, 0, 0))
  for (const f of [1, 2, 3, 4]) curl('L', f, [22, 38, 26])
  // His right hand holds the plan, palm up.
  reach('R', V(-27, 112, 19), V(-0.7, -0.6, -0.5))
  holdHand('R', V(0.12, 0.12, 1), V(-1, 0, 0.1))
  for (const f of [1, 2, 3, 4]) curl('R', f, [58, 78, 45])
  curl('R', 0, [20, 25, 20])
}
