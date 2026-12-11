const express = require("express");
const { requireAuth, requireRole } = require("../middleware/auth");
const {
  getSystemEvents,
  getSystemOverview,
  getMarketingDashboard,
  getMarketingOrders,
  updateOrderStatus,
  getPendingReviews,
  updateReviewStatus,
} = require("../controllers/adminController");

const router = express.Router();
const systemAdmin = [requireAuth, requireRole("system_admin")];
const marketingAdmin = [requireAuth, requireRole("marketing")];

router.get("/system-events", ...systemAdmin, getSystemEvents);
router.post("/system-events/query", ...systemAdmin, getSystemEvents);

router.get("/system-overview", ...systemAdmin, getSystemOverview);
router.post("/system-overview", ...systemAdmin, getSystemOverview);

router.get("/marketing/overview", ...marketingAdmin, getMarketingDashboard);
router.post("/marketing/overview", ...marketingAdmin, getMarketingDashboard);

router.get("/marketing/orders", ...marketingAdmin, getMarketingOrders);
router.post("/marketing/orders/query", ...marketingAdmin, getMarketingOrders);
router.patch("/marketing/orders/:id/status", ...marketingAdmin, updateOrderStatus);

router.get("/marketing/reviews", ...marketingAdmin, getPendingReviews);
router.post("/marketing/reviews/query", ...marketingAdmin, getPendingReviews);
router.patch("/marketing/reviews/:id/status", ...marketingAdmin, updateReviewStatus);

module.exports = router;
