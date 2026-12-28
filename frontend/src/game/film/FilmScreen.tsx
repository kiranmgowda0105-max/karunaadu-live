import { useEffect, useRef, useState } from 'react'
import { Roster } from '../../live/roster.ts'
import { CityGame } from '../cityGame.ts'
import { Director, type Shot } from './director.ts'
import '../city.css'
import '../../live/live.css'
import './film.css'

const KEYS: Record<string, Shot> = { Digit1: 'lost', Digit2: 'city', Digit3: 'title', Digit4: 'cricket', Digit5: 'wedding', Digit6: 'fight', Digit7: 'tea', Digit8: 'cow', Digit9: 'rally' }
const SHOTS = [['1', 'Lost at Majestic, 18 seconds'], ['2', 'City tour, 20 seconds'], ['3', 'Title'], ['4', 'Gully cricket'], ['5', 'Wedding'], ['6', 'Traffic argument'], ['7', 'Tea stall gossip'], ['8', 'The cow'], ['9', 'Rajyotsava rally']]

/** Opened only with ?film=1. No menus: the number keys start a shot, and Esc shows this list again. */
export default function FilmScreen() {
  const world = useRef<HTMLDivElement>(null)
  const black = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState('Getting ready...')
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    let open = true
    const nothing = () => {}
    const game = new CityGame(world.current!, 'high', null, new Roster(), {
      onSpeed: nothing, onStatus: nothing, onAsk: nothing, onPhrase: nothing, onTrouble: nothing, onPark: nothing, onTake: async () => false,
    })
    const director = new Director(game, (dark, showTitle) => {
      if (black.current) black.current.style.opacity = String(Math.min(1, dark))
      title.current?.classList.toggle('shown', showTitle)
    })
    game.film = director
    let prepared = false
    void director.prepare((done, of) => open && setReady(done < of ? `Getting ready ${done + 1} of ${of}...` : '')).then(() => (prepared = true))
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || !prepared) return
      game.sound.wake()
      const shot = KEYS[event.code.replace('Numpad', 'Digit')]
      if (shot) director.start(shot)
      if (event.code === 'Escape') director.stop()
      if (shot || event.code === 'Escape') setPlaying(Boolean(shot))
    }
    window.addEventListener('keydown', onKey)
    return () => {
      open = false
      window.removeEventListener('keydown', onKey)
      game.dispose()
    }
  }, [])

  return (
    <div className={playing ? 'city film playing' : 'city film'}>
      <div ref={world} className="city-world" />
      <div ref={black} className="film-black" />
      <div ref={title} className="film-title">
        <span lang="kn">ಕರುನಾಡು</span>
        <strong>Karunaadu Live</strong>
        <small>Map data © OpenStreetMap contributors</small>
      </div>
      {!playing && (
        <div className="film-list">
          <h1>Recording mode</h1>
          {ready ? <p>{ready}</p> : (
            <>
              <p>Press F11 for the whole screen, start your recorder, then press a number. Press it again to repeat.</p>
              <ul>{SHOTS.map(([key, name]) => <li key={key}><kbd>{key}</kbd> {name}</li>)}<li><kbd>Esc</kbd> Back to this list</li></ul>
            </>
          )}
        </div>
      )}
    </div>
  )
}
