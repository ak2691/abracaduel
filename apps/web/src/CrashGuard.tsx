import { Component, type ReactNode } from 'react'

/** Instead of an empty page when something breaks. */
export function Crashed() {
  return (
    <main className="page info-page rd-page">
      <div className="pf-sign" role="alert">
        <h2>Something went wrong</h2>
        <button className="rd-btn" onClick={() => location.assign('/')}>Reload</button>
      </div>
    </main>
  )
}

/** Catches an error while drawing any page. Nothing is sent anywhere (see "Privacy" in the repo CLAUDE.md). */
export class CrashGuard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  render() {
    return this.state.broken ? <Crashed /> : this.props.children
  }
}
