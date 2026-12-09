import { clearSession } from "../../services/auth";
import { useEffect, useState } from "react";
import BrandLoader from "../../components/BrandLoader";

export default function AdminLayout({ user, activeTab, setTab, onLogout, children }) {
  const [navigating, setNavigating] = useState(false);
  useEffect(() => {
    setNavigating(true);
    const timer = window.setTimeout(() => setNavigating(false), 320);
    return () => window.clearTimeout(timer);
  }, [activeTab]);
  const isMarketing = user?.role === "marketing";
  const nav = isMarketing
    ? [
        { key: "marketing", label: "Pemasaran" },
        { key: "settings", label: "Pengaturan Akun" },
      ]
    : [
        { key: "system", label: "Admin Sistem" },
        { key: "products", label: "Kelola Produk" },
        { key: "settings", label: "Pengaturan Akun" },
      ];

  const handleLogout = () => {
    clearSession();
    onLogout();
  };

  return (
    <div className="admin-wrapper">
      <aside className="admin-sidebar">
        <div className="sidebar-brand">
          <img className="sidebar-logo" src="/brand-logo.png" alt="" />
          <span className="sidebar-brand-title">ALDANICELLULER</span>
          <span className="sidebar-brand-sub">{isMarketing ? "Pendiri · Pemasaran" : "Admin Sistem"}</span>
          <span className="sidebar-brand-user">{user?.username}</span>
        </div>

        <nav className="sidebar-nav">
          {nav.map((item) => (
            <button
              key={item.key}
              className={`sidebar-btn${activeTab === item.key ? " active" : ""}`}
              onClick={() => setTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <a href="/" className="sidebar-link">Lihat Situs</a>
          <button className="sidebar-logout" onClick={handleLogout}>
            Keluar
          </button>
        </div>
      </aside>

      <main className="admin-main">
        {children}
      </main>
      {navigating && <BrandLoader message="Membuka halaman…" overlay />}
    </div>
  );
}
