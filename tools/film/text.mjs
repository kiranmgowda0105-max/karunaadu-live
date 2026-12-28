// Draws every text of the film as a see-through picture, in one font, always in the same place.
// node text.mjs           all texts        node text.mjs how    the moving diagram
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { FFMPEG, OUT, REPO } from './paths.mjs'
import { plan } from './plan.mjs'

const font = (weight) => `@font-face{font-family:Film;font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(`${REPO}frontend/node_modules/@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-latin-${weight}-normal.woff2`).toString('base64')})}`
const css = `${font(400)}${font(700)}
*{box-sizing:border-box;margin:0}html,body{background:transparent}body{width:1920px;height:1080px;font-family:Film;color:#fff8ec;position:relative;overflow:hidden}
.head{position:absolute;left:32px;top:28px;font-weight:700;font-size:48px;line-height:1;padding:17px 28px 21px;border-radius:18px;background:#2b1a2bd9}
.label{position:absolute;right:32px;top:44px;font-size:26px;line-height:1;padding:13px 20px 15px;border-radius:12px;background:#f5c22e;color:#2b1a2b;font-weight:700}
.sub{position:absolute;left:0;right:0;bottom:26px;display:flex;justify-content:center}.sub>div{background:#2b1a2bd9;border-radius:18px;padding:11px 32px 15px;text-align:center}
.sub p{font-weight:700;font-size:37px;line-height:1.3}.sub p i{font-style:normal;color:#ffd36b}.sub span{font-size:30px;line-height:1.25;color:#fff8ecd9}
.big{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;text-shadow:0 3px 26px #1a0e1ae0,0 2px 5px #1a0e1a}
.big h1{font-size:132px;line-height:1.15}.big h2{font-size:54px;color:#ffd36b;margin:20px 0 34px}.big p{font-size:36px;line-height:1.5}.big small{position:absolute;bottom:34px;font-size:20px;opacity:.85}
.window{position:absolute;top:136px;width:912px;height:780px;border-radius:16px;box-shadow:0 0 0 400px #3a2438}
.flow{position:absolute;left:70px;right:70px;top:380px;display:flex;justify-content:space-between;align-items:center}
.box{width:268px;height:210px;border-radius:26px;background:#2b1a2bf0;border:3px solid #ffd36b;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center}
.box b{font-size:36px;line-height:1.15}.box span{font-size:26px;color:#fff8ecd0}.arrow{flex:1;height:6px;border-radius:3px;background:#ffd36b;margin:0 14px;transform-origin:left}
.dot{position:absolute;width:34px;height:34px;border-radius:50%;background:#fff;box-shadow:0 0 26px 9px #ffd36b;margin:-17px}
.made{position:absolute;left:0;right:0;top:690px;text-align:center;font-size:34px;text-shadow:0 2px 14px #000c}`
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
const show = async (html) => { await page.setContent(`<style>${css}</style>${html}`); await page.evaluate(() => Promise.all([400, 700].map((w) => document.fonts.load(`${w} 40px Film`)))) }
const save = async (name, html) => { await show(html); writeFileSync(`${OUT}text/${name}.png`, await page.screenshot({ omitBackground: true })) }

if (process.argv[2] !== 'how') {
  for (const p of plan().list) {
    if (p.head) await save(`${p.id}-head`, `<div class="head">${p.head}</div>`)
    if (p.label) await save(`${p.id}-label`, `<div class="label">${p.label}</div>`)
    for (const [i, one] of (p.say ?? []).entries()) await save(`${p.id}-say${i}`, `<div class="sub"><div><p>${one.who ? `<i>${one.who}:</i> ` : ''}${one.words}</p><span>${one.means}</span></div></div>`)
  }
  await save('title', '<div class="big"><h1>Karunaadu Live</h1></div>')
  await save('end', '<div class="big"><h1>Karunaadu Live</h1><h2>karunaadu-city.onrender.com</h2><p>Free. Plays in your browser.<br>Built with Sarvam AI.</p><small>Map data © OpenStreetMap contributors</small></div>')
  // The frame around the two screens: a hole for each window, everything around it in one colour.
  await page.setContent(`<style>${css}body{background:transparent}</style><svg width="1920" height="1080"><defs><mask id="m"><rect width="1920" height="1080" fill="#fff"/><rect x="32" y="136" width="912" height="780" rx="16"/><rect x="976" y="136" width="912" height="780" rx="16"/></mask></defs><rect width="1920" height="1080" fill="#4a2f45" mask="url(#m)"/></svg>`)
  writeFileSync(`${OUT}text/frame.png`, await page.screenshot({ omitBackground: true }))
} else {
  const boxes = [['Your voice', 'in your language'], ['Saaras', 'speech to text'], ['Sarvam Translate', 'into their language'], ['Bulbul', 'text to speech'], ['Their ears', 'in their language']]
  await show(`<div class="flow">${boxes.map(([name, what], i) => `${i ? '<div class="arrow"></div>' : ''}<div class="box"><b>${name}</b><span>${what}</span></div>`).join('')}</div><div class="dot"></div><div class="made">Spring Boot, WebSockets, Three.js</div>`)
  await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('.box')], arrows = [...document.querySelectorAll('.arrow')], dot = document.querySelector('.dot'), made = document.querySelector('.made')
    const middles = boxes.map((b) => { const r = b.getBoundingClientRect(); return r.left + r.width / 2 }), clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => v * v * (3 - 2 * v)
    window.draw = (t) => {
      boxes.forEach((b, i) => { const v = ease(clamp((t - 0.7 - i * 0.75) / 0.6)); b.style.opacity = v; b.style.transform = `translateY(${(1 - v) * 26}px)` })
      arrows.forEach((a, i) => { a.style.transform = `scaleX(${ease(clamp((t - 1.2 - i * 0.75) / 0.5))})` })
      made.style.opacity = ease(clamp((t - 4.6) / 0.6))
      // The voice travels: it waits a moment in every box.
      const run = ((t - 5) % 3.4) / 0.68, leg = Math.min(4, Math.floor(run)), step = Math.min(1, Math.max(0, (run - leg - 0.35) / 0.65)), on = t > 5 && t < 11.7
      dot.style.opacity = on ? Math.min(1, run * 3, (5 - run) * 2) : 0
      dot.style.left = middles[leg] + ((middles[leg + 1] ?? middles[leg]) - middles[leg]) * ease(step) + 'px'; dot.style.top = '615px'
      boxes.forEach((b, i) => { const near = on ? clamp(1 - Math.abs(parseFloat(dot.style.left) - middles[i]) / 160) : 0; b.style.borderColor = near > 0.3 ? '#fff' : '#ffd36b'; b.style.background = near > 0.3 ? '#5a3a56f5' : '#2b1a2bf0' })
    }
  })
  const out = spawn(FFMPEG, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '30', '-i', '-', '-c:v', 'qtrle', `${OUT}text/how.mov`], { stdio: ['pipe', 'inherit', 'inherit'] })
  for (let i = 0; i < 360; i++) { await page.evaluate((t) => window.draw(t), i / 30); if (!out.stdin.write(await page.screenshot({ omitBackground: true }))) await new Promise((done) => out.stdin.once('drain', done)) }
  out.stdin.end(); await new Promise((done) => out.on('close', done))
}
await browser.close()
