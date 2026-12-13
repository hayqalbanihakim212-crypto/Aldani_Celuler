const pool = require("../config/db");
const { logSystemEvent } = require("../utils/systemLog");
const { formatErrorMessage } = require("../utils/cookieEngine");
const { parseSearchQuery } = require("../utils/queryParser");

const ALLOWED_SORT = ["created_at", "price", "title"];
const ALLOWED_ORDER = ["ASC", "DESC"];
const MAX_IMAGES = 5;
const PRODUCT_CATEGORIES = ["Android", "iPhone", "Tablet", "Aksesori", "Sparepart"];

const PRIVATE_HOST_RE = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[::1\])/i;

const sanitizeImages = (images) => {
  if (!Array.isArray(images)) return [];
  return images.slice(0, MAX_IMAGES).filter((value) => {
    if (typeof value !== "string") return false;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password && !PRIVATE_HOST_RE.test(url.hostname);
    } catch {
      return false;
    }
  });
};

// `products` is canonical; the migration keeps an updatable `properties` compatibility view.
const getAllProducts = async (req, res) => {
  try {
    const input = req.method === "POST" && req.body && typeof req.body === "object" ? req.body : req.query;
    const {
      type,
      search,
      location,
      min_price,
      max_price,
      sort = "created_at",
      order = "DESC",
      page = 1,
      limit = 50,
    } = input;

    // Terjemahkan kueri natural ("hp dibawah 3 jt", "realme 2-3 jt") menjadi filter terstruktur.
    const parsed = typeof search === "string" && search.trim()
      ? parseSearchQuery(search, { extractCategory: !type })
      : null;

    // Urutan eksplisit dari klien menang; kalau tidak ada, pakai petunjuk dari kueri ("termurah").
    const sortRequested = input.sort !== undefined;
    const effectiveSort = !sortRequested && parsed?.sort ? parsed.sort : sort;
    const effectiveOrder = !sortRequested && parsed?.order ? parsed.order : order;

    const safeSort = ALLOWED_SORT.includes(effectiveSort) ? effectiveSort : "created_at";
    const safeOrder = typeof effectiveOrder === "string" && ALLOWED_ORDER.includes(effectiveOrder.toUpperCase())
      ? effectiveOrder.toUpperCase()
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
      // `type` boleh satu kategori ("iPhone") atau beberapa dipisah koma ("Tablet,Aksesori,Sparepart").
      const requested = String(type).split(",").map((item) => item.trim()).filter(Boolean).slice(0, 8);
      const valid = requested.filter((item) => PRODUCT_CATEGORIES.includes(item));
      if (!valid.length) conditions.push("FALSE");
      else {
        conditions.push(`type = ANY($${idx++})`);
        values.push(valid);
      }
    } else if (parsed?.category && PRODUCT_CATEGORIES.includes(parsed.category)) {
      conditions.push(`type = $${idx++}`);
      values.push(parsed.category);
    }
    if (parsed) {
      // Setiap kata harus cocok di salah satu kolom (AND antar kata), jadi "realme c55" menyaring lebih tepat.
      for (const term of parsed.terms) {
        const escapedTerm = term.replace(/[\\%_]/g, "\\$&");
        conditions.push(`(title ILIKE $${idx} ESCAPE '\\' OR size ILIKE $${idx} ESCAPE '\\' OR description ILIKE $${idx} ESCAPE '\\')`);
        values.push(`%${escapedTerm}%`);
        idx++;
      }
    }
    if (typeof location === "string" && location.trim()) {
      const escapedLoc = location.trim().slice(0, 80).replace(/[\%_]/g, "\\$&");
      conditions.push(`location ILIKE $${idx++} ESCAPE '\\'`);
      values.push(`%${escapedLoc}%`);
    }
    // Harga yang diketik di kolom cari ("dibawah 3 jt") menggantikan filter chip untuk batas yang sama.
    const explicitMin = min_price !== undefined && min_price !== "" && Number.isFinite(Number(min_price)) && Number(min_price) >= 0
      ? Number(min_price) : null;
    const explicitMax = max_price !== undefined && max_price !== "" && Number.isFinite(Number(max_price)) && Number(max_price) >= 0
      ? Number(max_price) : null;
    const finalMin = parsed?.minPrice ?? explicitMin;
    const finalMax = parsed?.maxPrice ?? explicitMax;
    if (finalMin !== null) {
      conditions.push(`price >= $${idx++}`);
      values.push(finalMin);
    }
    if (finalMax !== null) {
      conditions.push(`price <= $${idx++}`);
      values.push(finalMax);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const countResult = await pool.queryWithRetry(
      `SELECT COUNT(*) FROM products ${whereClause}`,
      values,
    );
    const total = parseInt(countResult.rows[0].count, 10);

    values.push(safeLimit, offset);
    const result = await pool.queryWithRetry(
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
      // Ringkasan cara kueri dipahami, supaya UI bisa menampilkannya ke pengguna.
      interpreted: parsed ? {
        terms: parsed.terms,
        category: parsed.category,
        min_price: finalMin,
        max_price: finalMax,
        approximate: parsed.approximate,
        sort: parsed.sort ? `${safeSort}:${safeOrder}` : null,
      } : null,
      data: result.rows,
    });
  } catch (err) {
    console.error("[PRODUCT] getAllProducts:", formatErrorMessage(err));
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

    const result = await pool.queryWithRetry(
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
    console.error("[PRODUCT] getProductById:", formatErrorMessage(err));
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

    const result = await pool.queryWithRetry(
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

    logSystemEvent({
      category: "forensic",
      severity: "success",
      eventType: "product_created",
      message: `Product added: ${result.rows[0].title}`,
      requestId: req.requestId,
      actorUserId: req.user?.id || null,
      metadata: { productId: result.rows[0].id, type: result.rows[0].type, price: Number(result.rows[0].price) },
    });

    res.status(201).json({
      success: true,
      message: "Produk berhasil ditambahkan",
      data: result.rows[0],
    });
  } catch (err) {
    console.error("[PRODUCT] createProduct:", formatErrorMessage(err));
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

    const result = await pool.queryWithRetry(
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

    logSystemEvent({
      category: "forensic",
      severity: "info",
      eventType: "product_updated",
      message: `Product updated: ${result.rows[0].title}`,
      requestId: req.requestId,
      actorUserId: req.user?.id || null,
      metadata: { productId: id, method: "PUT" },
    });

    res.json({
      success: true,
      message: "Produk berhasil diperbarui",
      data: result.rows[0],
    });
  } catch (err) {
    console.error("[PRODUCT] updateProduct:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// PATCH /api/products/:id  [admin only]
const patchProduct = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: "ID tidak valid" });
    }

    const fieldMap = {
      title: (v) => v,
      price: (v) => Number(v),
      type: (v) => v,
      status_legal: (v) => v,
      location: (v) => v,
      description: (v) => v || "",
      contact: (v) => v,
      owner: (v) => v || "",
      size: (v) => v || "",
      images: (v) => sanitizeImages(v),
    };

    const sets = [];
    const values = [];
    for (const [key, transform] of Object.entries(fieldMap)) {
      if (req.body[key] !== undefined) {
        values.push(transform(req.body[key]));
        sets.push(`${key} = $${values.length}`);
      }
    }
    if (sets.length === 0) {
      return res.status(400).json({ success: false, message: "Tidak ada kolom yang diperbarui" });
    }
    sets.push("updated_at = NOW()");
    values.push(id, PRODUCT_CATEGORIES);

    const result = await pool.queryWithRetry(
      `UPDATE products
       SET ${sets.join(", ")}
       WHERE id = $${values.length - 1} AND type = ANY($${values.length}) AND status_legal = 'Second'
       RETURNING *`,
      values,
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "Produk tidak ditemukan" });
    }

    logSystemEvent({
      category: "forensic",
      severity: "info",
      eventType: "product_patched",
      message: `Product partially updated: ${result.rows[0].title}`,
      requestId: req.requestId,
      actorUserId: req.user?.id || null,
      metadata: { productId: id, method: "PATCH", fields: Object.keys(req.body) },
    });

    res.json({
      success: true,
      message: "Produk berhasil diperbarui",
      data: result.rows[0],
    });
  } catch (err) {
    console.error("[PRODUCT] patchProduct:", formatErrorMessage(err));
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

    const result = await pool.queryWithRetry(
      "DELETE FROM products WHERE id = $1 AND type = ANY($2) AND status_legal = 'Second' RETURNING id, title",
      [id, PRODUCT_CATEGORIES],
    );
    if (result.rowCount === 0)
      return res
        .status(404)
        .json({ success: false, message: "Produk tidak ditemukan" });

    logSystemEvent({
      category: "forensic",
      severity: "warn",
      eventType: "product_deleted",
      message: `Product deleted: ${result.rows[0].title}`,
      requestId: req.requestId,
      actorUserId: req.user?.id || null,
      metadata: { productId: id },
    });

    res.json({ success: true, message: "Produk berhasil dihapus" });
  } catch (err) {
    console.error("[PRODUCT] deleteProduct:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Server error" });
  }
};

module.exports = {
  getAllProducts,
  getProductById,
  createProduct,
  updateProduct,
  patchProduct,
  deleteProduct,
};
