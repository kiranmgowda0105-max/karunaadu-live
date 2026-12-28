import * as THREE from 'three'
import { GLOW, ModelBuilder } from '../modelBuilder.ts'
import { makeSign } from '../signs.ts'
import type { Look } from '../people/looks.ts'
import { addWheel, CHROME, DARK, seatedPerson, startModel, type VehicleModel } from './model.ts'

// Vehicles that only drive in traffic. Their windows are dark paint and their wheels are part of
// the body, so each one is drawn in two or three calls.
const WINDOW = 0x33424e
const LAMP = 0xfff0bd
const BACK_LAMP = 0xff4a30

/** A shape drawn from the side, front on the left, then made this wide. */
function side(points: [number, number][], width: number) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)))
  const bevel = 0.07
  const solid = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 })
  return solid.translate(0, 0, -(width - bevel * 2) / 2).rotateY(Math.PI / 2)
}

function wheels(body: ModelBuilder, r: number, width: number, places: [number, number][]) {
  for (const [x, z] of places) {
    body.rod(x, r, z, r, width, DARK, { rz: Math.PI / 2 }, 14).rod(x, r, z, r * 0.6, width + 0.02, CHROME, { rz: Math.PI / 2 }, 10)
  }
}

/** With places, the wheels are parts of their own that turn and steer. That is for the ones a player drives. */
function finish(body: ModelBuilder, lights: ModelBuilder, radius = 0.3, width = 0, places: [number, number][] = []): VehicleModel {
  const model = startModel(new THREE.Group(), radius)
  model.body.add(body.build(), lights.build(GLOW))
  for (const [x, z] of places) addWheel(model, x, z, width, z < 0)
  return model
}

/** A small hatchback, the most common car here. An invented shape. */
export function makeCar(color: number, taxi = false, driven = false) {
  const body = new ModelBuilder()
    .add(side([[-1.78, 0.34], [-1.82, 0.62], [-1.66, 0.8], [-0.95, 0.93], [1.66, 0.96], [1.76, 0.6], [1.7, 0.34]], 1.58), 0, 0, 0, color)
    .add(side([[-0.92, 0.9], [-0.28, 1.4], [1.1, 1.42], [1.6, 0.92]], 1.36), 0, 0, 0, WINDOW)
    .add(side([[-0.24, 1.4], [-0.1, 1.45], [1.02, 1.46], [1.14, 1.4]], 1.3), 0, 0, 0, color)
    .box(0, 0.4, -1.86, 1.4, 0.2, 0.08, DARK).box(0, 0.42, 1.8, 1.4, 0.2, 0.08, DARK)
    .box(0, 0.55, 1.83, 0.46, 0.11, 0.02, taxi ? 0xf2c230 : 0xf5f2ea).box(0, 0.5, -1.91, 0.46, 0.11, 0.02, taxi ? 0xf2c230 : 0xf5f2ea)
  for (const x of [-1, 1]) {
    body.box(x * 0.695, 1.16, 0.42, 0.03, 0.5, 0.07, color).rounded(x * 0.87, 0.98, -0.62, 0.16, 0.12, 0.09, color, 0.03)
      .box(x * 0.795, 0.78, 0.62, 0.02, 0.03, 0.16, CHROME).box(x * 0.795, 0.78, -0.12, 0.02, 0.03, 0.16, CHROME)
  }
  const places: [number, number][] = [[-0.7, -1.12], [0.7, -1.12], [-0.7, 1.14], [0.7, 1.14]]
  if (!driven) wheels(body, 0.29, 0.18, places)
  const lights = new ModelBuilder()
  for (const x of [-1, 1]) lights.rounded(x * 0.58, 0.7, -1.79, 0.3, 0.13, 0.1, LAMP, 0.04).rounded(x * 0.64, 0.78, 1.76, 0.18, 0.22, 0.08, BACK_LAMP, 0.03)
  return finish(body, lights, 0.29, 0.18, driven ? places : [])
}

/** A small goods van, open at the back and full of vegetables. */
export function makeVan(color: number, driven = false) {
  const body = new ModelBuilder()
    .add(side([[-2.02, 0.42], [-2.06, 0.95], [-1.6, 1.86], [-0.62, 1.88], [-0.58, 0.42]], 1.5), 0, 0, 0, color)
    .box(0, 1.42, -1.83, 1.24, 0.52, 0.06, WINDOW, { rx: -0.46 })
    .box(0, 0.58, 0.72, 1.62, 0.14, 2.66, DARK)
    .box(0, 0.92, 2.02, 1.62, 0.55, 0.06, color)
    .box(0, 0.4, -2.08, 1.4, 0.16, 0.08, DARK)
  for (const x of [-1, 1]) {
    body.box(x * 0.79, 0.92, 0.72, 0.06, 0.55, 2.66, color).box(x * 0.755, 1.42, -1.02, 0.03, 0.42, 0.62, WINDOW)
      .rounded(x * 0.93, 1.35, -1.62, 0.12, 0.24, 0.06, DARK, 0.025)
  }
  const load = [0x5f9a45, 0xc8402f, 0xe2762f, 0xf1d25c]
  for (let i = 0; i < 6; i++) {
    const [x, z] = [i % 2 ? 0.37 : -0.37, -0.1 + Math.floor(i / 2) * 0.85]
    body.box(x, 0.86, z, 0.66, 0.42, 0.74, 0xa8743f)
    for (const [a, b] of [[-0.15, -0.18], [0.15, -0.18], [-0.15, 0.18], [0.15, 0.18]]) body.ball(x + a, 1.1, z + b, 0.17, load[i % 4])
  }
  const places: [number, number][] = [[-0.64, -1.34], [0.64, -1.34], [-0.66, 1.22], [0.66, 1.22]]
  if (!driven) wheels(body, 0.31, 0.2, places)
  const lights = new ModelBuilder()
  for (const x of [-1, 1]) lights.rounded(x * 0.52, 0.72, -2.05, 0.24, 0.16, 0.08, LAMP, 0.03).box(x * 0.7, 0.62, 2.07, 0.16, 0.12, 0.04, BACK_LAMP)
  return finish(body, lights, 0.31, 0.2, driven ? places : [])
}

/** A plain bicycle with a rider. */
export function makeCycle(look: Look) {
  const model = startModel(seatedPerson(0.86, 0.2, look, { simple: true }), 0.33)
  const frame = 0x2f5f5a
  model.body.add(new ModelBuilder()
    .rod(0, 0.62, -0.06, 0.018, 0.62, frame, { rx: 1.25 }).rod(0, 0.52, -0.14, 0.018, 0.66, frame, { rx: -0.85 })
    .rod(0, 0.6, 0.2, 0.018, 0.5, frame, { rx: -0.2 }).rod(0, 0.4, 0.34, 0.016, 0.46, frame, { rx: 1.3 })
    .rod(0, 0.66, -0.47, 0.018, 0.72, frame, { rx: 0.22 })
    .rounded(0, 0.86, 0.26, 0.17, 0.07, 0.28, DARK, 0.03).rod(0, 1.02, -0.4, 0.016, 0.5, CHROME, { rz: Math.PI / 2 })
    .box(0, 0.72, 0.56, 0.16, 0.02, 0.36, CHROME).rod(0, 0.34, 0.08, 0.09, 0.03, CHROME, { rz: Math.PI / 2 }).build())
  for (const z of [-0.55, 0.53]) {
    const wheel = new ModelBuilder().add(new THREE.TorusGeometry(0.31, 0.02, 6, 20), 0, 0, 0, DARK, { ry: Math.PI / 2 })
    for (let i = 0; i < 4; i++) wheel.rod(0, 0, 0, 0.005, 0.6, CHROME, { rx: (i * Math.PI) / 4 }, 4)
    const mesh = wheel.build()
    mesh.position.set(0, 0.33, z)
    model.root.add(mesh)
    model.wheels.push(mesh)
  }
  return model
}

/** The same invented city bus the player can drive, but much cheaper to draw. */
export function makeCityBus() {
  const [blue, cream] = [0x2a69a5, 0xf1e6cf]
  const body = new ModelBuilder()
    .rounded(0, 1.05, 0, 2.5, 1.2, 9.4, blue, 0.14).rounded(0, 2.2, 0, 2.42, 1.2, 9.3, WINDOW, 0.1).rounded(0, 2.92, 0, 2.5, 0.5, 9.4, cream, 0.2)
    .box(0, 1.68, 0, 2.52, 0.1, 9.3, cream).box(0, 0.62, -4.72, 2.3, 0.22, 0.12, DARK).box(0, 0.62, 4.72, 2.3, 0.22, 0.12, DARK)
    .box(-1.255, 1.45, -3.85, 0.03, 1.75, 0.9, 0x223040)
  for (let z = -4.5; z <= 4.6; z += 1.29) for (const x of [-1.21, 1.21]) body.box(x, 2.2, z, 0.06, 1.05, 0.12, blue)
  wheels(body, 0.48, 0.28, [[-1.08, -2.9], [1.08, -2.9], [-1.08, 2.7], [1.08, 2.7]])
  const lights = new ModelBuilder()
  for (const x of [-1, 1]) lights.rounded(x * 0.95, 0.98, -4.7, 0.34, 0.2, 0.06, LAMP, 0.03).box(x, 1.05, 4.7, 0.18, 0.32, 0.05, BACK_LAMP)
  const model = finish(body, lights)
  const front = makeSign('ನಗರ ಬಸ್', 'City Bus', 1.9, 0.42, '#20242c', '#ffc24d')
  front.position.set(0, 2.93, -4.72)
  front.rotation.y = Math.PI
  model.body.add(front)
  return model
}
