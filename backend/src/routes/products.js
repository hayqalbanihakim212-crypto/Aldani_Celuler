const express = require("express");
const router = express.Router();
const {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  patchProduct,
  deleteProduct,
} = require("../controllers/productController");
const { requireAuth, requireRole } = require("../middleware/auth");
const { sanitizeBody, validateProduct, validateProductPartial } = require("../middleware/validate");

// GET & POST query - publik (katalog produk bisa dilihat tanpa login)
router.get("/", getAllProducts);
router.post("/query", getAllProducts);
router.get("/:id", getProductById);

// Mutasi - wajib login admin
router.post("/", requireAuth, requireRole("system_admin"), sanitizeBody, validateProduct, createProduct);
router.put("/:id", requireAuth, requireRole("system_admin"), sanitizeBody, validateProduct, updateProduct);
router.patch("/:id", requireAuth, requireRole("system_admin"), sanitizeBody, validateProductPartial, patchProduct);
router.delete("/:id", requireAuth, requireRole("system_admin"), deleteProduct);

module.exports = router;
