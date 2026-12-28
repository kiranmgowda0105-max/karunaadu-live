import { useCallback, useEffect, useRef, useState } from 'react'
import { text } from './text/text.ts'

export type MicProblem = 'blocked' | 'missing' | 'unsupported'

/** Turns the browser's error into something we can explain. */
export function micProblemOf(error: unknown): MicProblem {
  const name = (error as Error)?.name
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing'
  return name === 'NotSupportedError' || name === 'TypeError' ? 'unsupported' : 'blocked'
}

const MIN_MS = 400
// Sarvam accepts up to 30 seconds, so stop a little earlier.
const MAX_MS = 28_000
// Chrome, Edge, Firefox and new Safari record WebM. Older Safari only records MP4. We ask the browser what it can do.
const TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4']

/** Records one clip at a time from the mic and gives it to onClip. */
export function useRecorder(
  giveClip: (clip: Blob) => void,
  giveProblem: (message: string) => void,
  maxMs = MAX_MS,
) {
  // Always call the newest functions, without turning the mic off and on when they change.
  const callbacks = useRef({ giveClip, giveProblem })
  useEffect(() => {
    callbacks.current = { giveClip, giveProblem }
  })
  const onClip = useCallback((clip: Blob) => callbacks.current.giveClip(clip), [])
  const onProblem = useCallback((message: string) => callbacks.current.giveProblem(message), [])
  const [micReady, setMicReady] = useState(false)
  const [micProblem, setMicProblem] = useState<MicProblem | null>(null)
  const [recording, setRecording] = useState(false)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  // Goes up each time the mic is opened or closed, so a late permission answer can be ignored.
  const attemptRef = useRef(0)

  const openMic = useCallback(async () => {
    // Browsers hide the mic on pages without https.
    if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') {
      setMicProblem('unsupported')
      return
    }
    const attempt = ++attemptRef.current
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      })
      // The player left while the browser was asking, so turn the mic straight off.
      if (attempt !== attemptRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      streamRef.current = stream
      // A phone call or another app can take the mic away. Then show the button again.
      stream.getTracks()[0].onended = () => {
        if (streamRef.current === stream) setMicReady(false)
      }
      setMicProblem(null)
      setMicReady(true)
    } catch (error) {
      if (attempt === attemptRef.current) setMicProblem(micProblemOf(error))
    }
  }, [])

  const stop = useCallback(() => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }, [])

  const closeMic = useCallback(() => {
    attemptRef.current++
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null // Leaving, so throw this clip away.
      recorder.stop()
    }
    recorderRef.current = null
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setRecording(false)
    setMicReady(false)
  }, [])

  const start = useCallback(() => {
    if (!streamRef.current || recorderRef.current?.state === 'recording') return
    const mimeType = TYPES.find((type) => MediaRecorder.isTypeSupported(type))
    const recorder = new MediaRecorder(streamRef.current, { mimeType, audioBitsPerSecond: 32_000 })
    const parts: Blob[] = []
    const startedAt = performance.now()
    const limit = setTimeout(stop, maxMs)

    recorder.ondataavailable = (event) => parts.push(event.data)
    recorder.onstop = () => {
      clearTimeout(limit)
      setRecording(false)
      if (performance.now() - startedAt < MIN_MS) {
        onProblem(text('holdLonger'))
        return
      }
      onClip(new Blob(parts, { type: recorder.mimeType }))
    }
    recorderRef.current = recorder
    recorder.start()
    setRecording(true)
  }, [onClip, onProblem, stop, maxMs])

  useEffect(() => closeMic, [closeMic])

  return { micReady, micProblem, recording, openMic, closeMic, start, stop }
}
