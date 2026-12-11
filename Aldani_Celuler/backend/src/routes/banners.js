const express = require("express");
const router = express.Router();
const {
  getPublicBanners, getAllBanners, createBanner, updateBanner, deleteBanner,
} = require("../controllers/bannerController");
const { requireAuth, requireRole } = require("../middleware/auth");
const { sanitizeBody } = require("../middleware/validate");

const promoEditors = [requireAuth, requireRole("system_admin", "marketing")];

// Publik: banner aktif untuk storefront
router.get("/", getPublicBanners);

// Admin Sistem & Pemasaran (Pendiri)
router.post("/admin/query", ...promoEditors, getAllBanners);
router.post("/", ...promoEditors, sanitizeBody, createBanner);
router.patch("/:id", ...promoEditors, sanitizeBody, updateBanner);
router.delete("/:id", ...promoEditors, deleteBanner);

module.exports = router;
