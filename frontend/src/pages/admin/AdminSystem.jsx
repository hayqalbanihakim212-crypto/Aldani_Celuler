import { useCallback, useEffect, useState } from "react";
import { getSystemEvents, getSystemOverview } from "../../services/api";

const FILTERS = [
  ["all", "Semua"],
  ["security", "Keamanan"],
  ["transmission", "Transmisi API"],
  ["forensic", "Forensik"],
  ["diagnostic", "Diagnostik"],
];

function formatWibTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleTimeString("id-ID", {
    hour12: false,
    timeZone: "Asia/Jakarta",
  });
}

function StatePill({ label, state }) {
  const names = {
    online: "Aktif",
    offline: "Terputus",
    degraded: "Perlu perhatian",
    not_configured: "Belum dihubungkan",
    checking: "Memeriksa",
  };
  return (
    <div className="system-state-card">
      <span>{label}</span>
      <strong className={`system-state state-${state}`}>{names[state] || state}</strong>
    </div>
  );
}

function exportCsv(events) {
  const rows = [
    ["Waktu (WIB)", "Kategori", "Severity", "Event", "Pesan", "Request ID"],
    ...events.map((event) => [
      formatWibTime(event.created_at),
      event.category,
      event.severity,
      event.event_type,
      event.message,
      event.request_id || "",
    ]),
  ];
  const csv = rows
    .map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `aldanicelluler-system-events-${new Date().toISOString().slice(0, 10)}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function AdminSystem() {
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [events, setEvents] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paused, setPaused] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const filters = { limit: 80 };
      if (category !== "all") filters.category = category;
      if (search.trim()) filters.search = search.trim();
      const [system, logResponse] = await Promise.all([
        getSystemOverview(),
        getSystemEvents(filters),
      ]);
      setOverview(system.data);
      setEvents((logResponse.data || []).slice().reverse());
      setError("");
    } catch (err) {
      setError(err.message || "Data observabilitas belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    setLoading(true);
    refresh();
    if (paused) return undefined;
    const timer = window.setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        refresh();
      }
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [refresh, paused]);

  const counts = overview?.eventsLastHour || {};
  const maxCount = Math.max(1, ...Object.values(counts).map(Number));

  return (
    <div className="admin-page system-page">
      <header className="admin-page-header">
        <div>
          <span className="admin-eyebrow">OBSERVABILITAS · ADMIN SISTEM</span>
          <h2>Security Operations</h2>
          <p className="subtitle">Keamanan, transmisi, forensik, dan diagnostik layanan.</p>
        </div>
        <div className="system-live-controls">
          <span className="system-live-badge">
            <span className={`system-live-dot${paused ? " paused" : ""}`} />
            {paused ? "Dijeda" : "Live · 5 detik"}
          </span>
          <button
            type="button"
            className="admin-refresh-button"
            onClick={() => setPaused((value) => !value)}
          >
            {paused ? "Lanjutkan" : "Jeda"}
          </button>
          <button
            type="button"
            className="admin-refresh-button"
            onClick={() => refresh()}
          >
            Ambil log
          </button>
        </div>
      </header>

      {error && (
        <div className="admin-inline-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => refresh()}>Coba lagi</button>
        </div>
      )}

      <section className="system-state-grid" aria-label="Status layanan">
        <StatePill label="API toko" state={overview?.api || "checking"} />
        <StatePill label="PostgreSQL" state={overview?.database || "checking"} />
        <StatePill label="qX Security" state={overview?.qx || "checking"} />
        <div className="system-state-card">
          <span>Pemeriksaan terakhir</span>
          <strong>{formatWibTime(overview?.checkedAt)} WIB</strong>
        </div>
      </section>

      <section className="system-panel system-flow-panel">
        <div className="insight-panel-heading">
          <div>
            <h3>Jalur layanan</h3>
            <p>Lapisan yang dilalui pemesanan dan data toko</p>
          </div>
        </div>
        <div className="system-flow-diagram" role="img" aria-label="Alur pembeli ke qX Security, API ALDANI CELLULER, PostgreSQL, dan WhatsApp">
          <FlowNode title="Pembeli" detail="Website" />
          <span className="flow-arrow">→</span>
          <FlowNode title="qX Gate" detail="WAF + CAPTCHA" status={overview?.qx} />
          <span className="flow-arrow">→</span>
          <FlowNode title="API Toko" detail="Cookie + RBAC" status={overview?.api} />
          <span className="flow-arrow">→</span>
          <FlowNode title="PostgreSQL" detail="Data + audit" status={overview?.database} />
          <span className="flow-arrow">→</span>
          <FlowNode title="WhatsApp" detail="Konfirmasi toko" />
        </div>
      </section>

      <div className="system-dashboard-grid">
        <section className="system-panel">
          <div className="insight-panel-heading">
            <div>
              <h3>Aktivitas 1 jam</h3>
              <p>Jumlah event per kategori</p>
            </div>
          </div>
          <div className="event-distribution">
            {FILTERS.slice(1).map(([key, label]) => (
              <div className="event-distribution-row" key={key}>
                <span>{label}</span>
                <div className="event-bar-track">
                  <i
                    className={`event-bar event-bar-${key}`}
                    style={{ width: `${Math.max(2, (Number(counts[key] || 0) / maxCount) * 100)}%` }}
                  />
                </div>
                <strong>{counts[key] || 0}</strong>
              </div>
            ))}
          </div>
        </section>

        <section className="system-panel log-taxonomy">
          <div className="insight-panel-heading">
            <div>
              <h3>Jejak yang dicatat</h3>
              <p>Isi log dibatasi agar tidak menyimpan rahasia pelanggan.</p>
            </div>
          </div>
          <ul>
            <li><b>Keamanan</b><span>Login, izin peran, CAPTCHA, WAF, replay</span></li>
            <li><b>Transmisi</b><span>Rute API, status, durasi, request ID</span></li>
            <li><b>Forensik</b><span>Pesanan, perubahan status, moderasi ulasan</span></li>
            <li><b>Diagnostik</b><span>Koneksi database, kegagalan layanan</span></li>
          </ul>
        </section>
      </div>

      <section className="system-panel terminal-panel">
        <div className="terminal-heading">
          <div>
            <span className="terminal-lights"><i /><i /><i /></span>
            <strong>aldanicelluler / system-events</strong>
            <small>{loading ? "MEMUAT" : `${events.length} event`}</small>
          </div>
          <div className="terminal-heading-actions">
            <input
              type="search"
              className="terminal-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari event / request ID…"
              aria-label="Cari log sistem"
            />
            <button type="button" onClick={() => exportCsv(events)} disabled={!events.length}>
              Unduh CSV
            </button>
          </div>
        </div>
        <div className="terminal-toolbar" role="group" aria-label="Filter event log">
          {FILTERS.map(([key, label]) => (
            <button
              type="button"
              key={key}
              className={category === key ? "active" : ""}
              onClick={() => setCategory(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="terminal-log" role="log" aria-live="polite" aria-relevant="additions text">
          {events.length ? (
            events.map((event) => <TerminalEvent key={event.id} event={event} />)
          ) : (
            <div className="terminal-empty">
              {loading ? "Menunggu event sistem…" : "Belum ada event pada filter ini."}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function FlowNode({ title, detail, status }) {
  return (
    <div className={`flow-node${status === "offline" ? " flow-node-offline" : ""}`}>
      <strong>{title}</strong>
      <small>{detail}</small>
    </div>
  );
}

function TerminalEvent({ event }) {
  const time = formatWibTime(event.created_at);
  return (
    <div className={`terminal-event severity-${event.severity}`}>
      <time>{time}</time>
      <span className={`terminal-category category-${event.category}`}>{event.category}</span>
      <b>{event.event_type}</b>
      <span className="terminal-message">{event.message}</span>
      <small>{event.request_id || `#${event.id}`}</small>
    </div>
  );
}
