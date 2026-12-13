import { useCallback, useEffect, useState } from "react";
import { formatRupiah } from "../../config/store";
import AnimatedCounter from "../../components/AnimatedCounter";
import { getMarketingOrders, updateSaleStatus } from "../../services/api";

const ORDER_LABELS = {
  all: "Semua",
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

const ACTION_LABELS = {
  contacted: "Hubungi",
  paid: "Dibayar",
  completed: "Selesai",
  cancelled: "Batalkan",
};

const money = (value) => formatRupiah(Number(value) || 0);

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

function escapeCsv(val) {
  const s = String(val ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function AdminOrders() {
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const loadOrders = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    try {
      const res = await getMarketingOrders({
        status: statusFilter,
        search: search.trim(),
        limit: 80,
      });
      setOrders(res.data || []);
      setError("");
    } catch (err) {
      setError(err.message || "Daftar pesanan belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const t = window.setTimeout(() => loadOrders(true), 150);
    return () => window.clearTimeout(t);
  }, [loadOrders]);

  const handleStatusChange = async (order, nextStatus) => {
    setActionError("");
    setBusyId(order.id);
    try {
      await updateSaleStatus(null, order.id, nextStatus);
      await loadOrders(false);
    } catch (err) {
      setActionError(err.message || "Status pesanan gagal diperbarui.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDownloadCsv = () => {
    const header = ["Kode", "Produk", "Nominal", "Status", "Dibuat", "Diperbarui"];
    const lines = [
      header.join(","),
      ...orders.map((o) =>
        [
          escapeCsv(o.order_code),
          escapeCsv(o.product_title),
          escapeCsv(o.amount),
          escapeCsv(ORDER_LABELS[o.status] || o.status),
          escapeCsv(formatWib(o.created_at)),
          escapeCsv(formatWib(o.updated_at)),
        ].join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pesanan-aldanicelluler-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalNominal = orders
    .filter((o) => o.status === "paid" || o.status === "completed")
    .reduce((sum, o) => sum + (Number(o.amount) || 0), 0);

  return (
    <div className="admin-page insight-page">
      <header className="admin-page-header">
        <div>
          <span className="admin-eyebrow">MANAJEMEN PESANAN</span>
          <h2>Pesanan &amp; Tindak Lanjut</h2>
          <p className="subtitle">Pantau minat pembeli dari website hingga transaksi selesai.</p>
        </div>
        <div className="admin-header-actions" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button type="button" className="admin-refresh-button" onClick={handleDownloadCsv} disabled={!orders.length}>
            Unduh CSV
          </button>
          <button type="button" className="admin-refresh-button" onClick={() => loadOrders(true)}>
            Muat ulang
          </button>
        </div>
      </header>

      <section className="insight-metrics" aria-label="Ringkasan filter pesanan">
        <article className="insight-metric metric-blue">
          <span>Total ditampilkan</span>
          <strong><AnimatedCounter value={orders.length} /></strong>
          <small>Sesuai filter aktif</small>
        </article>
        <article className="insight-metric metric-gold">
          <span>Minat baru</span>
          <strong><AnimatedCounter value={orders.filter((o) => o.status === "inquiry").length} /></strong>
          <small>Perlu segera dihubungi</small>
        </article>
        <article className="insight-metric metric-mint">
          <span>Omzet terkonfirmasi</span>
          <strong><AnimatedCounter value={totalNominal} formatter={money} /></strong>
          <small>Status dibayar &amp; selesai</small>
        </article>
      </section>

      <section className="insight-panel">
        <div className="insight-panel-head admin-orders-toolbar">
          <div className="admin-orders-chips">
            {Object.entries(ORDER_LABELS).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`admin-chip-btn${statusFilter === key ? " active" : ""}`}
                onClick={() => setStatusFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode pesanan atau nama HP…"
            aria-label="Cari pesanan"
            className="admin-orders-search"
          />
        </div>

        {actionError && <div className="admin-inline-error" role="alert">{actionError}</div>}
        {error && <div className="admin-inline-error" role="alert">{error}</div>}

        {loading && !orders.length ? (
          <div className="admin-loading-state"><span className="admin-loader" /><p>Memuat daftar pesanan…</p></div>
        ) : orders.length === 0 ? (
          <p className="insight-empty">Belum ada pesanan yang sesuai filter.</p>
        ) : (
          <div className="insight-list">
            {orders.map((order) => {
              const nextOptions = TRANSITIONS[order.status] || [];
              return (
                <div className="insight-order-row" key={order.id}>
                  <div>
                    <strong>{order.product_title}</strong>
                    <small>
                      Kode {order.order_code} · {money(order.amount)} · {formatWib(order.created_at)}
                    </small>
                  </div>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                    <span className={`insight-pill status-${order.status}`}>
                      {ORDER_LABELS[order.status] || order.status}
                    </span>
                    {nextOptions.map((next) => (
                      <button
                        key={next}
                        type="button"
                        className="admin-refresh-button"
                        disabled={busyId === order.id}
                        onClick={() => handleStatusChange(order, next)}
                      >
                        {ACTION_LABELS[next] || next}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
