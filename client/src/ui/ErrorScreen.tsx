import { Component, type ReactNode } from 'react'

/** Shown instead of a blank page if the interface ever crashes. */
export class ErrorScreen extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="setup" role="alert">
        <h1>That wasn’t supposed to happen</h1>
        <p>The game hit an error. Reload to continue. Online games pick up where you left off.</p>
        <button type="button" className="button primary big" onClick={() => location.reload()}>Reload</button>
      </main>
    )
  }
}
