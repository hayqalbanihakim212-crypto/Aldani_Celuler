import { useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import { changePassword, passkeyRegisterOptions, passkeyRegisterVerify } from "../../services/api";
import FormGroup from "../../components/FormGroup";

export default function AdminSettings({ user, onLogout }) {
  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });
  const [passkeyMsg, setPasskeyMsg] = useState("");

  const registerPasskey = async () => {
    setPasskeyMsg("");
    try {
      const opt = await passkeyRegisterOptions();
      const credential = await startRegistration(opt.options);
      await passkeyRegisterVerify(opt.challengeId, credential, "perangkat ini");
      setPasskeyMsg("Passkey perangkat ini sudah terdaftar.");
    } catch (err) {
      setPasskeyMsg(err.message || "Pendaftaran passkey dibatalkan");
    }
  };

  const handleChange = (e) =>
    setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMsg({ type: "", text: "" });

    if (form.newPassword !== form.confirmPassword) {
      return setMsg({ type: "error", text: "Password baru tidak cocok." });
    }
    if (form.newPassword.length < 12) {
      return setMsg({ type: "error", text: "Password baru minimal 12 karakter." });
    }

    setLoading(true);
    try {
      await changePassword(null, form.currentPassword, form.newPassword);
      setMsg({ type: "success", text: "Password berhasil diubah. Silakan login kembali." });
      setForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setTimeout(() => {
        onLogout();
      }, 1500);
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <h2>Pengaturan Akun</h2>
          <p className="subtitle">Kelola keamanan akun admin Anda.</p>
        </div>
      </div>

      <div className="settings-grid">
        <div className="settings-card card">
          <div className="settings-card-header">
            <h4>Informasi Akun</h4>
          </div>
          <div className="settings-card-body">
            <div className="info-row">
              <span className="info-label">Username</span>
              <span className="info-value">{user?.username}</span>
            </div>
            <div className="info-row">
              <span className="info-label">Role</span>
              <span className="info-value">{user?.role}</span>
            </div>
            <button type="button" className="btn-primary" onClick={registerPasskey} style={{ marginTop: 12 }}>
              Daftarkan Passkey
            </button>
            {passkeyMsg && <p className="subtitle">{passkeyMsg}</p>}
          </div>
        </div>

        <div className="settings-card card">
          <div className="settings-card-header">
            <h4>Ganti Password</h4>
          </div>
          <div className="settings-card-body">
            <form onSubmit={handleSubmit}>
              <FormGroup label="Password Sekarang" required>
                <input
                  type="password"
                  name="currentPassword"
                  required
                  value={form.currentPassword}
                  onChange={handleChange}
                  autoComplete="current-password"
                />
              </FormGroup>
              <FormGroup label="Password Baru" required>
                <input
                  type="password"
                  name="newPassword"
                  required
                  value={form.newPassword}
                  onChange={handleChange}
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={72}
                  placeholder="Minimal 12 karakter"
                />
              </FormGroup>
              <FormGroup label="Konfirmasi Password Baru" required>
                <input
                  type="password"
                  name="confirmPassword"
                  required
                  value={form.confirmPassword}
                  onChange={handleChange}
                  autoComplete="new-password"
                />
              </FormGroup>

              {msg.text && (
                <div className={msg.type === "error" ? "alert-error" : "alert-success"}>
                  {msg.text}
                </div>
              )}

              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? "Menyimpan..." : "Ganti Password"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
