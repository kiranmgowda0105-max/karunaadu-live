# How the live server works

The server is one Spring Boot program. It does three jobs:

1. It sends the game page to the browser.
2. It keeps the live city: who is in a room, where they are, and who is talking to whom.
3. It is the only part that talks to Sarvam, so the Sarvam key never leaves it.

## The big picture

```
Phone A  <--- one open line (WebSocket) --->  Server  <--- one open line --->  Phone B
                                                |
                                                +---> Sarvam (speech to text, translate, text to speech)
```

A normal web request is like a letter: you ask, you get one answer, and it is over.
A **WebSocket** is like a phone call: the line stays open and both sides can speak at any time.
A live game needs that, because the server must tell you things you did not ask for, such as "someone moved".

## The classes, in the order a message meets them

| Class | Think of it as | What it does |
|---|---|---|
| `WebSocketConfig` | The address board | Says that `/ws/city` goes to `CitySocketHandler` |
| `CitySocketHandler` | The front desk | Reads each message, checks every value, then calls `City` or `CityTalk` |
| `City` | The city's record book | Rooms, players, positions, requests, talks and blocks |
| `Player` | One page in the book | One person: name, language, position, partner |
| `Connection` | One phone line | A queue of messages to one browser, sent in order by its own light thread |
| `CityTalk` | The interpreter's office | Takes one message from a talk, has it checked and translated, and delivers it |
| `VoiceTranslator` | The interpreter | Runs the three steps and logs how long each one takes |
| `SarvamClient` | The only one with the key | Sends the requests to Sarvam |
| `TextSafety` | The guard | Stops messages with words from `blocked-words.txt` |
| `VoiceLimiter` | The cashier | Stops us from spending too much Sarvam credit |
| `KannadaLines` | The phrase book | Gives the page the fixed Kannada lines, and makes the voice of each line once |
| `AiTalkController` | The AI desk | Receives what you say to an AI person, as text or voice |
| `AiTalk` | The AI person's memory | Remembers the last few messages, asks Sarvam's chat model for an answer, and uses a prepared line if that fails |
| `KannadaSpelling` | The spelling helper | Writes Kannada words in English letters when the AI forgot to |
| `BigFiles` | The storeroom | Lets browsers keep the 3D people and photos for a week |

## What happens, step by step

### 1. You enter

The page sends `join` with your name, language, room code, look and position.
The front desk checks all of it. `City` adds you to the room (20 people at most),
sends you everyone who is already there, and tells them about you.

The page also sends a secret **ticket**. It proves that you are the same player if your connection breaks.

### 2. You move

- Your page sends your position up to 10 times a second, and only when it changed.
- The server only **remembers** the newest position. It does not pass it on at once.
- 10 times a second, a timer puts everyone who moved into **one** message and sends it to the room.
- The other phones draw you a moment in the past and slide smoothly between the positions.

### 3. You ask someone to talk

`City` checks: are you both free, both connected, not blocked, and close enough (14 metres)?
Then it marks **both** as busy and sends the request. The other person has 20 seconds to answer.
If they accept, each player's `partner` is set to the other one.

### 4. You speak

1. You hold the button. The page records a clip and sends it as one binary message.
2. `CityTalk` checks that you are in a talk, that your last message is finished, and that the limit is not used up.
3. A new light thread does the slow work, so the rest of the city keeps moving.
4. **Speech to text**, then the safety check. Your partner now gets your **real voice** and your real words.
5. **Translate**, then the safety check again. Both of you see the translation above your head.
6. **Text to speech**. Your partner hears the translation.

Each part is sent as soon as it is ready. So the listener hears the real Kannada first, and the meaning after it.
Only your partner gets these messages, never the rest of the room. If you both speak the same language, steps 5 and 6 are skipped.

### 5. Your network breaks

- The page sends a `ping` every 5 seconds. If the server hears nothing for 40 seconds, it closes the line.
- You become "reconnecting" but keep your place and your talk for 20 seconds. Messages for you wait (up to 20).
- Your page connects again with the same ticket. The server gives you your place back, the full picture and the waiting messages.
- If you do not come back in time, you leave the room and your partner is told.

### 6. You learn a phrase from an AI person

AI people are not players, and the server does not track them. Each browser draws its own crowd, always marked "AI".

1. You press E. The page asks for a talk about one of the situations in `situations.json`, such as ordering tea or meeting a doctor.
2. You speak or type. A voice first goes through speech to text.
3. `AiTalk` sends the situation and the last 8 messages to Sarvam's chat model. It asks for a fixed form:
   the Kannada words, how to say them, and the meaning.
4. The answer is spoken in Kannada. If Sarvam fails, a prepared line is used, so the person never stays silent.

People chatting on the street, sellers and passengers use prepared lines from `kannada-lines.json`.
The first time anyone hears a line, the server asks Sarvam for the voice.
On our own computer it also writes the voice to `src/main/resources/voices`. Commit that folder, and the live server never pays for it again.
A page can only ask for a prepared line by its name. It can never send its own text to be spoken.

## Two people at the same moment: why nothing breaks

Many messages arrive at the same time, on different threads.
Imagine that A and B both ask C at the same moment. Without care, C could end up in two talks.

So every method in `City` that touches players is `synchronized`: only one thread can be inside at a time.
The second request waits a tiny moment, then sees that C is busy.

There is one important rule: **nothing slow happens inside `City`**. It never waits for Sarvam or for a phone.
Sending only puts a message into that player's queue, which takes no time. Then:

- One slow phone only fills its own queue. Everyone else is fine.
- A slow phone skips old positions, because only the newest one matters.
- If a queue reaches 400 messages, that phone is treated as gone.

## What is saved

Nothing is saved to disk. Rooms, blocks and limits are in memory, so they are gone when the server restarts.
Players' voices are held only while they are being translated and delivered.
A report writes the two player numbers and the room into the log. It never writes what was said.

---

## 10 questions a judge may ask

**1. Why WebSockets and not normal requests?**
With normal requests every phone would have to ask "anything new?" many times a second. Most answers would be "no".
A WebSocket stays open, so the server can send news the moment it happens.

**2. Why don't you use a real voice call (WebRTC)?**
A translation needs the whole sentence, because Hindi and Kannada put words in a different order to English.
So we record a short clip, like a walkie-talkie. It also lets us check the text before anyone hears it.

**3. How do you keep the Sarvam key safe?**
It is an environment variable on the server, and only `SarvamClient` reads it to call Sarvam.
The browser sends its clip to our server, never to Sarvam. The key is not in the page, the code, the logs or GitHub.

**4. What happens if two people ask the same person at the same time?**
The methods in `City` are `synchronized`, so the two requests are handled one after the other.
The first one marks the person as busy. The second gets "They can't talk right now."

**5. What happens when someone's internet drops in the middle of a talk?**
Their place and their talk are kept for 20 seconds, and messages for them wait.
The page reconnects with a secret ticket, so the talk continues. We tested this by switching the network off.

**6. How many players can it handle?**
A room holds 20, and there can be many rooms. We combine all moves into one message ten times a second,
so 20 people cost 200 messages a second and not 4,000. We have not tested it with hundreds of people.
Everything is in the memory of one server, so for thousands we would need several servers and a shared store such as Redis.

**7. Can someone cheat or send bad data?**
The server never trusts the page. It checks the length and type of every value, and refuses positions that are not real numbers.
It decides alone who is close enough, who is free and who is in a talk.
It does not yet check whether a player moved impossibly fast. Nothing can be won by that today.

**8. How do you control the cost?**
`VoiceLimiter` allows 10 messages a minute and 30 a day per player, and 60 a day for everyone together.
When the limit is reached, typing still works without translation.
Fixed Kannada lines are made once and reused. Tests use a fake Sarvam that costs nothing.

**9. How do you keep people safe?**
Every talk has Block, Report and Leave. The words are checked before delivery, before and after translation.
Nobody can talk to you unless you accept. The word list is simple, so it will miss some things. A stronger check would be the next step.

**10. What does the AI decide?**
Nothing about the game. Sarvam turns speech into text, translates it, speaks it, and writes what AI people answer.
The server decides requests, who is busy and who is connected, with plain code that we can explain line by line.
