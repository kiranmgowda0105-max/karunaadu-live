import assert from 'node:assert/strict'
import { test } from 'node:test'
import { round, tidyAngle } from '../src/game/playerState.ts'

test('headings stay between -PI and PI after many turns', () => {
  assert.ok(Math.abs(tidyAngle(Math.PI * 6 + 0.5) - 0.5) < 1e-9)
  assert.ok(Math.abs(tidyAngle(-Math.PI * 4 - 1) + 1) < 1e-9)
})

test('numbers are short to send, and never -0', () => {
  assert.equal(round(1.23456), 1.235)
  assert.ok(Object.is(round(-0.0001), 0))
})
