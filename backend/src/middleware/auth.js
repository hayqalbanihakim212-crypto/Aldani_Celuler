const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const { logSystemEvent } = require("../utils/systemLog");

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRY = process.env.JWT_EXPIRY || "8h";

if (typeof JWT_SECRET !== "string" || Buffer.byteLength(JWT_SECRET) < 32 || /^(.)\1+$/.test(JWT_SECRET)) {
  console.error("[AUTH] FATAL: JWT_SECRET harus acak dan minimal 32 byte.");
  process.exit(1);
}

/**
 * Middleware: wajib login
 */
const requireAuth = async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    logSystemEvent({
      category: "security", severity: "warn", eventType: "auth_missing_token",
      message: "Protected API request did not include an access token",
      requestId: req.requestId, metadata: { path: req.path, method: req.method },
    });
    return res.status(401).json({ success: false, message: "Akses ditolak: token tidak ada" });
  }

  const token = header.slice(7);
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET, {
      issuer: "agent-property",
      algorithms: ["HS256"],
    });
  } catch (err) {
    logSystemEvent({
      category: "security", severity: "warn", eventType: "auth_invalid_token",
      message: "Protected API request used an invalid or expired token",
      requestId: req.requestId, metadata: { path: req.path, method: req.method },
    });
    const msg =
      err.name === "TokenExpiredError"
        ? "Sesi telah berakhir, silakan login kembali"
        : "Token tidak valid";
    return res.status(401).json({ success: false, message: msg });
  }

  if (!Number.isSafeInteger(payload.id) || payload.id < 1) {
    return res.status(401).json({ success: false, message: "Token tidak valid" });
  }
  try {
    const result = await pool.query(
      "SELECT id, username, role FROM users WHERE id = $1 AND is_active = TRUE",
      [payload.id],
    );
    if (!result.rowCount) {
      return res.status(401).json({ success: false, message: "Sesi tidak lagi aktif. Silakan login kembali." });
    }
    req.user = result.rows[0];
    next();
  } catch (error) {
    logSystemEvent({
      category: "diagnostic", severity: "error", eventType: "auth_identity_lookup_failed",
      message: "Could not verify the active account for a protected API request",
      requestId: req.requestId,
    });
    return res.status(503).json({ success: false, message: "Autentikasi belum tersedia. Coba lagi." });
  }
};

/**
 * Middleware: wajib role tertentu
 */
const requireRole = (...roles) => (req, res, next) => {
  const isLegacySystemAdmin = req.user?.role === "admin" && roles.includes("system_admin");
  if (!req.user || (!roles.includes(req.user.role) && !isLegacySystemAdmin)) {
    logSystemEvent({
      category: "security", severity: "warn", eventType: "role_access_denied",
      message: "Authenticated user attempted a route outside their role",
      requestId: req.requestId, actorUserId: req.user?.id || null,
      metadata: { path: req.path, role: req.user?.role || "anonymous" },
    });
    return res.status(403).json({ success: false, message: "Akses ditolak: hak akses tidak cukup" });
  }
  next();
};

module.exports = { requireAuth, requireRole, JWT_SECRET, JWT_EXPIRY };
