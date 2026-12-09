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

/** Validasi data produk HP. */
const validateProduct = (req, res, next) => {
  const body = req.body;
  const allowedKeys = new Set([
    "title", "price", "type", "status_legal", "location", "description",
    "contact", "owner", "size", "images",
  ]);
  const errors = [];

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ success: false, message: "Data produk tidak valid." });
  }
  if (Object.keys(body).some((key) => !allowedKeys.has(key)))
    errors.push("Ada kolom produk yang tidak dikenal");

  const requiredText = ["title", "type", "status_legal", "location", "contact"];
  for (const key of requiredText) {
    if (typeof body[key] !== "string") errors.push(`Kolom ${key} tidak valid`);
  }
  if (typeof body.title === "string" && (body.title.length < 5 || body.title.length > 120))
    errors.push("Nama produk harus 5–120 karakter");
  if (typeof body.location === "string" && (body.location.length < 2 || body.location.length > 100))
    errors.push("Lokasi harus 2–100 karakter");
  if (typeof body.contact === "string" && (body.contact.length < 5 || body.contact.length > 80))
    errors.push("Kontak harus 5–80 karakter");
  if (body.description !== undefined && (typeof body.description !== "string" || body.description.length > 1000))
    errors.push("Deskripsi maksimal 1000 karakter");
  if (body.owner !== undefined && (typeof body.owner !== "string" || body.owner.length > 100))
    errors.push("Informasi garansi maksimal 100 karakter");
  if (body.size !== undefined && (typeof body.size !== "string" || body.size.length > 100))
    errors.push("Varian maksimal 100 karakter");

  const price = Number(body.price);
  if (!Number.isSafeInteger(price) || price <= 0 || price > 1_000_000_000_000)
    errors.push("Harga harus angka positif");
  if (!["Android", "iPhone", "Tablet", "Aksesori"].includes(body.type))
    errors.push("Kategori produk tidak valid");
  if (body.status_legal !== "Second") errors.push("Toko ini hanya menerima produk kondisi second");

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

  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: errors.join("; ") });
  }
  next();
};

/**
 * Validasi document body
 */
const validateDocument = (req, res, next) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return res.status(400).json({ success: false, message: "Data dokumen tidak valid." });
  }
  const allowedKeys = new Set(["docType", "pihak1", "pihak2", "propertyAddress", "nominal"]);
  if (Object.keys(body).some((key) => !allowedKeys.has(key))) {
    return res.status(400).json({ success: false, message: "Ada kolom dokumen yang tidak dikenal." });
  }
  const { docType, pihak1, pihak2, propertyAddress, nominal } = body;
  const errors = [];

  if (!["sewa", "ppjb"].includes(docType))
    errors.push("Jenis dokumen tidak valid");
  if (typeof pihak1 !== "string" || pihak1.trim().length < 3 || pihak1.length > 120)
    errors.push("Nama Pihak I harus 3–120 karakter");
  if (typeof pihak2 !== "string" || pihak2.trim().length < 3 || pihak2.length > 120)
    errors.push("Nama Pihak II harus 3–120 karakter");
  if (typeof propertyAddress !== "string" || propertyAddress.trim().length < 10 || propertyAddress.length > 500)
    errors.push("Alamat harus 10–500 karakter");
  if (!Number.isSafeInteger(Number(nominal)) || Number(nominal) <= 0)
    errors.push("Nominal harus angka positif");

  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: errors.join("; ") });
  }
  next();
};

module.exports = { sanitizeBody, validateProduct, validateDocument };
