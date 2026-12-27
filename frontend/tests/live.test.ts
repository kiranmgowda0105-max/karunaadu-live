import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SpotList } from '../src/live/messages.ts'
import { SpotTrack } from '../src/live/spotTrack.ts'
import { toWav } from '../src/live/wav.ts'

const spot = (x: number, heading = 0, speed = 10): SpotList => ['1', x, 0, heading, speed, 'driving', 'auto']

test('another player moves smoothly between two updates', () => {
  const track = new SpotTrack()
  for (let i = 0; i <= 5; i++) track.add(spot(i), 1000 + i * 100)
  assert.equal(track.at(1450).x, 3)
  assert.ok(Math.abs(track.at(1500).x - 3.5) < 1e-9)
})

test('turning goes the short way round', () => {
  const track = new SpotTrack()
  track.add(spot(0, 3.1), 1000)
  track.add(spot(0, -3.1), 1100)
  assert.ok(Math.abs(track.at(1200).heading) > 3.1)
})

test('a jump on the map is not drawn as very fast driving', () => {
  const track = new SpotTrack()
  track.add(spot(0), 1000)
  track.add(spot(500), 1100)
  assert.equal(track.at(1150).x, 500)
})

test('a player whose updates stop is drawn standing still', () => {
  const track = new SpotTrack()
  track.add(spot(5), 1000)
  assert.deepEqual([track.at(3000).x, track.at(3000).speed], [5, 0])
})

test('starting again after a pause does not jump', () => {
  const track = new SpotTrack()
  track.add(spot(0), 1000)
  track.add(spot(1), 9000)
  assert.equal(track.at(9050).x, 0)
  assert.ok(Math.abs(track.at(9100).x - 0.5) < 1e-9)
})

test('a WAV file has the right header and size', () => {
  const view = new DataView(toWav(new Float32Array([0, 1, -1, 2])))
  assert.equal(view.byteLength, 52)
  assert.equal(String.fromCharCode(view.getUint8(0), view.getUint8(8)), 'RW')
  assert.equal(view.getUint32(24, true), 16000)
  assert.equal(view.getInt16(46, true), 32767)
  assert.equal(view.getInt16(50, true), 32767)
})
