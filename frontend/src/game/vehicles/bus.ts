import { GLASS, GLOW, ModelBuilder } from '../modelBuilder.ts'
import { makeSign } from '../signs.ts'
import { PLAYER_LOOKS } from '../people/looks.ts'
import { addWheel, DARK, numberPlate, seatedPerson, startModel } from './model.ts'

const BLUE = 0x2a69a5
const CREAM = 0xf1e6cf

export function makeBus() {
  const model = startModel(seatedPerson(1.35, -3.6, PLAYER_LOOKS[0].look), 0.48)
  model.rider.position.x = 0.65 // In India the driver sits on the right.
  const body = new ModelBuilder()
    .rounded(0, 1.05, 0, 2.5, 1.2, 9.4, BLUE, 0.14)
    .rounded(0, 2.92, 0, 2.5, 0.5, 9.4, CREAM, 0.2)
    .box(0, 1.68, 0, 2.52, 0.1, 9.3, CREAM)
    .box(0, 0.8, 0, 2.53, 0.08, 9.2, CREAM)
    .box(0, 1, 0, 2.2, 0.1, 9, DARK)
    .rounded(0, 3.22, 1.6, 1.4, 0.22, 2.2, CREAM, 0.08)
    .box(0, 0.62, -4.72, 2.3, 0.22, 0.12, DARK)
    .box(0, 0.62, 4.72, 2.3, 0.22, 0.12, DARK)
  for (let z = -4.5; z <= 4.6; z += 1.29) for (const x of [-1.2, 1.2]) body.box(x, 2.2, z, 0.08, 1.05, 0.12, BLUE)
  for (let z = -2.6; z <= 4; z += 1) for (const x of [-0.7, 0.7]) body.rounded(x, 1.65, z, 0.8, 0.6, 0.14, 0x9b4038, 0.05)
  for (const x of [-1, 1]) {
    body.rod(x * 1.25, 2.55, -4.75, 0.02, 0.4, DARK, { rz: x * 0.9 }).rounded(x * 1.42, 2.3, -4.75, 0.16, 0.36, 0.08, DARK, 0.03)
  }
  body.box(-1.255, 1.45, -3.85, 0.03, 1.75, 0.9, 0x223040) // Door on the left, by the footpath.
  model.body.add(body.build())

  const glass = new ModelBuilder()
  for (const x of [-1.21, 1.21]) glass.box(x, 2.2, 0, 0.02, 1, 9.1, 0xffffff)
  glass.box(0, 2.2, -4.62, 2.3, 1.02, 0.03, 0xffffff).box(0, 2.25, 4.62, 2.1, 0.8, 0.03, 0xffffff)
  model.body.add(glass.build(GLASS))

  const lights = new ModelBuilder()
  for (const x of [-1, 1]) lights.rounded(x * 0.95, 0.98, -4.7, 0.34, 0.2, 0.06, 0xfff0bd, 0.03).box(x * 1, 1.05, 4.7, 0.18, 0.32, 0.05, 0xff4a30)
  model.body.add(lights.build(GLOW))

  const front = makeSign('ನಗರ ಬಸ್', 'City Bus', 1.9, 0.42, '#20242c', '#ffc24d')
  front.position.set(0, 2.93, -4.72)
  front.rotation.y = Math.PI
  const back = front.clone()
  back.position.z = 4.72
  back.rotation.y = 0
  const plate = numberPlate('KA 00 NB 0080', true)
  plate.position.set(0, 0.9, 4.72)
  const frontPlate = plate.clone()
  frontPlate.position.z = -4.72
  frontPlate.rotation.y = Math.PI
  model.body.add(front, back, plate, frontPlate)

  for (const x of [-1.08, 1.08]) {
    addWheel(model, x, -2.9, 0.28, true)
    addWheel(model, x, 2.7, 0.28, false)
  }
  return model
}
