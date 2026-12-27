import { lazy, Suspense, useState } from 'react'
import VoiceTest from './VoiceTest.tsx'

// The 3D code is large, so it is only downloaded when the city opens.
const CityScreen = lazy(() => import('./game/CityScreen.tsx'))

export default function App() {
  const [screen, setScreen] = useState<'city' | 'voice'>('city')

  return (
    <>
      <button
        type="button"
        className="screen-switch"
        onClick={() => setScreen(screen === 'city' ? 'voice' : 'city')}
      >
        {screen === 'city' ? 'Voice test' : 'Open city'}
      </button>
      {screen === 'city' ? (
        <Suspense fallback={<main>Opening Bengaluru...</main>}>
          <CityScreen />
        </Suspense>
      ) : (
        <VoiceTest />
      )}
    </>
  )
}
