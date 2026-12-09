const express = require("express");
const { requireAuth, requireRole } = require("../middleware/auth");
const {
  getSystemEvents,
  getSystemOverview,
  getMarketingDashboard,
  updateOrderStatus,
  getPendingReviews,
  updateReviewStatus,
} = require("../controllers/adminController");

const router = express.Router();
const systemAdmin = [requireAuth, requireRole("system_admin")];
const marketingAdmin = [requireAuth, requireRole("marketing")];

router.get("/system-events", ...systemAdmin, getSystemEvents);
router.get("/system-overview", ...systemAdmin, getSystemOverview);
router.get("/marketing/overview", ...marketingAdmin, getMarketingDashboard);
router.patch("/marketing/orders/:id/status", ...marketingAdmin, updateOrderStatus);
router.get("/marketing/reviews", ...marketingAdmin, getPendingReviews);
router.patch("/marketing/reviews/:id/status", ...marketingAdmin, updateReviewStatus);

module.exports = router;
