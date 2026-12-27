# Big city: report (Dec 27, 2026)

Everything is on the local branch `big-city`. Nothing has been pushed.

## What works

Tested in Microsoft Edge on the laptop. All voice tests used **fake translations**.

| Part | Result |
|---|---|
| Two people: join, ask, decline, accept, talk, type, lose the network, come back, leave | 17 of 17 checks passed in the finished city |
| The same talk on the published build, two phone-sized screens | 4 of 4 checks passed |
| Robot drives between all six areas with auto, scooter and bus | 90 of 90 trips arrived |
| Auto passenger, laptop and phone size | 5 of 5 checks passed on both |
| Talk with an AI person by voice and typing, laptop and phone size | 7 of 7 checks passed on both, with fake answers |
| Street voices | Two people chat in turns when you stand near |
| Traffic, 150 simulated seconds in each of 4 areas | No overlaps, longest wait 14 seconds, 1 of 469 crossings on red |
| Driving at 43 km/h at 14 people | Nobody was touched; the closest was 0.85 m away |
| Unit tests | 48 of 48 on the server, 34 of 34 on the page |

## Speed

| Setting | Result |
|---|---|
| High, this laptop, 1280 x 760 | 55 to 60 fps |
| Low, laptop with its processor slowed 4 times | 28 to 29 fps, and 22 while a new area loads |
| A real phone | **Not tested** |

If a device is slow, the game lowers sharpness, then people and traffic, then how often shadows are drawn.

## What does not work, or was not tested

- **No real phone has been tested**: not the tunnel, the mic, the sound, the speed, or Safari on iPhone.
- **Real Sarvam was not used in the finished city.** All 5 allowed calls are used. After the last one, the instructions to the AI were rewritten, so its real answers still need a check. The street voices have only been heard as a test beep.
- **All Kannada and Hindi lines need a fluent speaker's check**: `kannada-lines.json`, and the shop names in `names.ts`.
- **Learning with a real local is only a free talk.** The three-phrase card with "Correct" and "Again", stamps and Guru points are not built. That is step 4 in CLAUDE.md.
- The realistic people come from a free library. The sarees and veshtis were added by us, and are simple up close.
- The people, photos and sky are about 16 MB. They load while you play, once a week per browser.

## Known bugs and limits

- The first time you come near a new area, the picture can stop for about 0.1 seconds. On a slow phone it can be about 0.3 seconds.
- Traffic, AI people, animals, rain and passengers are different on each player's screen. Only players and their vehicles are shared. Signals follow the clock, so they are nearly the same.
- A tree or lamp can stand between the camera and you.
- Clothes can cut through each other a little when people run.
- Building heights, colours and shops are invented. The six areas are joined by shortened roads, so distances between them are not real.
- Each prepared Kannada line costs credit once, when it is first heard. Run the game on the laptop, then commit `backend/src/main/resources/voices`, and the live server never pays for them.

## Connect two phones

Follow "Connect two phones" in [README.md](README.md). Start with `-Fake`, because it is free. Then try once without it.
