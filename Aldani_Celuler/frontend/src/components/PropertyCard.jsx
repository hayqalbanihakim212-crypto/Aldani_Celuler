import { useState } from "react";
import { formatRupiah } from "../config/store";
import { prepareProductOrder } from "../services/api";
import WhatsAppIcon from "./WhatsAppIcon";

export default function PropertyCard({ item, preview = false }) {
  const images = Array.isArray(item.images) ? item.images.filter(Boolean) : [];
  const condition = "Second";
  const [ordering, setOrdering] = useState(false);
  const [orderError, setOrderError] = useState("");

  const startOrder = async () => {
    if (ordering) return;
    setOrdering(true);
    setOrderError("");
    try {
      const response = await prepareProductOrder(item.id);
      window.location.assign(response.data.whatsappUrl);
    } catch (error) {
      setOrderError(error.message || "Pesanan belum dapat diproses.");
    } finally {
      setOrdering(false);
    }
  };

  return (
    <article className={`product-card${preview ? " product-card-preview" : ""}`}>
      <div className="product-image-wrap">
        {images[0] ? (
          <img
            src={images[0]}
            alt={item.title}
            className="product-image"
            loading="lazy"
            decoding="async"
            onError={(event) => { event.currentTarget.style.visibility = "hidden"; }}
          />
        ) : (
          <div className="product-placeholder" aria-label="Gambar produk belum tersedia">
            <span className="placeholder-shape" />
            <span className="placeholder-phone"><i /></span>
            <span className="placeholder-label">{item.type || "SMARTPHONE"}</span>
          </div>
        )}
        <span className="product-condition">{condition}</span>
      </div>
      <div className="product-info">
        <div className="product-meta"><span>{item.type || "Smartphone"}</span><span>{item.location || "Medan"}</span></div>
        <h3>{item.title}</h3>
        {item.size && <p className="product-variant">{item.size}</p>}
        {item.owner && <p className="product-variant">Garansi: {item.owner}</p>}
        {item.description && <p className="product-description">{item.description}</p>}
        <div className="product-bottom">
          <div className="product-price"><small>Harga</small><strong>{item.price ? formatRupiah(item.price) : "Harga produk"}</strong></div>
          <span className="price-stamp" aria-hidden="true">IDR</span>
        </div>
        <button className="product-order" type="button" onClick={preview ? undefined : startOrder} disabled={preview || ordering} aria-label={preview ? "Pratinjau tombol pesan" : undefined}>
          <WhatsAppIcon /> {ordering ? "Memeriksa pesanan…" : "Pesan Sekarang"}
        </button>
        {!preview && orderError && <p className="order-error" role="alert">{orderError}</p>}
      </div>
    </article>
  );
}
