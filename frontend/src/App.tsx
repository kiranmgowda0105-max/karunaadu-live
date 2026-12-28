import { lazy, Suspense, useState } from 'react'
import ServerGate, { Splash } from './ServerGate.tsx'
import VoiceTest from './VoiceTest.tsx'

// The 3D code is large, so it is only downloaded when the city opens.
const CityScreen = lazy(() => import('./game/CityScreen.tsx'))

const FilmScreen = lazy(() => import('./game/film/FilmScreen.tsx'))

export default function App() {
  // The first test page is still there for finding voice problems: add ?voicetest to the address.
  const [voiceTest] = useState(() => new URLSearchParams(location.search).has('voicetest'))
  // Recording mode for the video: ?film=1
  const [film] = useState(() => new URLSearchParams(location.search).get('film') === '1')
  return (
    <ServerGate>
      {voiceTest ? <VoiceTest /> : (
        <Suspense fallback={<Splash />}>
          {film ? <FilmScreen /> : <CityScreen />}
        </Suspense>
      )}
    </ServerGate>
  )
}
