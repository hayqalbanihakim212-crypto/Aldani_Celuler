const express = require("express");
const router = express.Router();
const {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
} = require("../controllers/productController");
const { requireAuth, requireRole } = require("../middleware/auth");
const { sanitizeBody, validateProduct } = require("../middleware/validate");

// GET - publik (katalog properti bisa dilihat tanpa login)
router.get("/", getAllProducts);
router.get("/:id", getProductById);

// Mutasi - wajib login admin
router.post("/", requireAuth, requireRole("system_admin"), sanitizeBody, validateProduct, createProduct);
router.put("/:id", requireAuth, requireRole("system_admin"), sanitizeBody, validateProduct, updateProduct);
router.delete("/:id", requireAuth, requireRole("system_admin"), deleteProduct);

module.exports = router;
