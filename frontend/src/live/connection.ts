import type { ServerMessage } from './messages.ts'

const PING_MS = 5000
/** The server answers every ping. This long without anything means the network is gone. */
const SILENCE_MS = 13_000
const RETRY_MS = [300, 1000, 2000, 4000]

/** One line to the server that repairs itself. hello is sent each time the line opens. */
export class Connection {
  private socket: WebSocket | null = null
  private closed = false
  private failures = 0
  private lastHeard = 0
  private retry = 0
  private readonly ping: number
  private readonly hello: () => object
  private readonly onMessage: (message: ServerMessage) => void
  private readonly onLost: () => void

  constructor(hello: () => object, onMessage: (message: ServerMessage) => void, onLost: () => void) {
    this.hello = hello
    this.onMessage = onMessage
    this.onLost = onLost
    this.ping = window.setInterval(() => this.checkLine(), PING_MS)
    window.addEventListener('online', this.wakeUp)
    document.addEventListener('visibilitychange', this.wakeUp)
    this.open()
  }

  send(message: object) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }

  /** Returns false if there is no line right now. */
  sendClip(clip: Blob) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false
    this.socket.send(clip)
    return true
  }

  /** Says goodbye first, because a host can take 10 seconds to report a closed line. */
  close() {
    this.send({ type: 'leave' })
    this.closed = true
    clearInterval(this.ping)
    clearTimeout(this.retry)
    window.removeEventListener('online', this.wakeUp)
    document.removeEventListener('visibilitychange', this.wakeUp)
    this.socket?.close()
    this.socket = null
  }

  private open() {
    clearTimeout(this.retry)
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    const socket = new WebSocket(`${scheme}://${location.host}/ws/city`)
    this.socket = socket
    this.lastHeard = performance.now()
    socket.onopen = () => this.send(this.hello())
    socket.onmessage = (event) => {
      if (this.socket !== socket) return
      this.lastHeard = performance.now()
      const message = JSON.parse(event.data as string) as ServerMessage
      if (message.type === 'joined') this.failures = 0
      this.onMessage(message)
    }
    socket.onclose = () => {
      if (this.socket === socket) this.lose()
    }
  }

  private lose() {
    if (this.closed) return
    this.socket = null
    this.onLost()
    const wait = RETRY_MS[Math.min(this.failures++, RETRY_MS.length - 1)]
    this.retry = window.setTimeout(this.wakeUp, wait)
  }

  /** Tries again at once when the network or the page comes back. A hidden page waits. */
  private readonly wakeUp = () => {
    if (this.closed || document.hidden) return
    if (!this.socket) this.open()
    else this.checkLine()
  }

  private checkLine() {
    if (!this.socket) return
    if (!document.hidden && performance.now() - this.lastHeard > SILENCE_MS) {
      const dead = this.socket
      this.lose()
      dead.close()
      return
    }
    this.send({ type: 'ping' })
  }
}
