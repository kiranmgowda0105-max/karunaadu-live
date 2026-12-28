// Draws all moving text of the teaser on see-through pictures. node next/text.mjs <from second> <to second>   or   node next/text.mjs still 3 7 15
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { FFMPEG, OUT, REPO } from '../paths.mjs'
const font = (name, file, w) => `@font-face{font-family:${name};font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(`${REPO}frontend/node_modules/@fontsource/${file}-${w}-normal.woff2`).toString('base64')})}`
const css = [400, 700].map((w) => font('Film', 'noto-sans-devanagari/files/noto-sans-devanagari-latin', w)).join('') + font('Kannada', 'noto-sans-kannada/files/noto-sans-kannada-kannada', 700)
const browser = await chromium.launch({ channel: 'msedge', headless: true }), page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
await page.setContent(`<style>${css}body{margin:0;background:#555}</style><canvas width=1920 height=1080></canvas>`)
await page.evaluate(async () => {
  await Promise.all([document.fonts.load('400 40px Film'), document.fonts.load('700 40px Film'), document.fonts.load('700 40px Kannada', 'ಮೈಸೂರು')])
  const c = document.querySelector('canvas').getContext('2d'), clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => 1 - (1 - clamp(v)) ** 4, back = (v) => { v = clamp(v) - 1; return 1 + 2.4 * v ** 3 + 1.4 * v ** 2 }
  const shadow = (on, size = 26) => { c.shadowColor = on ? '#1a0a1edd' : 'transparent'; c.shadowBlur = on ? size : 0; c.shadowOffsetY = on ? 4 : 0 }
  /** Letters jump up one after another; at the end all fade. */
  function letters(t, words, x, y, size, { color = '#fff8ec', from, to, wait = 0.035, center = false }) {
    if (t < from || t > to) return; c.font = `700 ${size}px Film`; const total = c.measureText(words).width; let at = center ? x - total / 2 : x; const gone = 1 - ease((t - to + 0.35) / 0.35)
    ;[...words].forEach((ch, i) => { const v = (t - from - i * wait) / 0.42, wide = c.measureText(words.slice(0, i + 1)).width - c.measureText(words.slice(0, i)).width; if (v > 0) { c.save(); c.globalAlpha = clamp(v * 2.5) * gone; c.translate(at + wide / 2, y + (1 - back(v)) * size * 0.75); c.scale(1, 0.5 + 0.5 * back(v)); c.fillStyle = color; c.textAlign = 'center'; shadow(true); c.fillText(ch, 0, 0); c.restore() } at += wide })
  }
  /** Kannada letters join, so the whole word slides up from behind a line. */
  function rise(t, words, x, y, size, { font = 'Kannada', color = '#ffd36b', weight = 700, from, to, center = false }) { if (t < from || t > to) return; const v = ease((t - from) / 0.6), gone = 1 - ease((t - to + 0.35) / 0.35); c.save(); c.beginPath(); c.rect(0, y - size * 1.35, 1920, size * 1.95); c.clip(); c.font = `${weight} ${size}px ${font}`; c.globalAlpha = gone; c.textAlign = center ? 'center' : 'left'; c.fillStyle = color; shadow(true); c.fillText(words, x, y + (1 - v) * size * 1.9); c.restore() }
  function pill(t, words, { from, to, right = 44, y = 44 }) { if (t < from || t > to) return; const v = ease((t - from) / 0.5) * (1 - ease((t - to + 0.35) / 0.35)); c.save(); c.globalAlpha = v; c.font = '700 28px Film'; const w = c.measureText(words).width + 48; shadow(false); c.fillStyle = '#f5c22e'; c.beginPath(); c.roundRect(1920 - right - w, y, w, 56, 14); c.fill(); c.fillStyle = '#2b1a2b'; c.fillText(words, 1920 - right - w + 24, y + 38); c.restore() }
  function said(t, who, words, means, from, to) { if (t < from || t > to) return; const v = ease((t - from) / 0.25) * (1 - ease((t - to + 0.25) / 0.25)); c.save(); c.globalAlpha = v; c.font = '700 37px Film'; const a = c.measureText(who + ': ').width, b = c.measureText(words).width; c.font = '400 30px Film'; const w = Math.max(a + b, c.measureText(means).width) + 64; shadow(false); c.fillStyle = '#2b1a2bd9'; c.beginPath(); c.roundRect(960 - w / 2, 936, w, 116, 18); c.fill(); c.textAlign = 'center'; c.fillStyle = '#fff8ecd9'; c.fillText(means, 960, 1030); c.textAlign = 'left'; c.font = '700 37px Film'; c.fillStyle = '#ffd36b'; c.fillText(who + ': ', 960 - (a + b) / 2, 986); c.fillStyle = '#fff8ec'; c.fillText(words, 960 - (a + b) / 2 + a, 986); c.restore() }
  const line = (t, x, y, w, from, to) => { if (t < from || t > to) return; c.save(); c.globalAlpha = 1 - ease((t - to + 0.35) / 0.35); c.fillStyle = '#f5c22e'; shadow(false); c.fillRect(x, y, w * ease((t - from) / 0.7), 7); c.restore() }
  window.draw = (t) => {
    c.clearRect(0, 0, 1920, 1080)
    letters(t, 'Bengaluru is live.', 960, 590, 150, { from: 0.1, to: 2.0, wait: 0.022, center: true })
    said(t, 'Auto driver', 'Elli hogbeku guru?', 'Where do you want to go, boss?', 2.4, 5.4)
    letters(t, 'Next stop?', 960, 330, 190, { from: 6.5, to: 9.9, wait: 0.05, center: true })
    letters(t, 'Across Karnataka.', 960, 330, 150, { from: 10.2, to: 12.95, center: true })
    for (const [at, kannada, english, what] of [[13, 'ಮೈಸೂರು', 'Mysuru', 'The palace, lit up at night'], [21, 'ಹಂಪಿ', 'Hampi', 'A city of stone wakes up'], [29, 'ಮಂಗಳೂರು', 'Mangaluru', 'Boats, beaches and the big blue sea']]) {
      if (t > at && t < at + 8) { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, '#1a0a1ee0'); g.addColorStop(0.45, '#1a0a1e90'); g.addColorStop(1, '#1a0a1e00'); c.save(); c.globalAlpha = ease((t - at - 0.3) / 0.8) * (1 - ease((t - at - 7.6) / 0.35)); c.setTransform(1050, 0, 0, 600, 120, 190); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore() }
      const o = { from: at + 0.5, to: at + 7.95 }
      rise(t, kannada, 70, 170, 118, o); letters(t, english, 70, 282, 92, { ...o, from: at + 0.75 }); line(t, 74, 318, 300, at + 1.1, o.to); rise(t, what, 74, 376, 36, { ...o, font: 'Film', color: '#fff8ec', from: at + 1.3 })
    }
    pill(t, 'Coming next: an early idea, not in the game yet', { from: 10.3, to: 41.9 })
    said(t, 'At the palace', 'Banni, oota maadi!', 'Come, eat with us!', 16.4, 18.9)
    said(t, 'Auto driver', 'Sakkath guru! Banni!', 'Superb, boss! Come on!', 25.9, 28.6)
    said(t, 'At the beach', 'Guru, yen samachara?', 'What’s up, boss?', 30.6, 33.1)
    letters(t, 'New places. New friends.', 960, 200, 100, { from: 37.3, to: 41.9, wait: 0.025, center: true })
    letters(t, 'More Kannada.', 960, 315, 100, { from: 39, to: 41.9, wait: 0.03, center: true, color: '#ffd36b' })
    letters(t, 'Karunaadu Live', 960, 480, 150, { from: 42.2, to: 60, wait: 0.03, center: true })
    rise(t, 'Bengaluru is open now. Free, in your browser.', 960, 570, 42, { font: 'Film', color: '#fff8ec', from: 42.9, to: 60, center: true })
    rise(t, 'karunaadu-city.onrender.com', 960, 660, 58, { font: 'Film', from: 43.3, to: 60, center: true })
    rise(t, 'Built with Sarvam AI', 960, 740, 32, { font: 'Film', color: '#fff8ec', from: 43.7, to: 60, center: true })
    rise(t, 'Mysuru, Hampi and Mangaluru are planned, not playable yet.  Map data © OpenStreetMap contributors', 960, 1040, 22, { font: 'Film', weight: 400, color: '#fff8ec', from: 43.7, to: 60, center: true })
  }
})
const shot = (t) => page.evaluate((t) => { window.draw(t); return document.querySelector('canvas').toDataURL('image/png').slice(22) }, t)
if (process.argv[2] === 'still') for (const t of process.argv.slice(3)) writeFileSync(`${OUT}next/text-${t}.png`, Buffer.from(await shot(+t), 'base64'))
else { const [from, to] = process.argv.slice(2).map(Number), out = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', '30', '-i', '-', '-c:v', 'qtrle', `${OUT}next/text-${from}.mov`], { stdio: ['pipe', 'inherit', 'inherit'] })
  for (let i = from * 30; i < to * 30; i++) if (!out.stdin.write(Buffer.from(await shot(i / 30), 'base64'))) await new Promise((d) => out.stdin.once('drain', d)); out.stdin.end(); await new Promise((d) => out.on('close', d)); console.log('text', from, to) }
await browser.close()
