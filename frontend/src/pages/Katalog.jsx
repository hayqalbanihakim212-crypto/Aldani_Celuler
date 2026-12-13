import { useEffect, useMemo, useRef } from "react";
import ProductCard from "../components/ProductCard";
import WhatsAppIcon from "../components/WhatsAppIcon";
import { STORE } from "../config/store";
import WaButton from "../components/WaButton";
import Partnership from "../components/Partnership";
import TrustSection from "../components/TrustSection";
import BannerSlider from "../components/BannerSlider";
import HeroPhones from "../components/HeroPhones";
import BrandLoader from "../components/BrandLoader";
import "../TrustSection.css";

const rupiah = (value) => `Rp${Number(value).toLocaleString("id-ID")}`;

// Ringkasan harga hasil terjemahan kueri, mis. "≤ Rp3.000.000" atau "Rp1.600.000 – Rp2.400.000".
function describePriceRange(info) {
  if (!info) return "";
  const { min_price: min, max_price: max, approximate } = info;
  if (min == null && max == null) return "";
  const range =
    min != null && max != null
      ? `${rupiah(min)} – ${rupiah(max)}`
      : max != null
        ? `maks. ${rupiah(max)}`
        : `min. ${rupiah(min)}`;
  return approximate ? `sekitar ${range}` : range;
}

const priceFilters = [
  { id: "under-500", label: "Di bawah Rp500rb" },
  { id: "under-1m", label: "Di bawah Rp1 juta" },
  { id: "over-1m", label: "Di atas Rp1 juta" },
];

// Dua kelompok kategori sesuai sketsa: Handphone (Android, iPhone) dan Others (sparepart & lainnya).
const categoryGroups = [
  {
    label: "Handphone",
    items: [
      { id: "Android", label: "Android" },
      { id: "iPhone", label: "iPhone" },
    ],
  },
  { label: "Others", items: [{ id: "others", label: "Sparepart & Aksesori" }] },
];

function SkeletonCard() {
  return (
    <div className="product-skeleton" aria-hidden="true">
      <div className="skeleton skeleton-image" />
      <div className="skeleton skeleton-line-short" />
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-price" />
      <div className="skeleton skeleton-action" />
    </div>
  );
}

export default function Katalog({
  products,
  loading,
  loadError,
  onRefresh,
  onLoadMore,
  filterPrice,
  onFilterPriceChange,
  category = "all",
  onCategoryChange = () => {},
  search = "",
  onClearSearch = () => {},
  loadingMore,
  hasMore,
  totalProducts,
  interpreted = null,
}) {
  const loadMoreRef = useRef(null);
  const secondProducts = useMemo(
    () => products.filter((product) => product.status_legal === "Second"),
    [products],
  );
  const filtered = secondProducts;

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (
      !sentinel ||
      !hasMore ||
      loading ||
      loadingMore ||
      loadError ||
      !("IntersectionObserver" in window)
    )
      return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onLoadMore();
      },
      { rootMargin: "180px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, loadError, onLoadMore]);

  return (
    <main>
      <section className="store-hero" id="beranda">
        <div className="hero-copy">
          <p className="eyebrow">
            <span /> TOKO HP PILIHAN MEDAN
          </p>
          <h1>
            Smartphone Murah,
            <br />
            <span>Belanja Lebih Mudah.</span>
          </h1>
          <p className="hero-description">
            HP second pilihan dengan harga bersahabat.
          </p>
          <div className="hero-actions">
            <a className="button-primary" href="#produk">
              Lihat HP second
            </a>
          </div>
        </div>
        <div className="hero-art" aria-label="Ilustrasi HP second pilihan">
          <span className="art-orbit" aria-hidden="true" />
          <span className="art-accent" aria-hidden="true" />
          <HeroPhones />
          <div className="art-caption">
            <b>HP SECOND</b>
            <span>MEDAN STORE</span>
          </div>
          <span className="art-plus" aria-hidden="true">
            +
          </span>
        </div>
      </section>

      <BannerSlider />

      <section className="catalog-section" id="produk">
        <div className="section-heading">
          <div>
            <h2>HP second pilihan</h2>
          </div>
          <button
            className="refresh-link"
            onClick={onRefresh}
            disabled={loading}
          >
            {loading ? "Memuat…" : "Perbarui"}
          </button>
        </div>

        <div className="category-bar" role="group" aria-label="Kategori produk">
          <button
            type="button"
            className={`category-chip category-all${category === "all" ? " active" : ""}`}
            onClick={() => onCategoryChange("all")}
            aria-pressed={category === "all"}
          >
            Semua
          </button>
          {categoryGroups.map((group) => (
            <div className="category-group" key={group.label}>
              <span className="category-group-label">{group.label}</span>
              {group.items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`category-chip${category === item.id ? " active" : ""}`}
                  onClick={() =>
                    onCategoryChange(category === item.id ? "all" : item.id)
                  }
                  aria-pressed={category === item.id}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </div>

        <div className="price-filters" role="group" aria-label="Filter harga">
          {priceFilters.map((filter) => (
            <button
              key={filter.id}
              className={`price-filter${filterPrice === filter.id ? " active" : ""}`}
              onClick={() =>
                onFilterPriceChange((active) =>
                  active === filter.id ? "all" : filter.id,
                )
              }
              aria-pressed={filterPrice === filter.id}
            >
              <span className="filter-check" aria-hidden="true">
                ✓
              </span>
              <span className="filter-copy">
                <strong>{filter.label}</strong>
              </span>
            </button>
          ))}
        </div>

        {search && (
          <div className="active-filter-row">
            <span>
              Pencarian: “{search}”
              {describePriceRange(interpreted) &&
                ` · Harga ${describePriceRange(interpreted)}`}
              {interpreted?.category && ` · ${interpreted.category}`}
            </span>
            <button onClick={onClearSearch}>Hapus pencarian</button>
          </div>
        )}

        {filterPrice !== "all" && (
          <div className="active-filter-row">
            <span>
              {priceFilters.find((filter) => filter.id === filterPrice)?.label}
            </span>
            <button onClick={() => onFilterPriceChange("all")}>
              Hapus filter
            </button>
          </div>
        )}

        <div className="results-line">
          <p>
            {loading
              ? "Menyiapkan katalog…"
              : `${filtered.length} dari ${totalProducts} HP second`}
          </p>
        </div>

        {loading ? (
          <>
            <BrandLoader compact message="Memuat katalog HP pilihan…" />
            <div className="product-grid" aria-label="Memuat katalog">
              {Array.from({ length: 4 }, (_, index) => (
                <SkeletonCard key={index} />
              ))}
            </div>
          </>
        ) : loadError && !filtered.length ? (
          <div className="catalog-empty catalog-error">
            <span className="empty-symbol">!</span>
            <h3>Katalog belum tersambung.</h3>
            <p>{loadError}</p>
            <button className="button-primary" onClick={onRefresh}>
              Coba muat lagi
            </button>
          </div>
        ) : filtered.length ? (
          <>
            <div className="product-grid">
              {filtered.map((item) => (
                <ProductCard key={item.id} item={item} />
              ))}
            </div>
            {loadError && (
              <div className="lazy-load-error" role="alert">
                <span>{loadError}</span>
                <button onClick={onLoadMore}>Coba lagi</button>
              </div>
            )}
            {hasMore && !loadError && (
              <div
                className="lazy-load-status"
                ref={loadMoreRef}
                role="status"
                aria-live="polite"
              >
                {loadingMore ? (
                  <BrandLoader
                    compact
                    message="Memuat pilihan HP berikutnya…"
                  />
                ) : (
                  <>
                    <span className="lazy-load-hint">
                      Gulir untuk memuat pilihan berikutnya
                    </span>
                    <button
                      className="lazy-load-button"
                      type="button"
                      onClick={onLoadMore}
                    >
                      Muat lainnya
                    </button>
                  </>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="catalog-empty">
            <span className="empty-symbol">⌕</span>
            <h3>
              {search || category !== "all" || filterPrice !== "all"
                ? "Produk tidak ditemukan."
                : "HP second segera hadir."}
            </h3>
            <p>
              {search || category !== "all" || filterPrice !== "all"
                ? "Coba kata kunci atau filter lain, atau tanyakan stok langsung ke ALDANI CELLULER."
                : "Tanyakan stok dan harga langsung ke ALDANI CELLULER."}
            </p>
            <WaButton type="order" className="button-primary">
              <WhatsAppIcon /> Tanya via WhatsApp
            </WaButton>
          </div>
        )}
      </section>

      <TrustSection />

      <Partnership />

      <footer className="store-footer" id="kontak">
        <div className="footer-brand">
          <strong>{STORE.name}</strong>
          <span>{STORE.subtitle}</span>
        </div>
        <div className="footer-links" aria-label="Kontak ALDANI CELLULER">
          <WaButton type="report" className="contact-button contact-whatsapp">
            <span className="contact-icon">
              <WhatsAppIcon />
            </span>
            <span className="contact-copy">
              <strong>Laporkan Masalah</strong>
              <small>{STORE.issuePhoneDisplay}</small>
            </span>
          </WaButton>
          <button className="contact-button" type="button" disabled>
            <span className="contact-icon" aria-hidden="true">
              ◎
            </span>
            <span className="contact-copy">
              <strong>Instagram</strong>
              <small>@{STORE.instagram} · Segera hadir</small>
            </span>
          </button>
          <button className="contact-button" type="button" disabled>
            <span className="contact-icon" aria-hidden="true">
              @
            </span>
            <span className="contact-copy">
              <strong>Email</strong>
              <small>{STORE.email} · Segera hadir</small>
            </span>
          </button>
        </div>
        <small className="footer-copyright">
          Medan Store · © {new Date().getFullYear()}
        </small>
      </footer>
    </main>
  );
}
