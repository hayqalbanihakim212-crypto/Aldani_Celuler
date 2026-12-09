const express = require("express");
const router = express.Router();
const {
  createRequest,
  getAllRequests,
  getRequestById,
  updateRequestStatus,
  deleteRequest,
} = require("../controllers/requestController");
const { requireAuth, requireRole } = require("../middleware/auth");

// Publik — klien mengirim request
router.post("/", createRequest);

// Admin only
router.get("/", requireAuth, requireRole("system_admin", "marketing"), getAllRequests);
router.get("/:id", requireAuth, requireRole("system_admin", "marketing"), getRequestById);
router.patch("/:id/status", requireAuth, requireRole("system_admin", "marketing"), updateRequestStatus);
router.delete("/:id", requireAuth, requireRole("system_admin"), deleteRequest);

module.exports = router;
