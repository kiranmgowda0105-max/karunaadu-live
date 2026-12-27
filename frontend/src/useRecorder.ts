import { useCallback, useEffect, useRef, useState } from 'react'

const MIN_MS = 400
// Sarvam accepts up to 30 seconds, so stop a little earlier.
const MAX_MS = 28_000
// Chrome, Edge and Firefox record WebM. Older Safari only records MP4.
const TYPES = ['audio/webm;codecs=opus', 'audio/mp4']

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
  const [recording, setRecording] = useState(false)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  // Goes up each time the mic is opened or closed, so a late permission answer can be ignored.
  const attemptRef = useRef(0)

  const openMic = useCallback(async () => {
    if (!navigator.mediaDevices) {
      onProblem('The mic only works on localhost or an https:// address.')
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
      setMicReady(true)
    } catch {
      if (attempt === attemptRef.current) onProblem('We could not use your mic. Allow it in the browser, then try again.')
    }
  }, [onProblem])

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
        onProblem('Keep holding the button while you speak.')
        return
      }
      onClip(new Blob(parts, { type: recorder.mimeType }))
    }
    recorderRef.current = recorder
    recorder.start()
    setRecording(true)
  }, [onClip, onProblem, stop, maxMs])

  useEffect(() => closeMic, [closeMic])

  return { micReady, recording, openMic, closeMic, start, stop }
}
