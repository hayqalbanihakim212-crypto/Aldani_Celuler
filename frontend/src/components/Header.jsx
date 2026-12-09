import { STORE, whatsappUrl } from "../config/store";
import WhatsAppIcon from "./WhatsAppIcon";

export default function Header() {
  return (
    <header className="store-header">
      <a className="store-brand" href="#beranda" aria-label="ALDANICELLULER beranda">
        <img className="brand-logo" src="/brand-logo.png" alt="" />
        <span className="brand-copy">
          <strong>{STORE.name}</strong>
          <small>{STORE.subtitle}</small>
        </span>
      </a>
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
