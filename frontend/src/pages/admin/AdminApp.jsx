import { useState, useEffect } from "react";
import AdminLogin from "./AdminLogin";
import AdminLayout from "./AdminLayout";
import AdminProducts from "./AdminProducts";
import AdminBanners from "./AdminBanners";
import AdminSettings from "./AdminSettings";
import AdminSystem from "./AdminSystem";
import AdminMarketing from "./AdminMarketing";
import AdminOrders from "./AdminOrders";
import AdminReviews from "./AdminReviews";
import Partnership from "../../components/Partnership";
import BrandLoader from "../../components/BrandLoader";
import "../../App.css";
import "../../Storefront.css";
import "../../Corporate.css";
import "./AdminViews.css";
import "./AdminCorporate.css";
import { getUser, clearSession, saveSession } from "../../services/auth";
import { getMe, logout as apiLogout } from "../../services/api";

export default function AdminApp() {
  const [user, setUser] = useState(getUser);
  const [tab, setTab] = useState(() => getUser()?.role === "marketing" ? "marketing" : "system");
  const [verifying, setVerifying] = useState(true);

  useEffect(() => {
    document.body.classList.add("admin-bg");
    return () => document.body.classList.remove("admin-bg");
  }, []);

  useEffect(() => {
    getMe()
      .then((data) => {
        setUser(data.data);
        saveSession(data.data);
        setTab(data.data.role === "marketing" ? "marketing" : "system");
      })
      .catch(() => {
        clearSession();
        setUser(null);
      })
      .finally(() => setVerifying(false));
  }, []);

  const handleLogin = (u) => {
    setUser(u);
    setTab(u.role === "marketing" ? "marketing" : "system");
  };

  const handleLogout = async () => {
    try {
      await apiLogout();
    } catch {
      // Abaikan error jaringan saat keluar agar state lokal tetap bersih.
    }
    clearSession();
    setUser(null);
  };

  if (verifying) {
    return <BrandLoader message="Memeriksa sesi admin…" />;
  }

  if (!user) {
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

  const isMarketing = user.role === "marketing";
  const renderPage = () => {
    switch (tab) {
      case "system": return isMarketing ? <AdminMarketing /> : <AdminSystem />;
      case "marketing": return <AdminMarketing />;
      case "orders": return <AdminOrders />;
      case "reviews": return <AdminReviews />;
      case "products": return <AdminProducts />;
      case "banners": return <AdminBanners />;
      case "mitra": return <Partnership admin />;
      case "settings": return <AdminSettings user={user} onLogout={handleLogout} />;
      default: return isMarketing ? <AdminMarketing /> : <AdminSystem />;
    }
  };

  return (
    <AdminLayout user={user} activeTab={tab} setTab={setTab} onLogout={handleLogout}>
      {renderPage()}
    </AdminLayout>
  );
}
