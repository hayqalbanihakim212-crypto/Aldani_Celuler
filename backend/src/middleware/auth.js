const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const { logSystemEvent } = require("../utils/systemLog");
const { getSessionToken } = require("../utils/cookieEngine");
const { isJtiRevoked } = require("../utils/sessionStore");

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRY = process.env.JWT_EXPIRY || "8h";

if (typeof JWT_SECRET !== "string" || Buffer.byteLength(JWT_SECRET) < 32 || /^(.)\1+$/.test(JWT_SECRET)) {
  console.error("[AUTH] FATAL: JWT_SECRET harus acak dan minimal 32 byte.");
  process.exit(1);
}

/**
 * Middleware: wajib login (mendukung cookie terenkripsi `aldani_session` & Bearer token)
 */
const requireAuth = async (req, res, next) => {
  const { token, source } = getSessionToken(req);
  if (!token) {
    if (req.originalUrl !== "/api/auth/me") {
      logSystemEvent({
        category: "security", severity: "warn", eventType: "auth_missing_token",
        message: "Protected API request did not include a session cookie or access token",
        requestId: req.requestId, metadata: { path: req.originalUrl, method: req.method },
      });
    }
    return res.status(401).json({ success: false, message: "Akses ditolak: sesi tidak ditemukan" });
  }

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET, {
      issuer: "aldanicelluler",
      algorithms: ["HS256"],
    });
  } catch (err) {
    logSystemEvent({
      category: "security", severity: "warn", eventType: "auth_invalid_token",
      message: "Protected API request used an invalid or expired token",
      requestId: req.requestId, metadata: { path: req.path, method: req.method, source },
    });
    const msg =
      err.name === "TokenExpiredError"
        ? "Sesi telah berakhir, silakan login kembali"
        : "Sesi tidak valid";
    return res.status(401).json({ success: false, message: msg });
  }

  if (!Number.isSafeInteger(payload.id) || payload.id < 1 || await isJtiRevoked(payload.jti)) {
    return res.status(401).json({ success: false, message: "Sesi tidak valid atau sudah dicabut" });
  }

  try {
    const result = await pool.queryWithRetry(
      "SELECT id, username, role FROM users WHERE id = $1 AND is_active = TRUE",
      [payload.id],
    );
    if (!result.rowCount) {
      return res.status(401).json({ success: false, message: "Sesi tidak lagi aktif. Silakan login kembali." });
    }
    req.user = result.rows[0];
    req.authSource = source;
    req.tokenPayload = payload;
    next();
  } catch {
    logSystemEvent({
      category: "diagnostic", severity: "error", eventType: "auth_identity_lookup_failed",
      message: "Could not verify the active account for a protected API request",
      requestId: req.requestId,
    });
    return res.status(503).json({ success: false, message: "Autentikasi belum tersedia. Coba lagi." });
  }
};

/**
 * Middleware: wajib role tertentu (RBAC)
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
