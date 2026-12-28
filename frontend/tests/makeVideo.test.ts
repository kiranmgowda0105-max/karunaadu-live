import assert from 'node:assert/strict'
import { test } from 'node:test'
// @ts-expect-error A plain script without types.
import { drawn, inOrder, readCuts, readSubtitles, seconds } from '../../tools/make-video.mjs'

test('clips are joined by their number, not by the alphabet', () => {
  assert.deepEqual(inOrder(['10-end.mp4', '2-city.MOV', 'notes.txt', '1-lost.webm']).map((clip: { name: string }) => clip.name), ['1-lost.webm', '2-city.MOV', '10-end.mp4'])
  assert.throws(() => inOrder(['city.mp4']), /number/)
})

test('subtitles and cuts are read from plain text, and mistakes name the line', () => {
  assert.equal(seconds('1:05.5'), 65.5)
  assert.deepEqual(readSubtitles('\uFEFF# note\r\n0:05 - 0:09 ಊಟ ಆಯ್ತಾ? - Have you eaten?\r\n'), [{ from: 5, to: 9, words: 'ಊಟ ಆಯ್ತಾ? - Have you eaten?' }])
  assert.throws(() => readSubtitles('0:01 - 0:02 ok\n0:09 - 0:05 no'), /line 2/)
  assert.deepEqual(readCuts('3: 0:02 - 0:14 mute').get(3), { from: 2, to: 14, loud: 0 })
  assert.deepEqual(readCuts('4: x0.5').get(4), { from: 0, to: Infinity, loud: 0.5 })
  assert.match(drawn([{ from: 61, to: 62.5, words: '{\\b1}Hi' }]), /0:01:01\.00,0:01:02\.50,.*\}b1Hi/)
})
