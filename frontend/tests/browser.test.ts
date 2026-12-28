import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browserLink, isAndroid, isInsideApp, isIphone } from '../src/device/browser.ts'

const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0.0'
const ANDROID_APP = 'Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Mobile Safari/537.36'
const CHROME = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15'

test('knows when the game was opened inside another app', () => {
  assert.equal(isInsideApp(INSTAGRAM), true)
  assert.equal(isInsideApp(ANDROID_APP), true)
  assert.equal(isInsideApp(CHROME), false)
  assert.equal(isInsideApp(MAC), false)
})

test('tells phones apart, also an iPad that says it is a Mac', () => {
  assert.equal(isAndroid(CHROME), true)
  assert.equal(isIphone(INSTAGRAM, 5), true)
  assert.equal(isIphone(MAC, 5), true)
  assert.equal(isIphone(MAC, 0), false)
})

test('the Android link opens the same page in the real browser', () => {
  assert.equal(browserLink('https://game.example/?room=team7'), 'intent://game.example/?room=team7#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end')
})
