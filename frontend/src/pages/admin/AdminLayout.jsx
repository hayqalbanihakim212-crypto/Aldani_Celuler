import { useEffect, useState } from "react";
import BrandLoader from "../../components/BrandLoader";

const THEME_KEY = "aldani_admin_theme";

function getInitialTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export default function AdminLayout({ user, activeTab, setTab, onLogout, children }) {
  const [navigating, setNavigating] = useState(false);
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    setNavigating(true);
    const timer = window.setTimeout(() => setNavigating(false), 260);
    return () => window.clearTimeout(timer);
  }, [activeTab]);

  useEffect(() => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Abaikan jika storage diblokir.
    }
    document.documentElement.setAttribute("data-admin-theme", theme);
  }, [theme]);

  const isMarketing = user?.role === "marketing";
  const nav = isMarketing
    ? [
        { key: "marketing", label: "Pemasaran" },
        { key: "settings", label: "Pengaturan Akun" },
      ]
    : [
        { key: "system", label: "Admin Sistem" },
        { key: "products", label: "Kelola Produk" },
        { key: "banners", label: "Banner Iklan" },
        { key: "settings", label: "Pengaturan Akun" },
      ];

  return (
    <div className={`admin-wrapper${theme === "dark" ? " theme-dark" : ""}`} data-theme={theme}>
      <aside className="admin-sidebar">
        <div className="sidebar-brand">
          <img className="sidebar-logo" src="/brand-logo.png" alt="" />
          <span className="sidebar-brand-title">ALDANICELLULER</span>
          <span className="sidebar-brand-sub">{isMarketing ? "Pendiri · Pemasaran" : "Admin Sistem"}</span>
          <span className="sidebar-brand-user">{user?.username}</span>
        </div>

        <nav className="sidebar-nav" aria-label="Menu admin">
          {nav.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`sidebar-btn${activeTab === item.key ? " active" : ""}`}
              onClick={() => setTab(item.key)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-theme-toggle"
            onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
            aria-label="Ubah tema gelap atau terang"
          >
            {theme === "dark" ? "Mode Terang" : "Mode Gelap"}
          </button>
          <a href="/" className="sidebar-link">Lihat Situs</a>
          <button type="button" className="sidebar-logout" onClick={onLogout}>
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
