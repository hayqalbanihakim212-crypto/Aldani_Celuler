const pool = require("../config/db");
const { logSystemEvent } = require("../utils/systemLog");
const { formatErrorMessage } = require("../utils/cookieEngine");

const MAX_BANNERS = 10;
const PRIVATE_HOST_RE = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[::1\])/i;

// Hanya URL https publik; kosong diperbolehkan jika `optional`.
const safeHttpsUrl = (value, { optional = false } = {}) => {
  if (value === undefined || value === null || value === "") return optional ? "" : null;
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || PRIVATE_HOST_RE.test(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
};

const cleanTitle = (value) => (typeof value === "string" ? value.trim().slice(0, 120) : "");

// GET /api/banners  [publik] — hanya banner aktif
const getPublicBanners = async (_req, res) => {
  try {
    const result = await pool.queryWithRetry(
      `SELECT id, title, image_url, link_url
         FROM banners WHERE is_active = TRUE
        ORDER BY sort_order ASC, id ASC LIMIT $1`,
      [MAX_BANNERS],
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error("[BANNER] getPublicBanners:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Banner belum dapat dimuat." });
  }
};

// POST /api/banners/admin/query  [admin] — semua banner
const getAllBanners = async (_req, res) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  try {
    const result = await pool.queryWithRetry(
      `SELECT id, title, image_url, link_url, sort_order, is_active, created_at
         FROM banners ORDER BY sort_order ASC, id ASC LIMIT 100`,
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    console.error("[BANNER] getAllBanners:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// POST /api/banners  [admin]
const createBanner = async (req, res) => {
  try {
    const imageUrl = safeHttpsUrl(req.body?.image_url);
    const linkUrl = safeHttpsUrl(req.body?.link_url, { optional: true });
    if (!imageUrl) return res.status(400).json({ success: false, message: "Gambar banner harus berupa URL HTTPS yang valid." });
    if (linkUrl === null) return res.status(400).json({ success: false, message: "Link banner harus berupa URL HTTPS yang valid (atau dikosongkan)." });

    const count = await pool.queryWithRetry("SELECT COUNT(*)::int AS n FROM banners");
    if (count.rows[0].n >= MAX_BANNERS) {
      return res.status(400).json({ success: false, message: `Maksimal ${MAX_BANNERS} banner. Hapus salah satu terlebih dahulu.` });
    }

    const result = await pool.queryWithRetry(
      `INSERT INTO banners (title, image_url, link_url, sort_order)
       VALUES ($1, $2, $3, COALESCE((SELECT MAX(sort_order) + 1 FROM banners), 0))
       RETURNING id, title, image_url, link_url, sort_order, is_active, created_at`,
      [cleanTitle(req.body?.title), imageUrl, linkUrl],
    );
    logSystemEvent({
      category: "forensic", severity: "success", eventType: "banner_created",
      message: "Banner added", requestId: req.requestId, actorUserId: req.user?.id || null,
      metadata: { bannerId: result.rows[0].id },
    });
    res.status(201).json({ success: true, message: "Banner ditambahkan", data: result.rows[0] });
  } catch (err) {
    console.error("[BANNER] createBanner:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// PATCH /api/banners/:id  [admin] — title, link_url, is_active, sort_order
const updateBanner = async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "ID tidak valid" });

    const sets = [];
    const values = [];
    const body = req.body || {};
    if (body.title !== undefined) { values.push(cleanTitle(body.title)); sets.push(`title = $${values.length}`); }
    if (body.link_url !== undefined) {
      const link = safeHttpsUrl(body.link_url, { optional: true });
      if (link === null) return res.status(400).json({ success: false, message: "Link banner tidak valid." });
      values.push(link); sets.push(`link_url = $${values.length}`);
    }
    if (body.is_active !== undefined) { values.push(Boolean(body.is_active)); sets.push(`is_active = $${values.length}`); }
    if (body.sort_order !== undefined) {
      const order = Number(body.sort_order);
      if (!Number.isSafeInteger(order) || order < 0 || order > 1000) return res.status(400).json({ success: false, message: "Urutan tidak valid." });
      values.push(order); sets.push(`sort_order = $${values.length}`);
    }
    if (!sets.length) return res.status(400).json({ success: false, message: "Tidak ada perubahan." });

    values.push(id);
    const result = await pool.queryWithRetry(
      `UPDATE banners SET ${sets.join(", ")}, updated_at = NOW() WHERE id = $${values.length}
       RETURNING id, title, image_url, link_url, sort_order, is_active, created_at`,
      values,
    );
    if (!result.rows.length) return res.status(404).json({ success: false, message: "Banner tidak ditemukan" });
    res.json({ success: true, message: "Banner diperbarui", data: result.rows[0] });
  } catch (err) {
    console.error("[BANNER] updateBanner:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// DELETE /api/banners/:id  [admin]
const deleteBanner = async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ success: false, message: "ID tidak valid" });
    const result = await pool.queryWithRetry("DELETE FROM banners WHERE id = $1 RETURNING id", [id]);
    if (!result.rows.length) return res.status(404).json({ success: false, message: "Banner tidak ditemukan" });
    logSystemEvent({
      category: "forensic", severity: "warn", eventType: "banner_deleted",
      message: "Banner deleted", requestId: req.requestId, actorUserId: req.user?.id || null,
      metadata: { bannerId: id },
    });
    res.json({ success: true, message: "Banner dihapus" });
  } catch (err) {
    console.error("[BANNER] deleteBanner:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Server error" });
  }
};

module.exports = { getPublicBanners, getAllBanners, createBanner, updateBanner, deleteBanner };
