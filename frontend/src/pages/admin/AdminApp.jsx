import { useState, useEffect } from "react";
import AdminLogin from "./AdminLogin";
import AdminLayout from "./AdminLayout";
import AdminProducts from "./AdminProducts";
import AdminSettings from "./AdminSettings";
import AdminSystem from "./AdminSystem";
import AdminMarketing from "./AdminMarketing";
import BrandLoader from "../../components/BrandLoader";
import "../../App.css";
import "../../Storefront.css";
import "./AdminViews.css";
import { getToken, getUser, clearSession, saveSession } from "../../services/auth";
import { getMe } from "../../services/api";

export default function AdminApp() {
  const [token, setToken] = useState(getToken);
  const [user, setUser] = useState(getUser);
  const [tab, setTab] = useState(() => getUser()?.role === "marketing" ? "marketing" : "system");
  const [verifying, setVerifying] = useState(!!getToken());

  // Verifikasi token saat pertama kali buka
  useEffect(() => {
    if (!token) { setVerifying(false); return; }
    getMe(token)
      .then((data) => {
        setUser(data.data);
        saveSession(token, data.data);
        setTab(data.data.role === "marketing" ? "marketing" : "system");
      })
      .catch(() => {
        clearSession();
        setToken(null);
        setUser(null);
      })
      .finally(() => setVerifying(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLogin = (t, u) => {
    setToken(t);
    setUser(u);
    setTab(u.role === "marketing" ? "marketing" : "system");
  };

  const handleLogout = () => {
    clearSession();
    setToken(null);
    setUser(null);
  };

  if (verifying) {
    return <BrandLoader message="Memeriksa sesi admin…" />;
  }

  if (!token || !user) {
    return <AdminLogin onLogin={handleLogin} />;
  }

  if (!["system_admin", "marketing", "admin"].includes(user.role)) {
    return (
      <div className="verify-screen">
        <div className="admin-denied">
          <h2>Akses admin belum tersedia</h2>
          <p>Akun ini belum memiliki peran Admin Sistem atau Pemasaran.</p>
          <button className="btn-primary-sm" onClick={handleLogout}>Keluar</button>
        </div>
      </div>
    );
  }

  const renderPage = () => {
    switch (tab) {
      case "system": return <AdminSystem token={token} />;
      case "marketing": return <AdminMarketing token={token} />;
      case "products": return <AdminProducts token={token} />;
      case "settings": return <AdminSettings token={token} user={user} onLogout={handleLogout} />;
      default: return user.role === "marketing" ? <AdminMarketing token={token} /> : <AdminSystem token={token} />;
    }
  };

  return (
    <AdminLayout user={user} activeTab={tab} setTab={setTab} onLogout={handleLogout}>
      {renderPage()}
    </AdminLayout>
  );
}
