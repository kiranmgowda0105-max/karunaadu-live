import * as THREE from 'three'
import { GLOW, ModelBuilder } from '../modelBuilder.ts'
import { PLAYER_LOOKS } from '../people/looks.ts'
import { addWheel, CHROME, DARK, numberPlate, seatedPerson, startModel } from './model.ts'

const ENGINE = 0x6d6f73

/** An ordinary motorbike with a round tank. An invented shape. */
function bikeBody(color: number) {
  const body = new ModelBuilder()
    // Tank, seat and tail.
    .add(new THREE.SphereGeometry(0.2, 14, 10).scale(0.8, 0.72, 1.45), 0, 0.84, -0.18, color)
    .rounded(0, 0.82, 0.32, 0.26, 0.09, 0.66, DARK, 0.04)
    .rounded(0, 0.76, 0.56, 0.2, 0.14, 0.42, color, 0.05, { rx: -0.16 })
    // Engine with its fins, and the frame around it.
    .rounded(0, 0.42, -0.06, 0.28, 0.3, 0.36, ENGINE, 0.06)
    .rod(0, 0.62, -0.1, 0.1, 0.2, CHROME, { rx: 0.2 }, 12)
    .rod(0, 0.55, -0.36, 0.022, 0.6, DARK, { rx: 0.5 })
    .rod(0, 0.52, 0.32, 0.022, 0.62, DARK, { rx: -0.7 })
    .rod(0.17, 0.33, 0.36, 0.045, 0.72, CHROME, { rx: Math.PI / 2 - 0.08 }, 10)
    // Fork, handlebar, lamp and mudguards.
    .rod(0, 1.03, -0.42, 0.018, 0.68, CHROME, { rz: Math.PI / 2 })
    .rounded(0, 0.62, -0.66, 0.13, 0.05, 0.4, color, 0.02).rounded(0, 0.63, 0.66, 0.14, 0.05, 0.4, color, 0.02)
    .rod(0, 0.9, -0.5, 0.1, 0.12, DARK, { rx: Math.PI / 2 }, 14)
  for (const x of [-1, 1]) {
    body.rod(x * 0.09, 0.62, -0.56, 0.02, 0.72, CHROME, { rx: 0.34 }).rod(x * 0.11, 0.52, 0.52, 0.02, 0.44, CHROME, { rx: -0.2 })
      .rod(x * 0.3, 1.03, -0.42, 0.026, 0.12, DARK, { rz: Math.PI / 2 }).rounded(x * 0.3, 1.22, -0.44, 0.12, 0.08, 0.03, DARK, 0.014)
      .rod(x * 0.26, 1.13, -0.43, 0.009, 0.18, DARK, { rz: x * -0.4 })
  }
  return body
}

export const BIKE_COLORS = [0x23262c, 0xa52a2a, 0x2f4f7f]

/** A light copy for the kerb, made once and repeated all over the city. */
export function parkedBike(paint: number) {
  const model = bikeBody(BIKE_COLORS[paint])
  for (const z of [-0.7, 0.62]) model.rod(0, 0.3, z, 0.3, 0.09, DARK, { rz: Math.PI / 2 }, 14).rod(0, 0.3, z, 0.19, 0.11, CHROME, { rz: Math.PI / 2 }, 10)
  return model.geometry()
}

export function makeBike(color = BIKE_COLORS[0], look = PLAYER_LOOKS[0].look, simple = false) {
  const model = startModel(seatedPerson(0.84, 0.2, look, { helmet: true, simple }), 0.3)
  model.body.add(bikeBody(color).build())
  model.body.add(new ModelBuilder().ball(0, 0.9, -0.55, 0.085, 0xfff0bd).rounded(0, 0.76, 0.79, 0.14, 0.06, 0.04, 0xff4a30, 0.015).build(GLOW))
  const plate = numberPlate('KA 00 BK 0404', false)
  plate.position.set(0, 0.6, 0.87)
  plate.scale.setScalar(0.55)
  model.body.add(plate)
  addWheel(model, 0, -0.7, 0.09, true)
  addWheel(model, 0, 0.62, 0.1, false)
  return model
}
