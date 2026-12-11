import { useState } from "react";
import { startAuthentication } from "@simplewebauthn/browser";
import { login as apiLogin, passkeyLoginOptions, passkeyLoginVerify } from "../../services/api";
import { saveSession } from "../../services/auth";

export default function AdminLogin({ onLogin }) {
  const [form, setForm] = useState({ username: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) =>
    setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const handlePasskey = async () => {
    setError("");
    if (!form.username.trim()) {
      setError("Isi username dulu, lalu gunakan passkey.");
      return;
    }
    setLoading(true);
    try {
      const opt = await passkeyLoginOptions(form.username.trim());
      if (!opt.hasPasskey) {
        setError("Akun ini belum punya passkey. Masuk dengan password, lalu daftarkan di Pengaturan.");
        return;
      }
      const credential = await startAuthentication(opt.options);
      const data = await passkeyLoginVerify(opt.challengeId, credential);
      saveSession(data.user);
      onLogin(data.user);
    } catch (err) {
      setError(err.message || "Passkey dibatalkan");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiLogin(form.username, form.password);
      saveSession(data.user);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrapper">
      <div className="login-box card">
        <div className="login-header">
          <a href="/" className="admin-login-brand">
            <img src="/brand-logo.png" alt="" />
            <span><strong>ALDANICELLULER</strong><small>Medan Store</small></span>
          </a>
          <div className="admin-login-title">
            <h2>Masuk ke Admin</h2>
            <p>Kelola toko dengan aman</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label>Username</label>
            <input
              type="text"
              name="username"
              autoComplete="username"
              required
              value={form.username}
              onChange={handleChange}
              placeholder="Username admin"
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={form.password}
              onChange={handleChange}
              placeholder="Password"
            />
          </div>

          {error && <div className="alert-error">{error}</div>}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? "Masuk..." : "Masuk ke Dashboard"}
          </button>
          <button type="button" className="btn-primary" disabled={loading} onClick={handlePasskey}>
            Masuk dengan Passkey
          </button>
        </form>

        <div className="login-footer">
          <a href="/">Kembali ke Katalog</a>
        </div>
      </div>
    </div>
  );
}
