import { useState } from "react";
import { startAuthentication } from "@simplewebauthn/browser";
import { login as apiLogin, passkeyLoginOptions, passkeyLoginVerify } from "../../services/api";
import { saveSession } from "../../services/auth";

export default function AdminLogin({ onLogin }) {
  const [form, setForm] = useState({ username: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsOn, setCapsOn] = useState(false);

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

  const brand = (
    <a href="/" className="admin-login-brand">
      <img src="/brand-logo.png" alt="" />
      <span><strong>ALDANI CELLULER</strong><small>Medan Store</small></span>
    </a>
  );

  return (
    <div className="login-wrapper">
      <div className="login-shell">
        <aside className="login-aside" aria-hidden="true">
          {brand}
          <div className="login-aside-copy">
            <h1>Konsol Admin<br /><span>ALDANI CELLULER</span></h1>
            <p>Pusat kendali katalog, banner, pemasaran, dan keamanan toko HP second pilihan Medan.</p>
          </div>
          <ul className="login-aside-points">
            <li>Sesi aman dengan cookie HttpOnly</li>
            <li>Dukungan passkey (biometrik / kunci keamanan)</li>
            <li>Setiap aktivitas admin tercatat</li>
          </ul>
        </aside>

        <div className="login-box card">
          <div className="login-header">
            {brand}
            <div className="admin-login-title">
              <h2>Masuk ke Admin</h2>
              <p>Khusus pengelola toko. Gunakan akun yang diberikan.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label htmlFor="admin-username">Username</label>
              <input
                id="admin-username"
                type="text"
                name="username"
                autoComplete="username"
                required
                autoFocus
                value={form.username}
                onChange={handleChange}
                placeholder="Username admin"
              />
            </div>

            <div className="form-group">
              <label htmlFor="admin-password">Password</label>
              <div className="password-field">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  required
                  value={form.password}
                  onChange={handleChange}
                  onKeyUp={(e) => setCapsOn(e.getModifierState?.("CapsLock") || false)}
                  onBlur={() => setCapsOn(false)}
                  placeholder="Password"
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? "Sembunyi" : "Lihat"}
                </button>
              </div>
              {capsOn && <div className="login-caps" role="status">Caps Lock aktif</div>}
            </div>

            {error && <div className="alert-error" role="alert">{error}</div>}

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? "Masuk..." : "Masuk ke Dashboard"}
            </button>
            <button type="button" className="btn-primary btn-passkey" disabled={loading} onClick={handlePasskey}>
              Masuk dengan Passkey
            </button>
          </form>

          <div className="login-footer">
            <a href="/">← Kembali ke Katalog</a>
            <small>© {new Date().getFullYear()} ALDANI CELLULER</small>
          </div>
        </div>
      </div>
    </div>
  );
}
