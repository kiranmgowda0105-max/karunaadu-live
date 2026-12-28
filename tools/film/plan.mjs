// The whole film on one clock. Everything else (pictures, text, sound) is made from this list.
// say: [second inside the part, voice, speaker, words, meaning, how long the text stays]
const label = 'Real app, test voices'
const DEMO = 'talk-real', LESSON = 'lesson'
const parts = [
  { id: 'lost', shots: [['lost', 5], ['oota', 5]], head: 'New in Bengaluru?', headAt: [0.6, 9.2], mood: 0.35, street: 1, say: [
    { at: 0.8, voice: 'driver-ask', who: 'Auto driver', words: 'Elli hogbeku guru?', means: 'Where do you want to go, boss?', stay: 3.9 },
    { at: 5.2, voice: 'aunty-oota', who: 'Aunty', words: 'Oota aytha?', means: 'Have you eaten?', stay: 1.9 },
    { at: 7.2, voice: 'aman-oota', who: 'Aman', words: '...Oota?', means: '...What is “oota”?', stay: 2.0 }], murmur: [['street-slang-whatsup', 2.9, -0.7], ['street-talk-2a', 3.6, 0.7], ['street-talk-2b', 6.1, 0.8]] },
  { id: 'title', shots: [['title', 6]], card: 'title', cardAt: [1.1, 5.6], mood: 0.6, street: 0.35 },
  { id: 'explore', shots: [['vidhana', 4], ['shops', 3.5], ['metro', 3.5]], head: 'Explore the city', headAt: [0.4, 10.6], mood: 0.8, street: 0.7 },
  { id: 'drive', shots: [['bike', 4], ['auto', 4]], head: 'Drive anything you see', headAt: [0.4, 7.6], mood: 1, street: 0.6, engine: true },
  { id: 'talk', demo: [[DEMO, 0, 21.7]], head: 'Talk in your own language', headAt: [0.2, 21.4], label, mood: 0.12, street: 0.12, say: [
    { at: 0.4, words: 'Aman taps the mic above Kavya.', means: 'She accepts.', stay: 3.8 },
    { at: 4.5, words: 'Namaste! Metro station kahaan hai?', who: 'Aman, in Hindi', means: 'Hello! Where is the metro station?', stay: 2.95 },
    { at: 7.5, words: 'Kavya hears his real voice first...', means: 'Hello! Where is the metro station?', stay: 2.75 },
    { at: 10.3, words: 'Namaskara, metro nildana ellide?', who: '...then Kannada', means: 'Hello, where is the metro station?', stay: 4.0 },
    { at: 14.4, words: 'Nera hogi, aidu nimisha ashte.', who: 'Kavya, in Kannada', means: 'Go straight. It is just five minutes.', stay: 2.0 },
    { at: 16.45, words: 'Aman hears her real voice first...', means: 'Go straight. It is just five minutes.', stay: 1.95 },
    { at: 18.45, words: 'Bas paanch minute ke liye seedhe jao.', who: '...then Hindi', means: 'Just go straight for five minutes.', stay: 3.1 }] },
  { id: 'learn', demo: [[LESSON, 5.3, 16.6], ['book', 1.5, 6.9]], head: 'Learn Kannada from locals', headAt: [0.3, 16.3], label, mood: 0.12, street: 0.12, say: [
    { at: 0.6, words: 'Idu eshtu?', who: 'Kavya teaches', means: 'How much is this?', stay: 2.2 },
    { at: 2.9, words: 'Aman hears her voice,', means: 'then the meaning in Hindi.', stay: 3.9 },
    { at: 7.0, words: 'Idu... eshtu?', who: 'Aman tries', means: 'How much is this?', stay: 1.9 },
    { at: 9.0, words: 'The app listens too: not quite yet!', means: 'He can try as often as he likes.', stay: 2.7 },
    { at: 12.0, words: 'He saves “Swalpa kadime maadi” to practise.', means: 'Please reduce it a little.', stay: 4.4 }] },
  { id: 'life', shots: [['cricket', 3], ['wedding', 3], ['tea', 3], ['cow', 3]], head: 'Enjoy the Bengaluru life', headAt: [0.4, 11.6], mood: 1, street: 0.6, say: STREET() },
  { id: 'how', shots: [['back', 12, 0]], blur: true, diagram: true, head: 'How it works', headAt: [0.4, 11.6], mood: 0.7, street: 0 },
  { id: 'end', shots: [['end', 6]], mood: 0.35, street: 0.8, say: [
    { at: 0.7, voice: 'aman-less', who: 'Aman', words: 'Swalpa kadime maadi!', means: 'Please reduce it a little!', stay: 2.3 },
    { at: 3.1, voice: 'driver-great', who: 'Auto driver', words: 'Sakkath guru! Banni!', means: 'Superb, boss! Come on!', stay: 2.7 }] },
  { id: 'card', shots: [['back', 5.5, 5]], blur: true, card: 'end', cardAt: [0.3, 9], mood: 0.6, street: 0 },
]
function STREET() {
  return [
    { at: 0.5, voice: 'street-cricket-six', who: 'Batter', words: 'Sixer! Super shot!', means: 'A six! Super shot!', stay: 2.3, soft: true }, { at: 3.4, voice: 'street-wedding-eat', who: 'Wedding family', words: 'Banni, oota maadi!', means: 'Come, eat with us!', stay: 2.3, soft: true },
    { at: 6.3, voice: 'street-tea-news', who: 'At the tea stall', words: 'Vishya gottaa?', means: 'Did you hear the news?', stay: 2.3, soft: true }, { at: 8.4, voice: 'street-cow-move', who: 'To the cow', words: 'Swalpa pakkakke hogamma', means: 'Move aside a little, dear', stay: 2.3, soft: true }]
}
export const FADE = 0.6, CUT = 0.3
/** The parts with their start times. Two parts share the time of a fade. */
export function plan(withHow = true) {
  let at = 0
  const list = parts.filter((p) => withHow || p.id !== 'how').map((p) => {
    const pieces = (p.shots ?? p.demo.map(([name, from, to]) => [name, to - from, from]))
    const length = pieces.reduce((sum, [, seconds]) => sum + seconds, 0) - (pieces.length - 1) * CUT
    const one = { ...p, pieces, length, start: at }
    at += length - FADE
    return one
  })
  return { list, length: at + FADE }
}
if (process.argv[1]?.endsWith('plan.mjs')) for (const how of [true, false]) { const { list, length } = plan(how); console.log(length.toFixed(1), list.map((p) => `${p.id} ${p.start.toFixed(1)}`).join('  ')) }
