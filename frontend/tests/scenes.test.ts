import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { MOVES } from '../src/game/people/moves.ts'

test('every movement keeps its arms and turns within reason at any time', () => {
  for (const [name, move] of Object.entries(MOVES)) {
    for (let t = 0; t < 20; t += 0.07) {
      const { left, right, lift = 0, turn = 0, head = 0, tool } = move(t)
      for (const direction of [left?.upper, left?.fore, right?.upper, right?.fore, tool]) if (direction) assert.ok(Math.hypot(...direction) > 0.3, `${name} at ${t}`)
      assert.ok(lift >= 0 && lift < 0.2 && Math.abs(turn) < 1.6 && Math.abs(head) < 1.3, `${name} at ${t}`)
    }
  }
})

test('every line that a scene speaks is in the line file and has a saved voice', () => {
  const lines = JSON.parse(readFileSync('../backend/src/main/resources/kannada-lines.json', 'utf8')).lines
  const voices = readdirSync('../backend/src/main/resources/voices')
  for (const file of ['cricket', 'wedding', 'roadside']) {
    const code = readFileSync(`src/game/fun/scenes/${file}.ts`, 'utf8')
    const used = [...code.matchAll(/'((?:slang|cricket|wedding|fight|tea|cow)-[a-z]+)'/g)].map(([, id]) => id)
    assert.ok(used.length > 3)
    for (const id of used) assert.ok(lines[id] && voices.some((name) => name.startsWith(`${id}-`)), id)
  }
})
