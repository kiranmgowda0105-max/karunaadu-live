import { useCallback, useEffect, useRef } from 'react'

/** Plays clips one after another, so two messages never talk over each other. */
export function usePlayer(onProblem: (message: string) => void) {
  const queueRef = useRef<string[]>([])
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const playNext = useCallback(function next() {
    const source = queueRef.current.shift()
    if (!source) {
      audioRef.current = null
      return
    }
    const audio = new Audio(source)
    audioRef.current = audio
    audio.onended = next
    audio.play().catch(() => {
      if (audioRef.current !== audio) return
      onProblem('The sound could not start by itself. Use the buttons on the message.')
      next()
    })
  }, [onProblem])

  const play = useCallback(
    (source: string) => {
      queueRef.current.push(source)
      if (!audioRef.current) playNext()
    },
    [playNext],
  )

  const stopAll = useCallback(() => {
    queueRef.current = []
    const audio = audioRef.current
    audioRef.current = null
    audio?.pause()
  }, [])

  useEffect(() => stopAll, [stopAll])

  return { play, stopAll }
}
