const pool = require("../config/db");

const ALLOWED_SORT = ["created_at", "price", "title"];
const ALLOWED_ORDER = ["ASC", "DESC"];
const MAX_IMAGES = 5;
const PRODUCT_CATEGORIES = ["Android", "iPhone", "Tablet", "Aksesori"];

const sanitizeImages = (images) => {
  if (!Array.isArray(images)) return [];
  return images.slice(0, MAX_IMAGES).filter((value) => {
    if (typeof value !== "string") return false;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  });
};

// `products` is canonical; the migration keeps an updatable `properties` compatibility view.
const getAllProducts = async (req, res) => {
  try {
    const {
      type,
      location,
      min_price,
      max_price,
      sort = "created_at",
      order = "DESC",
      page = 1,
      limit = 50,
    } = req.query;

    const safeSort = ALLOWED_SORT.includes(sort) ? sort : "created_at";
    const safeOrder = typeof order === "string" && ALLOWED_ORDER.includes(order.toUpperCase())
      ? order.toUpperCase()
      : "DESC";
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (safePage - 1) * safeLimit;

    const conditions = [];
    const values = [];
    let idx = 1;

    conditions.push(`type = ANY($${idx++})`);
    values.push(PRODUCT_CATEGORIES);
    conditions.push("status_legal = 'Second'");
    if (type) {
      if (!PRODUCT_CATEGORIES.includes(type)) conditions.push("FALSE");
      else {
        conditions.push(`type = $${idx++}`);
        values.push(type);
      }
    }
    if (location) {
      conditions.push(`location ILIKE $${idx++}`);
      values.push(`%${location}%`);
    }
    if (min_price !== undefined && Number.isFinite(Number(min_price)) && Number(min_price) >= 0) {
      conditions.push(`price >= $${idx++}`);
      values.push(Number(min_price));
    }
    if (max_price !== undefined && Number.isFinite(Number(max_price)) && Number(max_price) >= 0) {
      conditions.push(`price <= $${idx++}`);
      values.push(Number(max_price));
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const countResult = await pool.query(
      `SELECT COUNT(*) FROM products ${whereClause}`,
      values,
    );
    const total = parseInt(countResult.rows[0].count, 10);

    values.push(safeLimit, offset);
    const result = await pool.query(
      `SELECT id, title, price, type, status_legal, location, description,
              contact, owner, size, images, created_at
       FROM products ${whereClause}
       ORDER BY ${safeSort} ${safeOrder}
       LIMIT $${idx++} OFFSET $${idx++}`,
      values,
    );

    res.json({
      success: true,
      total,
      page: safePage,
      limit: safeLimit,
      data: result.rows,
    });
  } catch (err) {
    console.error("[PRODUCT] getAllProducts:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// GET /api/products/:id
const getProductById = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
      return res
        .status(400)
        .json({ success: false, message: "ID tidak valid" });

    const result = await pool.query(
      `SELECT id, title, price, type, status_legal, location, description,
              contact, owner, size, images, created_at
       FROM products WHERE id = $1 AND type = ANY($2) AND status_legal = 'Second'`,
      [id, PRODUCT_CATEGORIES],
    );
    if (result.rowCount === 0)
      return res
        .status(404)
        .json({ success: false, message: "Produk tidak ditemukan" });

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    console.error("[PRODUCT] getProductById:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// POST /api/products  [admin only]
const createProduct = async (req, res) => {
  try {
    const {
      title,
      price,
      type,
      status_legal,
      location,
      description,
      contact,
      owner,
      size,
      images,
    } = req.body;

    const safeImages = sanitizeImages(images);

    const result = await pool.query(
      `INSERT INTO products
         (title, price, type, status_legal, location, description, contact, owner, size, images)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [
        title,
        Number(price),
        type,
        status_legal,
        location,
        description || "",
        contact,
        owner || "",
        size || "",
        safeImages,
      ],
    );

    res.status(201).json({
      success: true,
      message: "Produk berhasil ditambahkan",
      data: result.rows[0],
    });
  } catch (err) {
    console.error("[PRODUCT] createProduct:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// PUT /api/products/:id  [admin only]
const updateProduct = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
      return res
        .status(400)
        .json({ success: false, message: "ID tidak valid" });

    const {
      title,
      price,
      type,
      status_legal,
      location,
      description,
      contact,
      owner,
      size,
      images,
    } = req.body;

    const safeImages = sanitizeImages(images);

    const result = await pool.query(
      `UPDATE products
       SET title=$1, price=$2, type=$3, status_legal=$4, location=$5,
           description=$6, contact=$7, owner=$8, size=$9, images=$10,
           updated_at=NOW()
       WHERE id=$11 AND type = ANY($12) AND status_legal = 'Second'
       RETURNING *`,
      [
        title,
        Number(price),
        type,
        status_legal,
        location,
        description || "",
        contact,
        owner || "",
        size || "",
        safeImages,
        id,
        PRODUCT_CATEGORIES,
      ],
    );

    if (result.rowCount === 0)
      return res
        .status(404)
        .json({ success: false, message: "Produk tidak ditemukan" });

    res.json({
      success: true,
      message: "Produk berhasil diperbarui",
      data: result.rows[0],
    });
  } catch (err) {
    console.error("[PRODUCT] updateProduct:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// DELETE /api/products/:id  [admin only]
const deleteProduct = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
      return res
        .status(400)
        .json({ success: false, message: "ID tidak valid" });

    const result = await pool.query(
      "DELETE FROM products WHERE id = $1 AND type = ANY($2) AND status_legal = 'Second' RETURNING id, title",
      [id, PRODUCT_CATEGORIES],
    );
    if (result.rowCount === 0)
      return res
        .status(404)
        .json({ success: false, message: "Produk tidak ditemukan" });

    res.json({ success: true, message: "Produk berhasil dihapus" });
  } catch (err) {
    console.error("[PRODUCT] deleteProduct:", err.message);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

module.exports = {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
};
