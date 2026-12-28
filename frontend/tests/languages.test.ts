import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { ENGLISH } from '../src/text/english.ts'
import { guessLanguage } from '../src/text/languages.ts'
import { fill } from '../src/text/text.ts'

const resources = new URL('../../backend/src/main/resources/', import.meta.url)
const have = JSON.parse(readFileSync(new URL('languages.json', resources), 'utf8'))
/** Long keyboard help stays in English for now. */
const MAY_BE_ENGLISH = ['helpDrive', 'helpWalk']

test('the game opens in the language of the device', () => {
  assert.equal(guessLanguage(['ta-IN', 'en-US'], have), 'ta-IN')
  assert.equal(guessLanguage(['te'], have), 'te-IN')
  assert.equal(guessLanguage(['or-IN'], have), 'od-IN')
  assert.equal(guessLanguage(['fr-FR', 'hi'], have), 'hi-IN')
  assert.equal(guessLanguage(['fr-FR'], have), 'en-IN')
})

test('names and numbers are filled in', () => {
  assert.equal(fill('{name} has {count}', { name: 'Asha', count: 0 }), 'Asha has 0')
  assert.equal(fill('{name}', {}), '{name}')
})

const parts = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join()

for (const file of readdirSync(new URL('texts/', resources))) {
  test(`${file} has every menu text with its parts`, () => {
    const { ui } = JSON.parse(readFileSync(new URL(`texts/${file}`, resources), 'utf8'))
    for (const [key, english] of Object.entries(ENGLISH)) {
      if (ui[key] === undefined && MAY_BE_ENGLISH.includes(key)) continue
      assert.ok(ui[key]?.trim(), `${key} is missing`)
      assert.equal(parts(ui[key]), parts(english), key)
    }
    assert.deepEqual(Object.keys(ui).filter((key) => !(key in ENGLISH)), [])
  })
}
