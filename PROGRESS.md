# Progress

Last update: December 28, 2026.

## Done

| Phase | What works |
|---|---|
| Smoother phones | On a phone-sized window with the processor slowed 4 times, the busy areas went from about 21-26 to 34-42 pictures a second while loading, and 48-58 when settled. |
| 1. One link everywhere | One address serves the page, the API and the WebSocket. The page waits while a sleeping server wakes up, reconnects by itself, explains a blocked mic, and offers typing. |
| 2. Languages | Eleven languages, all in `backend/src/main/resources/languages.json` and `texts/`. Kannada is always the language you learn. |
| 3. Missions and score | Free Roam and Missions, with a button to switch at any time. Eight missions with four phrases or so each. |

## How missions work

- `missions.json` holds the eight missions. `kannada-lines.json` holds their Kannada lines.
- The server checks every answer, gives the points and says when a mission is done. The page only shows it.
- Points for a phrase: 30 when spoken right the first time, 20 on a later try, 15 when typed, 10 or 5 when picked from three.
- In *Ask the way* the server chooses the direction, and the page tells it which corner you walked to.
- There is no database. Your best scores are kept in your browser on a card with the server's signature, so nobody can write their own score.

## Blocked, needs Kiran

- **Put it online.** Nothing after commit `0451e53` is on GitHub or Render yet.
- **`SCORE_SECRET` on Render.** It is in `render.yaml`, but Render only creates it after a Blueprint sync, or when typed in by hand.
  Without it, old scores stop counting each time the server restarts.
- **Mission voices.** The new mission lines have no saved voice files. Until they are made once and committed,
  each line costs one text-to-speech call after every server start.
- **The task text stopped at mission 4.** Missions 5 to 8 (bus, medical shop, room, new friend) were our choice.
  Any phase after 3 is not started.

## Not checked yet

- A real phone, an iPhone, Safari and Firefox. All tests ran in Edge on a laptop, at laptop and phone sizes.
- The Kannada lines, by a fluent speaker. The ten translated menus, by people who speak those languages.
- Real Sarvam answers for missions and for the eight new languages. Tests used made-up replies to save credit.
  So how well real speech is matched to the phrases is still unknown.
- Error messages from the server and the jobs of AI people are still in English.

## Not built

- The three-phrase card with a real local (Correct / Again, stamps and Guru points) from step 4 of `CLAUDE.md`.
