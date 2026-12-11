const express = require("express");
const router = express.Router();
const {
  getPublicBanners, getAllBanners, createBanner, updateBanner, deleteBanner,
} = require("../controllers/bannerController");
const { requireAuth, requireRole } = require("../middleware/auth");
const { sanitizeBody } = require("../middleware/validate");

const systemAdmin = [requireAuth, requireRole("system_admin")];

// Publik: banner aktif untuk storefront
router.get("/", getPublicBanners);

// Admin Sistem
router.post("/admin/query", ...systemAdmin, getAllBanners);
router.post("/", ...systemAdmin, sanitizeBody, createBanner);
router.patch("/:id", ...systemAdmin, sanitizeBody, updateBanner);
router.delete("/:id", ...systemAdmin, deleteBanner);

module.exports = router;
