# ಕರುನಾಡು Karunaadu Live

**Don't learn Kannada from an app. Learn it from a Kannadiga.**

A browser game set in Bengaluru. Walk or drive through a realistic version of the real city, go up to a real person,
and talk. Each of you speaks your own language and hears the other in yours. Built for the Sarvam Year-End Hackathon 2026.

## What you can do

- **Talk to real people.** Go near someone, press *Talk*, and they accept or decline. Hold the button and speak.
  They hear your real voice first, then the translation. The words appear above your heads, only for the two of you.
- **Learn three phrases from a local.** They say a phrase and you hear their real voice, then the meaning. You repeat it.
  It counts only when speech-to-text and the local both agree. You get a stamp, and they get Guru points.
- **Explore six real areas**: City Centre, MG Road, Indiranagar, Koramangala, HSR Layout and Majestic.
  Roads and building outlines come from OpenStreetMap. The areas are joined by shortened roads.
- **Get into any vehicle**: walk up to an auto, bike, scooter, car, van or bus and press **F**. The driver steps out with a joke.
  Traffic keeps left and stops at signals. When two players want the same one, the server decides.
- **Meet the street**: gully cricket where you can bat, a wedding, a traffic argument, tea stall gossip and a cow that won't move.
  Tap what people say to see the meaning, then *Say it without help* for Kannada points.
- **Walk with a Kannada Rajyotsava procession**: dollu drums, dancers, yellow-red flags and a decorated truck.
- **Ask for a room in a PG**: the owner sits behind the desk, and tells you about rent, food, advance and gate time.
- **Take a passenger** in your auto. They say in Kannada where they want to go, and you find it on the map.
- **Play nine missions.** Order a filter coffee, bargain for fruit, fix an auto fare, follow Kannada directions, take the bus,
  visit a medical shop, look at a room, rent a PG, make a friend. Each teaches a few phrases. Speak, type or pick, and collect points.
- **Play in eleven languages**: Kannada, Tamil, Telugu, Hindi, English, Malayalam, Marathi, Bengali, Gujarati, Punjabi and Odia.
- **Practise real situations** with a shopkeeper, a student, an office worker or a neighbour: order tea, bargain, ask the way,
  rent a room, see a doctor. Speak or type in your own language, and they answer in Kannada. They are always marked **AI**.
- **Keep your own list** of phrases in *My Kannada*.
- **Listen to the street.** Walk past people and hear them chat in Kannada, with the meaning above their heads.
- **Meet the city**: a cow on the road, sudden rain, a wedding procession, a busy tea stall.

## How Sarvam is used

| Step | Sarvam API | Model |
|---|---|---|
| Your voice becomes text | Speech to text | `saaras:v4` |
| The text is translated between eleven Indian languages | Translate | `sarvam-translate:v1` |
| The translation is spoken | Text to speech | `bulbul:v4-flash` |
| AI people answer you | Chat | `sarvam-105b-conversations` |

The key stays on the server, in the `SARVAM_API_KEY` environment variable. Voices are not saved.

## What makes it different

Translation apps connect phones. Language apps teach you alone. Here you meet a person in a place, and the
Kannada you hear is a real Kannadiga's voice, with the meaning right after it.

## Run it on a laptop

You need Java 27 and Node.js 24.

1. Set `SARVAM_API_KEY` in your environment. Skip this to try it with made-up translations.
2. In `backend`: `.\mvnw.cmd spring-boot:run`. For free, made-up translations, first run `$env:SPRING_PROFILES_ACTIVE = 'fake'`.
3. In `frontend`: `npm install`, then `npm run dev`.
4. Open http://localhost:5173 in two browsers. Use the same room code in both.

Tests: `.\mvnw.cmd test` in `backend`, and `npm test` in `frontend`.

## Connect two phones

Phones only allow the mic on an `https` address, so a small tunnel program gives your laptop one.

1. Once: `winget install Cloudflare.cloudflared`, then open a new terminal.
2. In the project folder: `.\scripts\phone-test.ps1 -Fake` for a free test, or without `-Fake` for real translation.
3. Wait for the address that ends in `.trycloudflare.com`. Open it on both phones and allow the mic.
4. On both phones type a name and the **same room code**. Choose Kannada on one and Hindi or English on the other.
5. If the second person joins right after the first, you start one behind the other and a **Talk to** button shows at once.
   If not, press **Back to start** on both phones, or drive closer. It appears within 8 metres.
6. One person presses it, and the other presses **Accept**.
7. Hold the green button, speak, and let go. Press Ctrl+C on the laptop to stop.

## Read more

- [RECORDING.md](RECORDING.md): how to record the demo video (`?film=1` and `tools/make-video.mjs`)
- [SERVER.md](SERVER.md): how the live server works, and questions about it
- [PROGRESS.md](PROGRESS.md): what is done, what is not checked yet
- [CREDITS.md](CREDITS.md): everything we used. Map data © OpenStreetMap contributors, ODbL

All fixed Kannada lines are in `backend/src/main/resources/kannada-lines.json`. **A fluent speaker still needs to check them.**
