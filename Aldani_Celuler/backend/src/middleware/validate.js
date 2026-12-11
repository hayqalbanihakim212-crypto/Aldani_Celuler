/**
 * Sanitasi string: hapus karakter berbahaya untuk mencegah XSS / SQL-injection level aplikasi.
 * (Parameterized query di controller adalah perlindungan utama SQL injection.)
 */
const sanitizeString = (val) => {
  if (typeof val !== "string") return val;
  return val
    .trim()
    .replace(/<[^>]*>/g, "") // strip HTML tags
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .slice(0, 2000);         // batas panjang
};

/** Sanitasi string pada field tingkat pertama; endpoint tetap memakai allowlist field. */
const sanitizeBody = (req, res, next) => {
  if (req.body && typeof req.body === "object") {
    for (const key of Object.keys(req.body)) {
      if (typeof req.body[key] === "string") {
        req.body[key] = sanitizeString(req.body[key]);
      }
    }
  }
  next();
};

const ALLOWED_PRODUCT_KEYS = new Set([
  "title", "price", "type", "status_legal", "location", "description",
  "contact", "owner", "size", "images",
]);

function collectProductErrors(body, { partial = false } = {}) {
  const errors = [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return ["Data produk tidak valid."];
  }
  const keys = Object.keys(body);
  if (partial && keys.length === 0) {
    return ["Minimal satu field produk harus dikirim untuk diperbarui."];
  }
  if (keys.some((key) => !ALLOWED_PRODUCT_KEYS.has(key))) {
    errors.push("Ada kolom produk yang tidak dikenal");
  }

  const requiredText = ["title", "type", "status_legal", "location", "contact"];
  for (const key of requiredText) {
    if (!partial && typeof body[key] !== "string") errors.push(`Kolom ${key} tidak valid`);
    if (partial && body[key] !== undefined && typeof body[key] !== "string") {
      errors.push(`Kolom ${key} tidak valid`);
    }
  }

  if (body.title !== undefined && (typeof body.title !== "string" || body.title.length < 5 || body.title.length > 120))
    errors.push("Nama produk harus 5–120 karakter");
  if (body.location !== undefined && (typeof body.location !== "string" || body.location.length < 2 || body.location.length > 100))
    errors.push("Lokasi harus 2–100 karakter");
  if (body.contact !== undefined && (typeof body.contact !== "string" || body.contact.length < 5 || body.contact.length > 80))
    errors.push("Kontak harus 5–80 karakter");
  if (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 1000))
    errors.push("Deskripsi maksimal 1000 karakter");
  if (body.owner !== undefined && (typeof body.owner !== "string" || body.owner.length > 100))
    errors.push("Informasi garansi maksimal 100 karakter");
  if (body.size !== undefined && (typeof body.size !== "string" || body.size.length > 100))
    errors.push("Varian maksimal 100 karakter");

  if (!partial || body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isSafeInteger(price) || price <= 0 || price > 1_000_000_000_000)
      errors.push("Harga harus angka positif");
  }
  if (!partial || body.type !== undefined) {
    if (!["Android", "iPhone", "Tablet", "Aksesori", "Sparepart"].includes(body.type))
      errors.push("Kategori produk tidak valid");
  }
  if (!partial || body.status_legal !== undefined) {
    if (body.status_legal !== "Second")
      errors.push("Toko ini hanya menerima produk kondisi second");
  }

  if (body.images !== undefined) {
    if (!Array.isArray(body.images) || body.images.length > 5 || body.images.some((image) => {
      if (typeof image !== "string" || image.length > 2048) return true;
      try {
        const url = new URL(image);
        return url.protocol !== "https:" || !!url.username || !!url.password;
      } catch {
        return true;
      }
    })) errors.push("Foto harus berupa maksimal 5 URL HTTPS yang valid");
  }

  return errors;
}

/** Validasi data produk HP (POST / PUT lengkap). */
const validateProduct = (req, res, next) => {
  const errors = collectProductErrors(req.body, { partial: false });
  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: errors.join("; ") });
  }
  next();
};

/** Validasi data produk HP parsial (PATCH). */
const validateProductPartial = (req, res, next) => {
  const errors = collectProductErrors(req.body, { partial: true });
  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: errors.join("; ") });
  }
  next();
};

module.exports = { sanitizeBody, validateProduct, validateProductPartial };
