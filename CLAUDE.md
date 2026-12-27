# Karunaadu Live (working name)

A browser game set in Bengaluru where real people hang out, and a newcomer can
walk up to a local and learn Kannada from them, with live voice translation.

**Pitch:** Don't learn Kannada from an app. Learn it from a Kannadiga.

Built for the Sarvam Year-End Hackathon 2026. Planned track: Open Initiative.

## Deadline

- Submissions close at 12 AM IST on Dec 30, 2026. Dec 29 is the last full day.
- Target: main features working by the night of Dec 28. Dec 29 is for testing,
  polish, README, demo video and submission. Submit by 10 PM on Dec 29.

## How to work with me

- I am a CSE student and I must be able to explain every part of this project.
- Build one small piece at a time. Run it before starting the next piece.
- Before writing code, say in 3-5 lines what you will build and why.
- After writing it, explain the important parts simply.
- **The Spring Boot live server is mine to learn.** Guide me through it: explain
  the design, give me a small part to write, then review it. Don't silently
  generate all of it.
- You can do most of the 3D scene, setup, Sarvam calls and boilerplate.
- If I ask for something outside "Build now", remind me of the deadline first.

## Stack

- `frontend/`: React, Vite, TypeScript, Three.js
- `backend/`: Java, Spring Boot, WebSockets
- PostgreSQL for saved data (add it only when step 4 needs it)
- Sarvam APIs for speech and translation
- No Unreal Engine, no Unity

## Build now, in this order

1. **Voice test.** Two browser tabs in one room. Tab A speaks Hindi, tab B hears
   Kannada, and the reverse. Plain page, no 3D. Nothing else starts until this works.
2. **Bengaluru scene.** Low-poly toy 3D: sunset light, light fog, Vidhana
   Soudha-style landmark, trees, Kannada signboards. Three vehicles: auto, scooter,
   city bus. One shared driving code; only the numbers differ (speed, turning, weight).
3. **Live players.** Send positions about 10 times a second and smooth the movement
   between updates. Show each player's name, language and role above them.
4. **Learn from a local.** The flow is described below.
5. **Deploy** with HTTPS, because browsers block the mic without it.

## Not now

Other districts, realistic city, heavy traffic, crashes, indoor areas, logins,
more vehicles, leaderboards. Mysuru, Hampi and Mangaluru come after the hackathon.

## Roles

- **Explorer:** drives around and talks to anyone, with translation
- **Newcomer:** wants to learn Kannada
- **Local:** speaks Kannada and can teach; shown with a green mic

## The main flow: learn from a local

1. The newcomer sees which locals are online and free.
2. They click a local's mic. The local gets a request and can accept or decline.
3. A private talk opens with a card of 3 phrases.
4. The local says a phrase. The newcomer hears the real Kannada voice first, then
   the meaning in their own language.
5. The newcomer repeats it. Speech-to-text checks the words, and the local presses
   "Correct" or "Again". Both must agree before the phrase counts as learned.
6. After 3 phrases, the newcomer gets a stamp and the local gets Guru points.

If no local is online, offer an AI local that is **clearly labelled as AI**.

The server decides requests, busy/free state, learned phrases, stamps and points.
AI never decides them.

First 3 phrases (a fluent Kannada speaker must check these before the demo):

- "Eshtu?" - How much?
- "Swalpa kadime maadi" - Please reduce it a little
- "Dhanyavaadagalu" - Thank you

## Voice pipeline

Hold to talk, record a short clip, send it to the backend, then:
speech to text -> translate -> text to speech -> send to the other player.

- It is push-to-talk, not a live call. Show "translating..." while waiting.
- Log how long each step takes.

Known Sarvam facts, read from the docs on Dec 27, 2026:

- Speech to text: `POST https://api.sarvam.ai/speech-to-text`, multipart form
- Auth header: `api-subscription-key`
- Fields: `file`, `model=saaras:v4`, `mode`, `language_code` (`kn-IN`, `hi-IN`, `en-IN`)
- Max 30 seconds per clip. WebM, WAV, MP3 and M4A are accepted.
- Pay-as-you-go limits: speech-to-text 150 requests/min, text-to-speech 150/min,
  translation 60/min

**Do not guess** the translation or text-to-speech request format. Read
https://docs.sarvam.ai first.

## Safety

- Block, Report and Leave buttons in every talk.
- Check the text of each clip before delivering it. Don't deliver abusive messages.
- Tell players that their voice is sent to Sarvam for translation.
- Don't store audio.
- Warn players not to share phone numbers or addresses.

## Secrets

- The Sarvam key lives only in the `SARVAM_API_KEY` environment variable, and only
  the backend uses it. Never put it in the frontend, code, logs or commits.
- Create `.gitignore` before the first commit, including `.env`.

## Originality

- All models, signs and sounds are made by us or properly licensed.
- Don't copy anything from benglooru.com or other games.
- No real logos (BMTC, Namma Metro, Swiggy, Ola). Use invented names.
- Record every library, font and sound in `CREDITS.md` with its link and licence.
- If OpenStreetMap data is ever used, credit it.

## Hackathon checklist

- [ ] Public GitHub repo
- [ ] Commit every day
- [ ] README: what it is, how to run it, how Sarvam is used, what makes it different
- [ ] Live link
- [ ] Demo video that opens with two people talking, not with driving
- [ ] 5-6 classmates online as locals for testing and the demo
- [ ] Final submission details checked on the hackathon Discord
