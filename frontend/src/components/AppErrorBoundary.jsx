import { Component } from "react";

export default class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="app-fatal-error" role="alert">
        <img src="/brand-logo.png" alt="" />
        <h1>Halaman belum dapat dibuka</h1>
        <p>Terjadi kesalahan saat menyiapkan halaman. Muat ulang untuk mencoba lagi.</p>
        <button onClick={() => window.location.reload()}>Muat ulang</button>
      </div>
    );
  }
}
