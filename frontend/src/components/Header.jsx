import { STORE, whatsappUrl } from "../config/store";
import WhatsAppIcon from "./WhatsAppIcon";

export default function Header({ search = "", onSearchChange = () => {} }) {
  const goToCatalog = (event) => {
    event.preventDefault();
    document.getElementById("produk")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <header className="store-header">
      <a className="store-brand" href="#beranda" aria-label="ALDANI CELLULER beranda">
        <img className="brand-logo" src="/brand-logo.png" alt="" />
        <span className="brand-copy">
          <strong>{STORE.name}</strong>
          <small>{STORE.subtitle}</small>
        </span>
      </a>
      <form className="store-search" role="search" onSubmit={goToCatalog}>
        <span className="store-search-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
          </svg>
        </span>
        <input
          type="search"
          name="q"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Cari HP, tipe, atau varian…"
          maxLength={60}
          autoComplete="off"
          aria-label="Cari produk"
        />
      </form>
      <nav className="store-nav" aria-label="Navigasi utama">
        <a href="#beranda">Beranda</a>
        <a href="#produk">Semua HP</a>
        <a href="#kontak">Hubungi Kami</a>
      </nav>
      <a
        className="store-header-cta"
        href={whatsappUrl()}
        target="_blank"
        rel="noreferrer"
      >
        <WhatsAppIcon />
        Chat toko
      </a>
    </header>
  );
}
