import assert from 'node:assert/strict'
import { test } from 'node:test'
import { codeOf } from '../src/device/freshPage.ts'

test('finds the version of a page', () => {
  assert.equal(codeOf('<script type="module" crossorigin src="/assets/index-DXzu0517.js"></script>'), '/assets/index-DXzu0517.js')
  assert.equal(codeOf('https://game.example/assets/index-a_B-9.js'), '/assets/index-a_B-9.js')
  assert.equal(codeOf('<h1>Service waking up</h1>'), null)
})
