import { useCallback, useEffect, useState } from "react";
import { formatRupiah } from "../../config/store";
import AnimatedCounter from "../../components/AnimatedCounter";
import { getMarketingOverview, updateReviewStatus, updateSaleStatus } from "../../services/api";

const ORDER_LABELS = {
  inquiry: "Minat masuk",
  contacted: "Dihubungi",
  paid: "Pembayaran masuk",
  completed: "Selesai",
  cancelled: "Dibatalkan",
};
const TRANSITIONS = {
  inquiry: ["contacted", "paid", "cancelled"],
  contacted: ["paid", "cancelled"],
  paid: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};
const money = (value) => formatRupiah(Number(value) || 0);

function Metric({ label, value, note, tone }) {
  return <article className={`insight-metric ${tone || ""}`}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>;
}

function SalesChart({ rows }) {
  const max = Math.max(1, ...rows.map((row) => Number(row.revenue) || 0));
  return (
    <div className="sales-chart" role="img" aria-label="Grafik pemasukan terkonfirmasi selama 14 hari">
      {rows.map((row) => {
        const amount = Number(row.revenue) || 0;
        const date = new Date(row.day);
        return (
          <div className="sales-chart-column" key={row.day} title={`${date.toLocaleDateString("id-ID")}: ${money(amount)}`}>
            <div className="sales-chart-bar-wrap"><span className="sales-chart-bar" style={{ height: `${amount ? Math.max(5, (amount / max) * 100) : 2}%` }} /></div>
            <small>{date.toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}</small>
          </div>
        );
      })}
    </div>
  );
}

export default function AdminMarketing({ token }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyKey, setBusyKey] = useState("");

  const refresh = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const response = await getMarketingOverview(token);
      setData(response.data);
      setError("");
    } catch (err) {
      setError(err.message || "Data pemasaran belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    refresh(true);
    const timer = window.setInterval(() => refresh(false), 15_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const changeOrderStatus = async (order, status) => {
    setActionError("");
    setBusyKey(`order-${order.id}`);
    try {
      await updateSaleStatus(token, order.id, status);
      await refresh(false);
    } catch (err) {
      setActionError(err.message || "Status pesanan belum dapat diubah.");
    } finally {
      setBusyKey("");
    }
  };

  const moderateReview = async (review, status) => {
    setActionError("");
    setBusyKey(`review-${review.id}`);
    try {
      await updateReviewStatus(token, review.id, status);
      await refresh(false);
    } catch (err) {
      setActionError(err.message || "Ulasan belum dapat diperbarui.");
    } finally {
      setBusyKey("");
    }
  };

  if (loading && !data) return <div className="admin-loading-state"><span className="admin-loader" /><p>Menyiapkan ringkasan pemasaran…</p></div>;
  if (error && !data) return <div className="admin-page"><div className="admin-error-panel"><strong>Dashboard belum tersambung</strong><p>{error}</p><button onClick={() => refresh(true)}>Coba lagi</button></div></div>;
  if (!data) return null;

  const summary = data.summary || {};
  const trust = data.trust || {};

  return (
    <div className="admin-page insight-page">
      <header className="admin-page-header">
        <div><span className="admin-eyebrow">RUANG PEMASARAN</span><h2>Dashboard Bang Manik</h2><p className="subtitle">Angka penjualan berasal dari transaksi yang dikonfirmasi tim.</p></div>
        <button className="admin-refresh-button" onClick={() => refresh(true)}>Perbarui data</button>
      </header>

      {actionError && <div className="admin-inline-error" role="alert">{actionError}</div>}
      {error && <div className="admin-inline-error" role="alert">{error}</div>}

      <section className="insight-metrics" aria-label="Ringkasan penjualan">
        <Metric label="Minat pemesanan" value={<AnimatedCounter value={summary.totalLeads || 0} />} note="Semua order dari website" tone="metric-blue" />
        <Metric label="Pembelian terkonfirmasi" value={<AnimatedCounter value={summary.convertedOrders || 0} />} note={`${summary.completedOrders || 0} transaksi selesai`} tone="metric-mint" />
        <Metric label="Nilai penjualan" value={<AnimatedCounter value={Number(summary.confirmedRevenue) || 0} formatter={money} />} note="Status dibayar atau selesai" tone="metric-gold" />
        <Metric label="Konversi" value={`${Number(summary.conversionRate || 0).toFixed(1)}%`} note="Dari minat ke transaksi terkonfirmasi" tone="metric-lilac" />
      </section>

      <div className="insight-main-grid">
        <section className="insight-panel">
          <div className="insight-panel-heading"><div><h3>Penjualan · 14 hari</h3><p>Omzet dari pesanan berstatus dibayar atau selesai</p></div><span className="chart-key"><i /> Terkonfirmasi</span></div>
          {data.dailySales?.length ? <SalesChart rows={data.dailySales} /> : <p className="admin-muted">Belum ada data penjualan.</p>}
        </section>
        <section className="insight-panel credibility-panel">
          <div className="insight-panel-heading"><div><h3>Kredibilitas pasar</h3><p>Data transaksi dan ulasan yang lolos pemeriksaan</p></div></div>
          <div className="credibility-score"><strong>{trust.approved_count ? Number(trust.average_rating).toFixed(1) : "—"}</strong><span>/ 5</span></div>
          <div className="credibility-stats"><div><strong>{trust.approved_count || 0}</strong><span>ulasan disetujui</span></div><div><strong>{summary.completedOrders || 0}</strong><span>transaksi selesai</span></div><div><strong>{trust.pending_count || 0}</strong><span>menunggu moderasi</span></div></div>
          <p className="credibility-note">Tidak ada skor buatan. Rata-rata hanya dihitung dari ulasan pesanan selesai yang disetujui.</p>
        </section>
      </div>

      <section className="insight-panel">
        <div className="insight-panel-heading"><div><h3>Permintaan produk</h3><p>Produk dengan nilai transaksi terkonfirmasi tertinggi</p></div></div>
        {data.topProducts?.length ? <div className="top-product-list">{data.topProducts.map((product, index) => <div className="top-product-row" key={product.product_title}><span className="top-product-rank">{String(index + 1).padStart(2, "0")}</span><strong>{product.product_title}</strong><span>{product.order_count} transaksi</span><b>{money(product.revenue)}</b></div>)}</div> : <p className="admin-muted">Belum ada transaksi terkonfirmasi untuk dibandingkan.</p>}
      </section>

      <section className="insight-panel">
        <div className="insight-panel-heading"><div><h3>Alur pesanan WhatsApp</h3><p>Minat website bukan otomatis penjualan. Perbarui tahap setelah dikonfirmasi tim.</p></div></div>
        {data.recentOrders?.length ? (
          <div className="table-wrap"><table className="req-table insight-table"><thead><tr><th>Kode</th><th>Produk</th><th>Nilai</th><th>Tahap</th><th>Masuk</th><th>Perbarui</th></tr></thead><tbody>
            {data.recentOrders.map((order) => <OrderRow key={order.id} order={order} busy={busyKey === `order-${order.id}`} onChange={changeOrderStatus} />)}
          </tbody></table></div>
        ) : <p className="admin-muted">Belum ada minat pemesanan.</p>}
      </section>

      <section className="insight-panel">
        <div className="insight-panel-heading"><div><h3>Moderasi ulasan pembeli</h3><p>Hanya pembeli dengan pesanan selesai dapat mengirim ulasan.</p></div><span className="moderation-count">{data.pendingReviews?.length || 0} menunggu</span></div>
        {data.pendingReviews?.length ? <div className="review-moderation-list">{data.pendingReviews.map((review) => <article className="moderation-card" key={review.id}><div className="moderation-card-top"><div><strong>{review.display_name}</strong><small>{review.product_title} · kode {review.order_code}</small></div><span className="trust-stars">{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span></div><p>{review.review_text}</p><div className="moderation-actions"><button disabled={busyKey === `review-${review.id}`} onClick={() => moderateReview(review, "approved")}>Setujui tayang</button><button className="moderation-reject" disabled={busyKey === `review-${review.id}`} onClick={() => moderateReview(review, "rejected")}>Tolak</button></div></article>)}</div> : <p className="admin-muted">Tidak ada ulasan yang menunggu.</p>}
      </section>
    </div>
  );
}

function OrderRow({ order, busy, onChange }) {
  const nextStatuses = TRANSITIONS[order.status] || [];
  const [nextStatus, setNextStatus] = useState(nextStatuses[0] || "");
  useEffect(() => setNextStatus((TRANSITIONS[order.status] || [])[0] || ""), [order.status]);
  return (
    <tr>
      <td><code className="order-code">{order.order_code}</code></td>
      <td>{order.product_title}</td>
      <td>{money(order.amount)}</td>
      <td><span className={`order-stage stage-${order.status}`}>{ORDER_LABELS[order.status]}</span></td>
      <td>{new Date(order.created_at).toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}</td>
      <td>{nextStatuses.length ? <div className="order-update"><select value={nextStatus} onChange={(event) => setNextStatus(event.target.value)} aria-label={`Tahap baru ${order.order_code}`}>{nextStatuses.map((status) => <option key={status} value={status}>{ORDER_LABELS[status]}</option>)}</select><button disabled={busy || !nextStatus} onClick={() => onChange(order, nextStatus)}>{busy ? "…" : "Simpan"}</button></div> : <span className="admin-muted">Final</span>}</td>
    </tr>
  );
}
