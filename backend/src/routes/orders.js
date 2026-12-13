const express = require("express");
const crypto = require("node:crypto");
const pool = require("../config/db");
const { logSystemEvent } = require("../utils/systemLog");
const { requireOrderCaptcha } = require("../middleware/qxPassport");

const router = express.Router();
const PRODUCT_CATEGORIES = ["Android", "iPhone", "Tablet", "Aksesori"];
const whatsappNumber = (process.env.STORE_WHATSAPP_NUMBER || "6283836490900").replace(/\D/g, "");

router.post("/prepare", requireOrderCaptcha, async (req, res) => {
  if (!req.qxBuyerIdentityHash || !req.body || Object.keys(req.body).length !== 1 || !Number.isSafeInteger(req.body.productId) || req.body.productId < 1) {
    return res.status(400).json({ success: false, message: "Produk yang dipilih tidak valid." });
  }

  try {
    const result = await pool.query(
      `SELECT id, title, price, type, status_legal, size, owner
       FROM products
       WHERE id = $1 AND type = ANY($2) AND status_legal = 'Second'`,
      [req.body.productId, PRODUCT_CATEGORIES],
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Produk sudah tidak tersedia." });
    }

    const product = result.rows[0];
    const orderCode = crypto.randomBytes(8).toString("hex").toUpperCase();
    const order = await pool.query(
      `INSERT INTO orders (order_code, product_id, product_title, amount, status, buyer_identity_hash)
       VALUES ($1, $2, $3, $4, 'inquiry', $5)
       RETURNING id, order_code`,
      [orderCode, product.id, product.title, product.price, req.qxBuyerIdentityHash],
    );
    const formatPrice = new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(Number(product.price) || 0);
    const details = [
      `Produk: ${product.title}`,
      `Kategori: ${product.type || "Smartphone"}`,
      product.size ? `Varian: ${product.size}` : "",
      `Kondisi: ${product.status_legal}`,
      `Harga: ${formatPrice}`,
      `Kode pesanan: ${order.rows[0].order_code}`,
      product.owner ? `Garansi/kelengkapan: ${product.owner}` : "",
    ].filter(Boolean);
    const message = [
      "Halo ALDANI CELLULER, saya ingin memesan HP berikut:",
      "",
      ...details,
      "",
      "Mohon konfirmasi stok dan langkah pemesanannya. Terima kasih.",
    ].join("\n");

    logSystemEvent({
      category: "forensic", severity: "info", eventType: "order_inquiry_created",
      message: "A CAPTCHA-verified buyer started a WhatsApp order inquiry",
      requestId: req.requestId,
      metadata: { orderId: order.rows[0].id, productId: product.id, amount: Number(product.price) },
    });
    res.json({ success: true, data: {
      orderCode: order.rows[0].order_code,
      whatsappUrl: `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`,
    } });
  } catch (error) {
    console.error("[ORDER] Prepare error:", error.message);
    res.status(500).json({ success: false, message: "Pesanan belum dapat disiapkan." });
  }
});

module.exports = router;
