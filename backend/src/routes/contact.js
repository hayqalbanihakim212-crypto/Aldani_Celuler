const express = require("express");
const { requireContactCaptcha } = require("../middleware/qxPassport");
const { logSystemEvent } = require("../utils/systemLog");

const router = express.Router();
const digits = (value) => value.replace(/\D/g, "");
const STORE = digits(process.env.STORE_WHATSAPP_NUMBER || "6283836490900");
const REPORT = digits(process.env.REPORT_WHATSAPP_NUMBER || "6287796095892");
const TARGETS = {
  chat: [STORE, "Halo ALDANI CELLULER, saya ingin bertanya tentang produk."],
  order: [STORE, "Halo ALDANI CELLULER, saya ingin memesan barang lainnya."],
  report: [REPORT, "Halo ALDANI CELLULER, saya ingin melaporkan masalah: "],
};

router.post("/prepare", requireContactCaptcha, (req, res) => {
  const type = req.body?.type;
  if (Object.keys(req.body || {}).length !== 1 || !Object.hasOwn(TARGETS, type)) {
    return res.status(400).json({ success: false, message: "Permintaan tidak valid." });
  }
  const [number, text] = TARGETS[type];
  logSystemEvent({ category: "security", severity: "info", eventType: "contact_prepared",
    message: "WhatsApp contact link issued", requestId: req.requestId, metadata: { type } });
  res.json({ success: true, data: { whatsappUrl: `https://wa.me/${number}?text=${encodeURIComponent(text)}` } });
});

module.exports = router;
