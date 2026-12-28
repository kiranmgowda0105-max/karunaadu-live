// Makes the voices of the film with Bulbul, once. A voice that exists is never made again.
// node voices.mjs          shows what is missing
// node voices.mjs --make   asks Sarvam, one call for each character
import { existsSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { ff, OUT } from './paths.mjs'

/** All lines of a character are in one call, with a long pause between them. cut.mjs takes them apart. */
export const PEOPLE = {
  driver: { speaker: 'darshan_kn_customer', language: 'kn-IN', lines: { ask: 'ಎಲ್ಲಿ ಹೋಗ್ಬೇಕು ಗುರು?', great: 'ಸಕ್ಕತ್ ಗುರು! ಬನ್ನಿ!' } },
  // He speaks Kannada like someone from Lucknow, so his Kannada is written in Hindi letters.
  aman: { speaker: 'manan_hi_conversational', language: 'hi-IN', lines: { oota: 'ऊटा?', metro: 'नमस्ते! मेट्रो स्टेशन कहाँ है?', much: 'इदु एष्टु?', less: 'स्वल्पा कडिमे माडि!' } },
  kavya: { speaker: 'spoorthi_kn_customer', language: 'kn-IN', lines: { straight: 'ನೇರ ಹೋಗಿ, ಐದು ನಿಮಿಷ ಅಷ್ಟೇ.', much: 'ಇದು ಎಷ್ಟು?', less: 'ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ.' } },
}

const key = () => process.env.SARVAM_API_KEY || String(spawnSync('powershell', ['-NoProfile', '-Command', "[Environment]::GetEnvironmentVariable('SARVAM_API_KEY','User')"]).stdout).trim()

if (process.argv[1]?.endsWith('voices.mjs')) {
  for (const [name, { speaker, language, lines }] of Object.entries(PEOPLE)) {
    const file = `${OUT}voices/${name}.wav`
    if (existsSync(file)) { console.log(name, 'exists'); continue }
    if (!process.argv.includes('--make')) { console.log(name, 'is missing'); continue }
    const reply = await fetch('https://api.sarvam.ai/text-to-speech', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'api-subscription-key': key() },
      body: JSON.stringify({ text: Object.values(lines).join('\n\n'), language_code: language, model: 'bulbul:v4-flash', speaker, speech_sample_rate: 48000, output_audio_codec: 'wav', pace: 0.95 }),
    })
    const body = await reply.json()
    if (!reply.ok) { console.log(name, 'failed', reply.status, body?.error?.message); break }
    writeFileSync(file, Buffer.from(body.audios.join(''), 'base64'))
    console.log(name, 'made, parts:', body.audios.length)
  }
  for (const name of Object.keys(PEOPLE)) if (existsSync(`${OUT}voices/${name}.wav`)) {
    const told = ff(['-i', `${OUT}voices/${name}.wav`, '-af', 'silencedetect=noise=-38dB:d=0.22', '-f', 'null', '-']).stderr
    console.log(name, told.match(/Duration: [\d:.]+/)[0], [...told.matchAll(/silence_(start|end): ([\d.]+)/g)].map((m) => `${m[1][0]}${(+m[2]).toFixed(2)}`).join(' '))
  }
}
