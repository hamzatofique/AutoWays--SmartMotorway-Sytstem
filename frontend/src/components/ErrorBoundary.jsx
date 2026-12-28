import { Component } from 'react';

// stops a crash in one page from turning the whole app white
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err) { console.error(err); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="err-box">
        <h2>Something went wrong on this page</h2>
        <p className="muted">Your data is safe. Reload and try again.</p>
        <button onClick={() => window.location.assign('/')}>Reload</button>
      </div>
    );
  }
}
