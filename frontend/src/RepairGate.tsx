import { Component, type ReactNode } from 'react'

declare global {
  interface Window {
    /** In index.html, so it also works when nothing else could be loaded. */
    showRepair?: () => void
  }
}

/** If the page breaks, show a button that starts fresh instead of an empty screen. */
export default class RepairGate extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  componentDidCatch(error: unknown) {
    console.error('The page stopped working.', error)
    // After React has taken its own elements away.
    setTimeout(() => window.showRepair?.(), 0)
  }

  render() {
    return this.state.broken ? null : this.props.children
  }
}
