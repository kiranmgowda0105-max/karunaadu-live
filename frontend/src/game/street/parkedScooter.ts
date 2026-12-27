import { ModelBuilder } from '../modelBuilder.ts'

/** A light copy of the scooter, made once and repeated all over the city. */
export function parkedScooter(color: number) {
  const dark = 0x2a2730
  const chrome = 0xcfc9c0
  const model = new ModelBuilder()
    .box(0, 0.36, -0.08, 0.34, 0.1, 0.62, color)
    .rounded(0, 0.56, 0.44, 0.38, 0.42, 0.82, color, 0.13)
    .box(0, 0.8, 0.36, 0.3, 0.1, 0.76, dark)
    .box(0, 0.66, -0.47, 0.4, 0.66, 0.1, color, { rx: 0.2 })
    .box(0, 1.02, -0.44, 0.26, 0.18, 0.18, color)
    .rod(0, 1.06, -0.38, 0.02, 0.66, chrome, { rz: Math.PI / 2 }, 5)
    .box(0, 1.03, -0.54, 0.13, 0.11, 0.03, 0xfff0bd)
  for (const z of [-0.64, 0.56]) model.rod(0, 0.24, z, 0.24, 0.1, dark, { rz: Math.PI / 2 }, 12).rod(0, 0.24, z, 0.14, 0.12, chrome, { rz: Math.PI / 2 }, 8)
  for (const x of [-0.29, 0.29]) model.box(x, 1.28, -0.42, 0.12, 0.08, 0.03, dark)
  return model.geometry()
}
