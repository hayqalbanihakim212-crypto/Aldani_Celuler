const pool = require("../config/db");
const { logSystemEvent } = require("../utils/systemLog");
const { formatErrorMessage } = require("../utils/cookieEngine");

const EVENT_CATEGORIES = new Set(["security", "transmission", "forensic", "diagnostic"]);

const getSystemEvents = async (req, res) => {
  const input = req.method === "POST" && req.body && typeof req.body === "object" ? req.body : req.query;
  const limit = Math.min(100, Math.max(1, Number.parseInt(input.limit, 10) || 60));
  const beforeId = Number.parseInt(input.beforeId, 10);
  const category = input.category;
  const search = typeof input.search === "string" ? input.search.trim().slice(0, 80) : "";
  const conditions = [];
  const values = [];

  if (category && category !== "all") {
    if (!EVENT_CATEGORIES.has(category)) {
      return res.status(400).json({ success: false, message: "Kategori log tidak valid." });
    }
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }
  if (Number.isSafeInteger(beforeId) && beforeId > 0) {
    values.push(beforeId);
    conditions.push(`id < $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(event_type ILIKE $${values.length} OR message ILIKE $${values.length} OR request_id ILIKE $${values.length})`);
  }
  values.push(limit);
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const result = await pool.queryWithRetry(
      `SELECT id, request_id, category, severity, event_type, message,
              actor_user_id, metadata,
              (created_at AT TIME ZONE 'UTC') AS created_at
       FROM system_events ${where}
       ORDER BY id DESC LIMIT $${values.length}`,
      values,
    );
    res.json({ success: true, data: result.rows, nextBeforeId: result.rows.at(-1)?.id || null });
  } catch (error) {
    console.error("[ADMIN] System events:", formatErrorMessage(error));
    res.status(500).json({ success: false, message: "Log sistem belum dapat dimuat." });
  }
};

const getSystemOverview = async (_req, res) => {
  const overview = {
    api: "online",
    database: "checking",
    qx: "not_configured",
    checkedAt: new Date().toISOString(),
    eventsLastHour: { security: 0, transmission: 0, forensic: 0, diagnostic: 0 },
  };

  try {
    await pool.queryWithRetry("SELECT 1");
    overview.database = "online";
    const counts = await pool.queryWithRetry(
      `SELECT category, COUNT(*)::int AS count
       FROM system_events WHERE created_at >= NOW() - INTERVAL '1 hour'
       GROUP BY category`,
    );
    for (const row of counts.rows) overview.eventsLastHour[row.category] = row.count;
  } catch (error) {
    overview.database = "offline";
    overview.databaseError = "Database check failed";
    logSystemEvent({
      category: "diagnostic", severity: "error", eventType: "database_health_failed",
      message: "Database health query failed",
    });
  }

  const qxHealthUrl = process.env.QX_HEALTH_URL;
  if (qxHealthUrl) {
    try {
      const response = await fetch(qxHealthUrl, { signal: AbortSignal.timeout(1500) });
      const body = await response.json().catch(() => ({}));
      overview.qx = response.ok && body.ok ? "online" : "degraded";
    } catch {
      overview.qx = "offline";
    }
  }

  res.json({ success: true, data: overview });
};

const getMarketingDashboard = async (_req, res) => {
  try {
    const [summary, daily, statuses, topProducts, recentOrders, trust] = await Promise.all([
      pool.queryWithRetry(
        `SELECT COUNT(*)::int AS total_leads,
                COUNT(*) FILTER (WHERE status IN ('paid','completed'))::int AS converted_orders,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_orders,
                COALESCE(SUM(amount) FILTER (WHERE status IN ('paid','completed')), 0)::text AS confirmed_revenue
         FROM orders`,
      ),
      pool.queryWithRetry(
        `WITH days AS (
           SELECT generate_series(CURRENT_DATE - INTERVAL '13 days', CURRENT_DATE, INTERVAL '1 day')::date AS day
         ), daily AS (
           SELECT created_at::date AS day,
                  COUNT(*) FILTER (WHERE status IN ('paid','completed'))::int AS sales_count,
                  COALESCE(SUM(amount) FILTER (WHERE status IN ('paid','completed')), 0)::text AS revenue
           FROM orders WHERE created_at >= CURRENT_DATE - INTERVAL '13 days'
           GROUP BY created_at::date
         )
         SELECT days.day, COALESCE(daily.sales_count, 0)::int AS sales_count,
                COALESCE(daily.revenue, '0') AS revenue
         FROM days LEFT JOIN daily USING (day) ORDER BY days.day`,
      ),
      pool.queryWithRetry("SELECT status, COUNT(*)::int AS count FROM orders GROUP BY status"),
      pool.queryWithRetry(
        `SELECT product_title, COUNT(*)::int AS order_count,
                COALESCE(SUM(amount), 0)::text AS revenue
         FROM orders WHERE status IN ('paid','completed')
         GROUP BY product_title ORDER BY SUM(amount) DESC LIMIT 5`,
      ),
      pool.queryWithRetry(
        `SELECT id, order_code, product_title, amount::text, status,
                (created_at AT TIME ZONE 'UTC') AS created_at,
                (updated_at AT TIME ZONE 'UTC') AS updated_at
         FROM orders ORDER BY created_at DESC LIMIT 30`,
      ),
      pool.queryWithRetry(
        `SELECT COUNT(*) FILTER (WHERE status = 'approved')::int AS approved_count,
                COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count,
                COALESCE(ROUND(AVG(rating) FILTER (WHERE status = 'approved'), 1), 0)::float AS average_rating
         FROM customer_reviews`,
      ),
    ]);

    const totalLeads = summary.rows[0].total_leads;
    const convertedOrders = summary.rows[0].converted_orders;
    const stageCounts = Object.fromEntries(statuses.rows.map((row) => [row.status, row.count]));
    const pendingReviews = await pool.queryWithRetry(
      `SELECT r.id, r.display_name, r.rating, r.review_text,
              (r.created_at AT TIME ZONE 'UTC') AS created_at,
              o.order_code, o.product_title
       FROM customer_reviews r JOIN orders o ON o.id = r.order_id
       WHERE r.status = 'pending' ORDER BY r.created_at ASC LIMIT 20`,
    );

    res.json({
      success: true,
      data: {
        summary: {
          totalLeads,
          convertedOrders,
          completedOrders: summary.rows[0].completed_orders,
          confirmedRevenue: summary.rows[0].confirmed_revenue,
          conversionRate: totalLeads ? Math.round((convertedOrders / totalLeads) * 1000) / 10 : 0,
        },
        dailySales: daily.rows,
        orderStages: stageCounts,
        topProducts: topProducts.rows,
        recentOrders: recentOrders.rows,
        trust: trust.rows[0],
        pendingReviews: pendingReviews.rows,
      },
    });
  } catch (error) {
    console.error("[ADMIN] Marketing overview:", formatErrorMessage(error));
    res.status(500).json({ success: false, message: "Ringkasan pemasaran belum dapat dimuat." });
  }
};

const allowedTransitions = {
  inquiry: new Set(["contacted", "paid", "cancelled"]),
  contacted: new Set(["paid", "cancelled"]),
  paid: new Set(["completed", "cancelled"]),
  completed: new Set(),
  cancelled: new Set(),
};

const getMarketingOrders = async (req, res) => {
  const input = req.method === "POST" && req.body && typeof req.body === "object" ? req.body : req.query;
  const limit = Math.min(100, Math.max(1, Number.parseInt(input.limit, 10) || 40));
  const status = typeof input.status === "string" ? input.status.trim() : "";
  const search = typeof input.search === "string" ? input.search.trim().slice(0, 80) : "";
  const conditions = [];
  const values = [];
  if (status && status !== "all") {
    if (!Object.hasOwn(allowedTransitions, status)) {
      return res.status(400).json({ success: false, message: "Filter status pesanan tidak valid." });
    }
    values.push(status);
    conditions.push(`status = $${values.length}`);
  }
  if (search) {
    values.push(`%${search.replace(/[\%_]/g, "\$&")}%`);
    conditions.push(`(order_code ILIKE $${values.length} ESCAPE '\\' OR product_title ILIKE $${values.length} ESCAPE '\\')`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  values.push(limit);

  try {
    const result = await pool.queryWithRetry(
      `SELECT id, order_code, product_title, amount::text, status,
              (created_at AT TIME ZONE 'UTC') AS created_at,
              (updated_at AT TIME ZONE 'UTC') AS updated_at
       FROM orders ${where}
       ORDER BY created_at DESC LIMIT $${values.length}`,
      values,
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("[ADMIN] Marketing orders:", formatErrorMessage(error));
    res.status(500).json({ success: false, message: "Daftar pesanan belum dapat dimuat." });
  }
};

const updateOrderStatus = async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  if (!Number.isSafeInteger(id) || id < 1 || !Object.hasOwn(allowedTransitions, status)) {
    return res.status(400).json({ success: false, message: "Status transaksi tidak valid." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query("SELECT id, status FROM orders WHERE id = $1 FOR UPDATE", [id]);
    if (!current.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false, message: "Pesanan tidak ditemukan." });
    }
    const oldStatus = current.rows[0].status;
    if (!allowedTransitions[oldStatus]?.has(status)) {
      await client.query("ROLLBACK");
      return res.status(409).json({ success: false, message: "Perubahan status ini tidak diizinkan." });
    }
    const updated = await client.query(
      `UPDATE orders SET status = $1, updated_by = $2, updated_at = NOW()
       WHERE id = $3 RETURNING id, order_code, product_title, amount::text, status, (updated_at AT TIME ZONE 'UTC') AS updated_at`,
      [status, req.user.id, id],
    );
    await client.query("COMMIT");
    logSystemEvent({
      category: "forensic", severity: "success", eventType: "order_status_changed",
      message: `Order stage changed: ${oldStatus} → ${status}`,
      requestId: req.requestId, actorUserId: req.user.id,
      metadata: { orderId: id, previousStatus: oldStatus, nextStatus: status },
    });
    res.json({ success: true, data: updated.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("[ADMIN] Update order status:", formatErrorMessage(error));
    res.status(500).json({ success: false, message: "Status pesanan belum dapat diperbarui." });
  } finally {
    client.release();
  }
};

const updateReviewStatus = async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};
  if (!Number.isSafeInteger(id) || id < 1 || !["approved", "rejected"].includes(status)) {
    return res.status(400).json({ success: false, message: "Keputusan ulasan tidak valid." });
  }
  try {
    const result = await pool.queryWithRetry(
      `UPDATE customer_reviews
       SET status = $1, moderated_by = $2, moderated_at = NOW()
       WHERE id = $3 AND status = 'pending'
       RETURNING id, status, (moderated_at AT TIME ZONE 'UTC') AS moderated_at`,
      [status, req.user.id, id],
    );
    if (!result.rowCount) {
      return res.status(404).json({ success: false, message: "Ulasan pending tidak ditemukan." });
    }
    logSystemEvent({
      category: "forensic", severity: "success", eventType: "review_moderated",
      message: `Buyer review ${status}`,
      requestId: req.requestId, actorUserId: req.user.id, metadata: { reviewId: id, decision: status },
    });
    res.json({ success: true, data: result.rows[0] });
  } catch (error) {
    console.error("[ADMIN] Moderate review:", formatErrorMessage(error));
    res.status(500).json({ success: false, message: "Ulasan belum dapat diperbarui." });
  }
};

const getPendingReviews = async (_req, res) => {
  try {
    const result = await pool.queryWithRetry(
      `SELECT r.id, r.display_name, r.rating, r.review_text,
              (r.created_at AT TIME ZONE 'UTC') AS created_at,
              o.order_code, o.product_title
       FROM customer_reviews r JOIN orders o ON o.id = r.order_id
       WHERE r.status = 'pending' ORDER BY r.created_at ASC LIMIT 100`,
    );
    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error("[ADMIN] Pending reviews:", formatErrorMessage(error));
    res.status(500).json({ success: false, message: "Daftar ulasan belum dapat dimuat." });
  }
};

module.exports = {
  getSystemEvents,
  getSystemOverview,
  getMarketingDashboard,
  getMarketingOrders,
  updateOrderStatus,
  getPendingReviews,
  updateReviewStatus,
};
