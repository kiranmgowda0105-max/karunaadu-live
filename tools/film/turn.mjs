// node turn.mjs   Aman with his bag from six sides, joined into video/film/turn.jpg
import { writeFileSync } from 'node:fs'
import { ff, OUT } from './paths.mjs'
import { openStage } from './rig.mjs'
const { browser, page } = await openStage({ width: 900, height: 900, sharp: 1.5 })
await page.evaluate(() => { const S = film.setup; film.shots.turn = { seconds: 9, seed: 5, async setup() { const k = S.kerb('koramangala', 6.4), me = S.spot(k, 0, -1.5); S.g.teleport(me); await S.settle(30); S.aman(me); return { warm: 20, each() { S.keepClear(me, 5) }, cam: (t) => { const a = me.heading + [0, 0.7, 1.45, -0.8, 2.5, 3.14][Math.min(5, Math.floor(t))], far = 1.7; return [[me.x + Math.sin(a) * far, 1.45, me.z + Math.cos(a) * far], [me.x, 1.2, me.z], 36] } } } } })
await page.evaluate(() => film.start('turn'))
const files = []
for (let i = 0; i < 6; i++) { const data = await page.evaluate((t) => film.jumpTo(t), i + 0.5); files.push(`${OUT}shots/turn-${i}.jpg`); writeFileSync(files[i], Buffer.from(data, 'base64')) }
await browser.close()
ff([...files.flatMap((f) => ['-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}]scale=900:900[v${i}]`).join(';')};${files.map((_, i) => `[v${i}]`).join('')}xstack=inputs=6:layout=0_0|900_0|1800_0|0_900|900_900|1800_900`, '-frames:v', '1', '-q:v', '3', `${OUT}turn.jpg`])
