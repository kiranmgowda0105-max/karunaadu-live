import { lazy, Suspense, useState } from 'react'
import ServerGate, { Splash } from './ServerGate.tsx'
import VoiceTest from './VoiceTest.tsx'

// The 3D code is large, so it is only downloaded when the city opens.
const CityScreen = lazy(() => import('./game/CityScreen.tsx'))

export default function App() {
  // The first test page is still there for finding voice problems: add ?voicetest to the address.
  const [voiceTest] = useState(() => new URLSearchParams(location.search).has('voicetest'))
  return (
    <ServerGate>
      {voiceTest ? <VoiceTest /> : (
        <Suspense fallback={<Splash />}>
          <CityScreen />
        </Suspense>
      )}
    </ServerGate>
  )
}
