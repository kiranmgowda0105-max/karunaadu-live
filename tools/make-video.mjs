// Makes the demo film from your own recordings.
//
//   node tools/make-video.mjs           makes video/karunaadu-live.mp4
//   node tools/make-video.mjs --check   only shows the clips, their order and the total time
//
// It needs ffmpeg:  winget install Gyan.FFmpeg   (then open a new terminal)
//
// The folder video/ is not in Git. The first run makes it for you:
//   video/raw/          your clips. The number at the start of the name is the order: 1-lost.mp4, 2-city.mp4, 10-end.mp4
//   video/narration.*   your voice for the whole film: m4a, mp3, wav, ogg, opus, webm or aac
//   video/subtitles.txt one line for each subtitle:   0:05 - 0:09 Your words
//   video/cuts.txt      if you want only a part of a clip
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const WIDTH = 1920
const HEIGHT = 1080
const RATE = 30
const GOAL = 120
const CLIPS = ['.mp4', '.mov', '.mkv', '.webm', '.m4v']
const VOICES = ['.m4a', '.mp3', '.wav', '.ogg', '.opus', '.webm', '.aac']

const SUBTITLES = `# One line for each subtitle: start - end, then the words. Kannada letters work too.
# Lines that start with # are not shown. These are only an example, so change them to fit your clips.
0:01 - 0:05 You just moved to Bengaluru.
0:06 - 0:11 Everyone is talking. You understand nothing.
0:20 - 0:25 Don't learn Kannada from an app.
0:25 - 0:30 Learn it from a Kannadiga.
`
const CUTS = `# Only if you want a part of a clip. The number of the clip, then start - end inside that clip.
# "x0.5" makes the clip's own sound half as loud, and "mute" turns it off.
# 1: 0:02 - 0:18
# 3: 0:00 - 0:35 x1
# 4: 0:05 - 0:15 mute
`

// --- Reading what you wrote

/** "1:05", "65" or "1:05.5" in seconds. */
export function seconds(words) {
  if (!/^(\d+:)?\d+(\.\d+)?$/.test(words)) throw new Error(`"${words}" is not a time. Write it like 0:05`)
  return words.split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
}

const lines = (file) => file.replace(/^\uFEFF/, '').split(/\r?\n/).map((line, i) => [line.trim(), i + 1]).filter(([line]) => line && !line.startsWith('#'))
const RANGE = String.raw`([\d:.]+)\s*(?:-|–|—|to)\s*([\d:.]+)`

export function readSubtitles(file) {
  return lines(file).map(([line, number]) => {
    const found = line.match(new RegExp(`^${RANGE}\\s+(.+)$`))
    if (!found) throw new Error(`subtitles.txt, line ${number}: write it like  0:05 - 0:09 Your words`)
    const [from, to] = [seconds(found[1]), seconds(found[2])]
    if (to <= from) throw new Error(`subtitles.txt, line ${number}: the end must be after the start`)
    return { from, to, words: found[3] }
  })
}

export function readCuts(file) {
  const cuts = new Map()
  for (const [line, number] of lines(file)) {
    const found = line.match(new RegExp(`^(\\d+)\\s*:\\s*(?:${RANGE})?\\s*(mute|x[\\d.]+)?$`))
    if (!found) throw new Error(`cuts.txt, line ${number}: write it like  3: 0:02 - 0:14`)
    const [from, to] = found[2] ? [seconds(found[2]), seconds(found[3])] : [0, Infinity]
    if (to <= from) throw new Error(`cuts.txt, line ${number}: the end must be after the start`)
    cuts.set(Number(found[1]), { from, to, loud: found[4] === 'mute' ? 0 : found[4] ? Number(found[4].slice(1)) : 1 })
  }
  return cuts
}

/** 2-city comes before 10-end, which the alphabet would do the other way round. */
export function inOrder(names) {
  const clips = names.filter((name) => CLIPS.includes(extname(name).toLowerCase()))
  const wrong = clips.filter((name) => !/^\d+/.test(name))
  if (wrong.length) throw new Error(`These clips need a number at the start of their name: ${wrong.join(', ')}`)
  return clips.map((name) => ({ name, number: parseInt(name, 10) })).sort((a, b) => a.number - b.number || a.name.localeCompare(b.name))
}

const clock = (time) => `${Math.floor(time / 3600)}:${String(Math.floor(time / 60) % 60).padStart(2, '0')}:${(time % 60).toFixed(2).padStart(5, '0')}`

/** The subtitle format that ffmpeg draws. Nirmala UI is on every Windows computer and has both English and Kannada letters. */
export function drawn(subtitles) {
  const safe = (words) => words.replace(/[{}\\]/g, '')
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${WIDTH}
PlayResY: ${HEIGHT}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Words,Nirmala UI,58,&H00FFFFFF,&H00FFFFFF,&H00281A20,&H78000000,-1,0,0,0,100,100,0,0,1,4,2,2,180,180,64,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${subtitles.map(({ from, to, words }) => `Dialogue: 0,${clock(from)},${clock(to)},Words,,0,0,0,,{\\fad(120,120)}${safe(words)}`).join('\n')}
`
}

// --- ffmpeg

function findFfmpeg() {
  for (const name of [process.env.FFMPEG, 'ffmpeg'].filter(Boolean)) if (spawnSync(name, ['-version']).status === 0) return name
  throw new Error('ffmpeg was not found. Run:  winget install Gyan.FFmpeg   Then open a new terminal and try again.')
}

let ffmpeg = ''

function run(args, cwd, onTime) {
  return new Promise((done, fail) => {
    const child = spawn(ffmpeg, ['-hide_banner', '-nostdin', '-y', ...args], { cwd })
    let told = ''
    child.stderr.on('data', (data) => {
      told = (told + data).slice(-6000)
      const time = String(data).match(/time=(\d+):(\d+):([\d.]+)/)
      if (time) onTime?.(Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]))
    })
    child.on('error', fail)
    child.on('close', (code) => (code === 0 ? done(told) : fail(new Error(`ffmpeg stopped:\n${told.split('\n').slice(-12).join('\n')}`))))
  })
}

/** How long a file is and what is inside. ffmpeg prints this when it opens a file. */
function look(file) {
  const told = String(spawnSync(ffmpeg, ['-hide_banner', '-i', file]).stderr)
  const found = told.match(/Duration: (\d+):(\d+):([\d.]+)/)
  let length = found ? Number(found[1]) * 3600 + Number(found[2]) * 60 + Number(found[3]) : 0
  if (!length) {
    // Recordings made in a browser don't say how long they are, so read them to the end.
    const all = String(spawnSync(ffmpeg, ['-hide_banner', '-i', file, '-c', 'copy', '-f', 'null', '-']).stderr)
    const last = [...all.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1)
    if (last) length = Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3])
  }
  return { length, picture: /Stream .*Video:/.test(told), sound: /Stream .*Audio:/.test(told) }
}

/** Every clip becomes the same kind of file, so they can be joined. A phone clip gets a blurred copy of itself on both sides. */
function prepare(clip, to) {
  const { from, length, loud, sound, file } = clip
  const picture = `[0:v:0]fps=${RATE},split[a][b];`
    + `[a]scale=${WIDTH / 4}:${HEIGHT / 4}:force_original_aspect_ratio=increase,crop=${WIDTH / 4}:${HEIGHT / 4},boxblur=8:2,eq=brightness=-0.12,scale=${WIDTH}:${HEIGHT}[back];`
    + `[b]scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease:force_divisible_by=2[front];`
    + `[back][front]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop=-1[v];`
  // Short fades, so that no cut makes a click.
  const voice = sound
    ? `[0:a:0]aresample=48000:async=1,aformat=channel_layouts=stereo,volume=${loud},afade=t=in:d=0.04,afade=t=out:st=${Math.max(0, length - 0.06).toFixed(3)}:d=0.06,apad[a1]`
    : 'anullsrc=r=48000:cl=stereo[a1]'
  return run(['-ss', String(from), '-i', file, '-filter_complex', picture + voice, '-map', '[v]', '-map', '[a1]', '-t', length.toFixed(3),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-video_track_timescale', '90000', '-c:a', 'pcm_s16le', '-f', 'matroska', to])
}

async function main() {
  const home = resolve(fileURLToPath(import.meta.url), '..', '..', 'video')
  const folder = process.env.VIDEO_FOLDER ? resolve(process.env.VIDEO_FOLDER) : home
  const [raw, work] = [join(folder, 'raw'), join(folder, 'work')]
  const isNew = !existsSync(raw)
  for (const each of [raw, work]) mkdirSync(each, { recursive: true })
  for (const [name, text] of [['subtitles.txt', SUBTITLES], ['cuts.txt', CUTS]]) if (!existsSync(join(folder, name))) writeFileSync(join(folder, name), text)
  if (isNew) console.log(`Made ${folder} for you.`)

  ffmpeg = findFfmpeg()
  const files = inOrder(readdirSync(raw))
  if (!files.length) throw new Error(`Put your clips into ${raw}, with names like 1-lost.mp4 and 2-city.mp4, and run this again.`)
  const cuts = readCuts(readFileSync(join(folder, 'cuts.txt'), 'utf8'))
  for (const number of cuts.keys()) if (!files.some((each) => each.number === number)) throw new Error(`cuts.txt has clip ${number}, but there is no such clip in video/raw.`)

  let total = 0
  const clips = files.map(({ name, number }) => {
    const file = join(raw, name)
    const inside = look(file)
    if (!inside.picture || !inside.length) throw new Error(`${name} has no picture that ffmpeg can read.`)
    const cut = cuts.get(number) ?? { from: 0, to: Infinity, loud: 1 }
    const length = Math.min(cut.to, inside.length) - cut.from
    if (length < 0.2) throw new Error(`cuts.txt: clip ${number} is only ${inside.length.toFixed(1)} seconds long.`)
    console.log(`${clock(total).slice(2, 7)}  ${name}  ${length.toFixed(1)} s${inside.sound ? '' : '  (no sound)'}`)
    total += length
    return { ...cut, name, file, length, sound: inside.sound }
  })

  const voice = readdirSync(folder).find((name) => /^narration\./i.test(name) && VOICES.includes(extname(name).toLowerCase()))
  const voiceLength = voice ? look(join(folder, voice)).length : 0
  console.log(voice ? `Narration: ${voice}, ${voiceLength.toFixed(1)} s` : 'No narration yet (video/narration.m4a).')
  // If you talk longer than the clips, the last picture stays until you are done.
  const end = Math.max(total, voiceLength ? voiceLength + 0.5 : 0)
  const subtitles = readSubtitles(readFileSync(join(folder, 'subtitles.txt'), 'utf8'))
  const late = subtitles.filter(({ from }) => from >= end)
  console.log(`Subtitles: ${subtitles.length}${late.length ? `, but ${late.length} start after the end of the film` : ''}`)
  console.log(`The film: ${Math.floor(end / 60)}:${String(Math.round(end % 60)).padStart(2, '0')}`)
  if (Math.abs(end - GOAL) > 20) console.log(`About 2 minutes is the goal. ${end > GOAL ? 'Use video/cuts.txt to make clips shorter.' : 'There is room for more.'}`)
  if (process.argv.includes('--check')) return

  // A clip that did not change since the last time is not prepared again.
  const names = []
  for (const [i, clip] of clips.entries()) {
    const name = `${String(i + 1).padStart(2, '0')}.mkv`
    const { size, mtimeMs } = statSync(clip.file)
    const stamp = JSON.stringify([clip.name, size, mtimeMs, clip.from, clip.length, clip.loud])
    const note = join(work, `${name}.txt`)
    if (!existsSync(join(work, name)) || !existsSync(note) || readFileSync(note, 'utf8') !== stamp) {
      console.log(`Preparing ${clip.name}...`)
      await prepare(clip, join(work, `new-${name}`))
      renameSync(join(work, `new-${name}`), join(work, name))
      writeFileSync(note, stamp)
    }
    names.push(name)
  }
  writeFileSync(join(work, 'list.txt'), names.map((name) => `file '${name}'`).join('\n'))
  writeFileSync(join(work, 'subtitles.ass'), drawn(subtitles))

  const film = join(folder, 'karunaadu-live.mp4')
  const picture = `[0:v]tpad=stop_mode=clone:stop=-1,ass=subtitles.ass,fade=t=in:d=0.4,fade=t=out:st=${Math.max(0, end - 0.6).toFixed(2)}:d=0.6[v];`
  // While you speak, the sound of the clips becomes quieter by itself.
  const sound = voice
    ? '[1:a]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-2:LRA=9,aresample=48000,apad,asplit[say][key];[0:a]apad[clips];'
      + '[clips][key]sidechaincompress=threshold=0.02:ratio=9:attack=80:release=600[low];[low][say]amix=inputs=2:duration=longest:normalize=0,alimiter=limit=0.93[a]'
    : '[0:a]apad,alimiter=limit=0.93[a]'
  await run(['-f', 'concat', '-safe', '0', '-i', 'list.txt', ...(voice ? ['-i', join(folder, voice)] : []), '-filter_complex', picture + sound, '-map', '[v]', '-map', '[a]',
    '-t', end.toFixed(3), '-r', String(RATE), '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-threads', String(Math.max(2, cpus().length - 2)),
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-map_metadata', '-1', 'film.mp4'], work,
  (time) => process.stdout.write(`\rMaking the film... ${Math.min(100, Math.round((time / end) * 100))}% `))
  renameSync(join(work, 'film.mp4'), film)
  console.log(`\nDone: ${film} (${(statSync(film).size / 1e6).toFixed(0)} MB)`)
}

// Only when it is started by name, so the tests can use the parts above.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((problem) => {
    console.error(`\n${problem.message}`)
    process.exitCode = 1
  })
}
