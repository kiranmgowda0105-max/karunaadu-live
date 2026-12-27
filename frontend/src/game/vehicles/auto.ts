import * as THREE from 'three'
import { GLASS, GLOW, ModelBuilder } from '../modelBuilder.ts'
import { PLAYER_LOOKS } from '../people/looks.ts'
import { addWheel, CHROME, DARK, numberPlate, seatedPerson, startModel } from './model.ts'

const GREEN = 0x1f7a46
const YELLOW = 0xf2bd2c
const SEAT = 0x6e2f2a

/** A curved canvas roof: an arch shape, pulled along the length of the auto. */
function curvedRoof(width: number, rise: number, length: number) {
  const half = width / 2
  const arch = new THREE.Shape()
  arch.moveTo(-half, -0.12)
  arch.bezierCurveTo(-half, rise, -half * 0.55, rise, 0, rise)
  arch.bezierCurveTo(half * 0.55, rise, half, rise, half, -0.12)
  arch.lineTo(half - 0.05, -0.12)
  arch.bezierCurveTo(half - 0.05, rise - 0.05, half * 0.5, rise - 0.05, 0, rise - 0.05)
  arch.bezierCurveTo(-half * 0.5, rise - 0.05, -half + 0.05, rise - 0.05, -half + 0.05, -0.12)
  return new THREE.ExtrudeGeometry(arch, { depth: length, bevelEnabled: false, curveSegments: 7 })
}

export function makeAuto() {
  const model = startModel(seatedPerson(0.78, -0.12, PLAYER_LOOKS[0].look), 0.25)
  const body = new ModelBuilder()
    // Floor, and the green lower body.
    .box(0, 0.36, -0.05, 1.2, 0.08, 1.9, DARK)
    .rounded(0, 0.62, 0.98, 1.34, 0.56, 0.62, GREEN, 0.12)
    .rounded(0, 0.7, -0.98, 0.86, 0.66, 0.3, GREEN, 0.12, { rx: -0.16 })
    .rounded(0, 0.5, -1.16, 0.3, 0.2, 0.56, GREEN, 0.09)
    // Yellow canvas roof and back.
    .add(curvedRoof(1.4, 0.24, 2.1), 0, 1.68, -0.86, YELLOW)
    .box(0, 1.28, 1.2, 1.3, 0.76, 0.05, YELLOW, { rx: -0.06 })
    .box(0, 1.42, 1.235, 0.62, 0.26, 0.03, DARK, { rx: -0.06 })
    // Seats.
    .rounded(0, 0.8, 0.72, 1.16, 0.16, 0.5, SEAT, 0.06)
    .rounded(0, 1.12, 1.03, 1.16, 0.52, 0.14, SEAT, 0.06, { rx: -0.12 })
    .rounded(0, 0.68, -0.12, 0.5, 0.16, 0.4, SEAT, 0.06)
    // Steering column, handlebar and grips.
    .rod(0, 0.92, -0.72, 0.035, 0.62, DARK, { rx: 0.25 })
    .rod(0, 1.18, -0.63, 0.022, 0.62, CHROME, { rz: Math.PI / 2 })
    .box(0, 1.2, -0.72, 0.24, 0.14, 0.1, DARK)
    // Windscreen frame.
    .box(0, 1.05, -0.96, 1.1, 0.05, 0.05, DARK)
    .box(0, 1.7, -0.8, 1.26, 0.07, 0.06, DARK)
    .rod(0, 1.4, -0.93, 0.012, 0.36, DARK, { rx: 0.25, rz: 0.5 })
    .box(0, 0.5, 1.33, 1.2, 0.07, 0.06, CHROME)
  for (const x of [-1, 1]) {
    body
      .box(x * 0.63, 0.5, 0.1, 0.05, 0.26, 1.5, GREEN)
      .box(x * 0.665, 0.57, 0.1, 0.02, 0.04, 1.5, YELLOW)
      .rounded(x * 0.64, 1.24, 1, 0.05, 0.76, 0.42, YELLOW, 0.02)
      .rod(x * 0.6, 1.37, -0.89, 0.025, 0.68, DARK, { rx: 0.23 })
      .rod(x * 0.63, 1.2, 0.36, 0.022, 0.92, DARK)
      .rod(x * 0.28, 1.18, -0.61, 0.032, 0.12, DARK, { rz: Math.PI / 2 })
      // Mirrors on thin arms.
      .rod(x * 0.72, 1.28, -0.94, 0.012, 0.24, DARK, { rz: x * -1 })
      .rounded(x * 0.83, 1.35, -0.94, 0.15, 0.11, 0.04, DARK, 0.015)
      .box(x * 0.83, 1.35, -0.916, 0.12, 0.08, 0.01, CHROME)
  }
  model.body.add(body.build())

  const lights = new ModelBuilder().add(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 14), 0, 0.86, -1.18, 0xfff0bd, { rx: Math.PI / 2 - 0.16 })
  for (const x of [-1, 1]) lights.ball(x * 0.32, 0.8, -1.12, 0.045, 0xffa040).box(x * 0.55, 0.66, 1.3, 0.12, 0.09, 0.03, 0xff4a30)
  model.body.add(lights.build(GLOW))

  const windscreen = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.64), GLASS)
  windscreen.position.set(0, 1.38, -0.89)
  windscreen.rotation.x = 0.23
  model.body.add(windscreen)

  const back = numberPlate('KA 00 KL 2026', true)
  back.position.set(0, 0.68, 1.3)
  const front = back.clone()
  front.position.set(0, 0.56, -1.16)
  front.position.z = -1.45
  front.rotation.y = Math.PI
  front.scale.setScalar(0.62)
  model.body.add(back, front)

  addWheel(model, 0, -1.12, 0.12, true)
  addWheel(model, -0.58, 0.88, 0.12, false)
  addWheel(model, 0.58, 0.88, 0.12, false)
  return model
}
