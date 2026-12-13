const pool = require("../config/db");
const { logSystemEvent } = require("../utils/systemLog");

function cleanText(value, max) {
  return value.trim().replace(/<[^>]*>/g, "").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max);
}

const getPublicReviews = async (_req, res) => {
  try {
    const [reviews, summary, purchaseStats] = await Promise.all([
      pool.queryWithRetry(
        `SELECT r.display_name, r.rating, r.review_text, o.product_title, r.created_at
         FROM customer_reviews r JOIN orders o ON o.id = r.order_id
         WHERE r.status = 'approved' AND r.consent_publish = TRUE AND o.status = 'completed'
         ORDER BY r.moderated_at DESC LIMIT 12`,
      ),
      pool.queryWithRetry(
        `SELECT COUNT(*)::int AS count,
                COALESCE(ROUND(AVG(rating), 1), 0)::float AS average_rating
         FROM customer_reviews r JOIN orders o ON o.id = r.order_id
         WHERE r.status = 'approved' AND r.consent_publish = TRUE AND o.status = 'completed'`,
      ),
      pool.queryWithRetry(
        `SELECT COUNT(*) FILTER (WHERE status IN ('paid', 'completed'))::int AS confirmed_purchases,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_purchases,
                COUNT(*)::int AS total_inquiries
         FROM orders`,
      ),
    ]);
    res.json({
      success: true,
      data: {
        reviews: reviews.rows,
        ...summary.rows[0],
        purchase_stats: purchaseStats.rows[0],
      },
    });
  } catch (error) {
    console.error("[REVIEWS] Public list:", error.message);
    res.status(500).json({ success: false, message: "Ulasan belum dapat dimuat." });
  }
};

const submitReview = async (req, res) => {
  const body = req.body || {};
  const allowedKeys = new Set(["orderCode", "displayName", "rating", "reviewText", "consentPublish"]);
  if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
    return res.status(400).json({ success: false, message: "Data ulasan tidak valid." });
  }
  if (typeof body.orderCode !== "string" || !/^[A-F0-9]{16}$/.test(body.orderCode.trim().toUpperCase()) ||
      !Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5 ||
      typeof body.reviewText !== "string" || body.reviewText.trim().length < 15 || body.reviewText.trim().length > 700 ||
      typeof body.displayName !== "string" || body.displayName.trim().length > 60 || body.consentPublish !== true) {
    return res.status(400).json({ success: false, message: "Isi kode pesanan, rating, ulasan, dan persetujuan publikasi." });
  }

  try {
    if (!req.qxBuyerIdentityHash) {
      return res.status(403).json({ success: false, message: "Identitas pembeli belum terverifikasi." });
    }
    const order = await pool.query(
      `SELECT id FROM orders
       WHERE order_code = $1 AND status = 'completed' AND buyer_identity_hash = $2`,
      [body.orderCode.trim().toUpperCase(), req.qxBuyerIdentityHash],
    );
    if (!order.rowCount) {
      return res.status(400).json({ success: false, message: "Kode pesanan belum terverifikasi sebagai transaksi selesai." });
    }
    const review = await pool.query(
      `INSERT INTO customer_reviews (order_id, display_name, rating, review_text, consent_publish)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (order_id) DO NOTHING
       RETURNING id, status, created_at`,
      [
        order.rows[0].id,
        cleanText(body.displayName, 60) || "Pembeli terverifikasi",
        body.rating,
        cleanText(body.reviewText, 700),
      ],
    );
    if (!review.rowCount) {
      return res.status(409).json({ success: false, message: "Satu ulasan sudah dikirim untuk pesanan ini." });
    }
    logSystemEvent({
      category: "forensic", severity: "info", eventType: "verified_buyer_review_submitted",
      message: "A completed-order buyer submitted a review for moderation",
      requestId: req.requestId, metadata: { reviewId: review.rows[0].id, orderId: order.rows[0].id },
    });
    res.status(201).json({ success: true, message: "Ulasan diterima dan menunggu pemeriksaan tim." });
  } catch (error) {
    console.error("[REVIEWS] Submit:", error.message);
    res.status(500).json({ success: false, message: "Ulasan belum dapat dikirim." });
  }
};

module.exports = { getPublicReviews, submitReview };
