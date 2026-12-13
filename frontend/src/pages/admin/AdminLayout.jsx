import { useEffect, useState } from "react";
import BrandLoader from "../../components/BrandLoader";

const ICONS = {
  system: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  marketing: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  orders: <><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></>,
  reviews: <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />,
  products: <path d="M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8" />,
  banners: <><rect x="3" y="4" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M21 15l-5-4-8 7" /></>,
  mitra: <path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-6 12-6 12 0m0-5c3-1 8 0 8 5" />,
  settings: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />,
};

function NavIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

const ROLE_LABEL = { system_admin: "Admin Sistem", admin: "Admin", marketing: "Pendiri & Pemasaran" };

export default function AdminLayout({ user, activeTab, setTab, onLogout, children }) {
  const [navigating, setNavigating] = useState(false);

  useEffect(() => {
    setNavigating(true);
    const timer = window.setTimeout(() => setNavigating(false), 260);
    return () => window.clearTimeout(timer);
  }, [activeTab]);

  const isMarketing = user?.role === "marketing";
  const nav = isMarketing
    ? [
        { key: "marketing", label: "Ringkasan Pemasaran" },
        { key: "orders", label: "Kelola Pesanan" },
        { key: "reviews", label: "Ulasan Pembeli" },
        { key: "products", label: "Kelola Produk" },
        { key: "banners", label: "Banner Promo" },
        { key: "mitra", label: "Mitra & Kemitraan" },
        { key: "settings", label: "Pengaturan Akun" },
      ]
    : [
        { key: "system", label: "Admin Sistem" },
        { key: "products", label: "Kelola Produk" },
        { key: "banners", label: "Banner Iklan" },
        { key: "mitra", label: "Mitra & Kemitraan" },
        { key: "settings", label: "Pengaturan Akun" },
      ];
  const activeLabel = nav.find((item) => item.key === activeTab)?.label || nav[0].label;
  const today = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());

  return (
    <div className="admin-wrapper">
      <aside className="admin-sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-brand-row">
            <img className="sidebar-logo" src="/brand-logo.png" alt="" />
            <div className="sidebar-brand-text">
              <span className="sidebar-brand-title">ALDANI CELLULER</span>
              <span className="sidebar-brand-sub">Konsol Admin</span>
            </div>
          </div>
          <div className="sidebar-user">
            <span className="sidebar-avatar" aria-hidden="true">{(user?.username || "?").slice(0, 1)}</span>
            <span className="sidebar-user-text">
              <strong>{user?.username}</strong>
              <small>{ROLE_LABEL[user?.role] || "Pengguna"}</small>
            </span>
          </div>
        </div>

        <div className="sidebar-section-label">Menu</div>
        <nav className="sidebar-nav" aria-label="Menu admin">
          {nav.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`sidebar-btn${activeTab === item.key ? " active" : ""}`}
              onClick={() => setTab(item.key)}
              aria-current={activeTab === item.key ? "page" : undefined}
            >
              <NavIcon name={item.key} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <a href="/" className="sidebar-link">Lihat Situs</a>
          <button type="button" className="sidebar-logout" onClick={onLogout}>
            Keluar
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <header className="admin-topbar">
          <div className="admin-crumbs">
            <span>Konsol Admin</span><i>/</i><strong>{activeLabel}</strong>
          </div>
          <div className="admin-topbar-meta">
            <span className="admin-date">{today}</span>
            <span className="admin-role-badge">{ROLE_LABEL[user?.role] || "Pengguna"}</span>
          </div>
        </header>
        {children}
      </main>
      {navigating && <BrandLoader message="Membuka halaman…" overlay />}
    </div>
  );
}
