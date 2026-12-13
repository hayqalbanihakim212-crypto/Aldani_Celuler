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

const catalogEditors = [requireAuth, requireRole("system_admin", "marketing")];

// GET & POST query - publik (katalog produk bisa dilihat tanpa login)
router.get("/", getAllProducts);
router.post("/query", getAllProducts);
router.get("/:id", getProductById);

// Mutasi - Admin Sistem & Pemasaran (Pendiri)
router.post("/", ...catalogEditors, sanitizeBody, validateProduct, createProduct);
router.put("/:id", ...catalogEditors, sanitizeBody, validateProduct, updateProduct);
router.patch("/:id", ...catalogEditors, sanitizeBody, validateProductPartial, patchProduct);
router.delete("/:id", ...catalogEditors, deleteProduct);

module.exports = router;
