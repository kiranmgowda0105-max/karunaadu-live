import * as THREE from 'three'
import { GLOW, ModelBuilder } from '../modelBuilder.ts'
import { PLAYER_LOOKS } from '../people/looks.ts'
import { addWheel, CHROME, DARK, numberPlate, seatedPerson, startModel } from './model.ts'

/** The body alone, so parked scooters on the street can share it. */
export function scooterBody(color: number) {
  const body = new ModelBuilder()
    .rounded(0, 0.36, -0.08, 0.34, 0.1, 0.62, color, 0.04)
    .rounded(0, 0.56, 0.44, 0.38, 0.42, 0.82, color, 0.13)
    .rounded(0, 0.8, 0.36, 0.3, 0.1, 0.76, DARK, 0.045)
    .rounded(0, 0.66, -0.47, 0.4, 0.66, 0.1, color, 0.05, { rx: 0.2 })
    .rounded(0, 1.02, -0.44, 0.28, 0.2, 0.18, color, 0.07)
    .rounded(0, 0.46, -0.62, 0.17, 0.12, 0.42, color, 0.05)
    .rod(0, 1.06, -0.38, 0.02, 0.66, CHROME, { rz: Math.PI / 2 })
    .rod(0.17, 0.3, 0.6, 0.045, 0.5, CHROME, { rx: Math.PI / 2 })
    .box(0, 0.88, 0.82, 0.3, 0.03, 0.14, CHROME)
  for (const x of [-1, 1]) {
    body
      .rod(x * 0.29, 1.06, -0.38, 0.028, 0.12, DARK, { rz: Math.PI / 2 })
      .rod(x * 0.24, 1.18, -0.42, 0.01, 0.22, DARK, { rz: x * -0.4 })
      .rounded(x * 0.29, 1.29, -0.42, 0.13, 0.09, 0.03, DARK, 0.014)
  }
  return body
}

export function makeScooter(color = 0x2a9696, look = PLAYER_LOOKS[0].look, simple = false) {
  const model = startModel(seatedPerson(0.86, 0.18, look, { helmet: true, simple }), 0.24)
  model.body.add(scooterBody(color).build())
  const lights = new ModelBuilder()
    .add(new THREE.SphereGeometry(0.08, 12, 8), 0, 1.03, -0.53, 0xfff0bd)
    .rounded(0, 0.68, 0.85, 0.18, 0.07, 0.04, 0xff4a30, 0.015)
  model.body.add(lights.build(GLOW))
  const plate = numberPlate('KA 00 SK 0712', false)
  plate.position.set(0, 0.5, 0.88)
  plate.scale.setScalar(0.6)
  model.body.add(plate)
  addWheel(model, 0, -0.64, 0.1, true)
  addWheel(model, 0, 0.56, 0.1, false)
  return model
}
