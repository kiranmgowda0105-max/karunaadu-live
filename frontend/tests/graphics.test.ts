import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isSoftware } from '../src/device/graphics.ts'

test('computers without a graphics card are recognised', () => {
  assert.ok(isSoftware('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)'))
  assert.ok(isSoftware('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)'))
  assert.ok(isSoftware('llvmpipe (LLVM 15.0.7, 256 bits)'))
  for (const real of ['ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', 'Adreno (TM) 610', 'Apple GPU', 'Mali-G52']) assert.ok(!isSoftware(real), real)
})
