import { useCallback, useEffect, useState } from "react";
import {
  getMarketingOverview,
  getPendingReviews,
  updateReviewStatus,
} from "../../services/api";

function formatWib(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d) + " WIB";
}

export default function AdminReviews() {
  const [reviews, setReviews] = useState([]);
  const [trust, setTrust] = useState({ approved_count: 0, pending_count: 0, average_rating: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const [revRes, ovRes] = await Promise.all([
        getPendingReviews(),
        getMarketingOverview(),
      ]);
      setReviews(revRes.data || []);
      if (ovRes.data?.trust) setTrust(ovRes.data.trust);
      setError("");
    } catch (err) {
      setError(err.message || "Ulasan pembeli belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(true);
  }, [load]);

  const handleModerate = async (reviewId, status) => {
    setActionError("");
    setBusyId(reviewId);
    try {
      await updateReviewStatus(null, reviewId, status);
      await load(false);
    } catch (err) {
      setActionError(err.message || "Status ulasan gagal diperbarui.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="admin-page insight-page">
      <header className="admin-page-header">
        <div>
          <span className="admin-eyebrow">KEPERCAYAAN PELANGGAN</span>
          <h2>Moderasi Ulasan Pembeli</h2>
          <p className="subtitle">Setujui ulasan terverifikasi agar tampil di halaman depan toko.</p>
        </div>
        <button type="button" className="admin-refresh-button" onClick={() => load(true)}>
          Muat ulang
        </button>
      </header>

      <section className="insight-metrics" aria-label="Statistik ulasan">
        <article className="insight-metric metric-gold">
          <span>Rating rata-rata</span>
          <strong>{Number(trust.average_rating || 0).toFixed(1)} / 5</strong>
          <small>Dari ulasan disetujui</small>
        </article>
        <article className="insight-metric metric-mint">
          <span>Ulasan tayang</span>
          <strong>{trust.approved_count || 0}</strong>
          <small>Tampil di storefront</small>
        </article>
        <article className="insight-metric metric-blue">
          <span>Menunggu moderasi</span>
          <strong>{reviews.length}</strong>
          <small>Perlu tinjauan pendiri</small>
        </article>
      </section>

      <section className="insight-panel">
        <div className="insight-panel-head">
          <h3>Antrean Ulasan Pending</h3>
        </div>
        {actionError && <div className="admin-inline-error" role="alert">{actionError}</div>}
        {error && <div className="admin-inline-error" role="alert">{error}</div>}

        {loading && !reviews.length ? (
          <div className="admin-loading-state"><span className="admin-loader" /><p>Memuat ulasan…</p></div>
        ) : reviews.length === 0 ? (
          <p className="insight-empty">Semua ulasan pembeli sudah selesai dimoderasi.</p>
        ) : (
          <div className="insight-list">
            {reviews.map((rev) => (
              <div className="insight-order-row" key={rev.id}>
                <div>
                  <strong>
                    {rev.display_name} · {"★".repeat(Math.max(1, Math.min(5, rev.rating || 5)))}
                  </strong>
                  <p style={{ margin: "4px 0" }}>{rev.review_text}</p>
                  <small>
                    {rev.product_title} · Kode {rev.order_code} · {formatWib(rev.created_at)}
                  </small>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn-primary-sm"
                    disabled={busyId === rev.id}
                    onClick={() => handleModerate(rev.id, "approved")}
                  >
                    Setujui
                  </button>
                  <button
                    type="button"
                    className="admin-refresh-button"
                    disabled={busyId === rev.id}
                    onClick={() => handleModerate(rev.id, "rejected")}
                  >
                    Tolak
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
