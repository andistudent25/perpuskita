import { Component } from 'react';
export default class ErrorBoundary extends Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (this.state.err) return (
      <div style={{ padding: '3rem', textAlign: 'center' }}>
        <h2>Ups, ada yang error</h2>
        <p>{String(this.state.err.message || this.state.err)}</p>
        <button onClick={() => window.location.reload()}>Muat Ulang</button>
      </div>
    );
    return this.props.children;
  }
}
