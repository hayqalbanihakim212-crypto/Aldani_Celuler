const {
  COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  verifyDoubleSubmitCsrf,
} = require("../utils/cookieEngine");
const { logSystemEvent } = require("../utils/systemLog");

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const CSRF_EXEMPT_PATHS = new Set([
  "/auth/login",
  "/auth/refresh",
  "/auth/webauthn/login/options",
  "/auth/webauthn/login/verify",
  "/internal/qx-audit",
]);

function createCsrfGuard(allowedOrigins) {
  return (req, res, next) => {
    if (!MUTATING_METHODS.has(req.method)) return next();

    const hasSessionCookie = Boolean(req.cookies?.[COOKIE_NAME] || req.cookies?.[REFRESH_COOKIE_NAME]);
    if (!hasSessionCookie) return next();

    const originHeader = req.get("origin");
    const refererHeader = req.get("referer");
    let requestOrigin = originHeader || "";
    if (!requestOrigin && refererHeader) {
      try {
        requestOrigin = new URL(refererHeader).origin;
      } catch {
        requestOrigin = "";
      }
    }
    const hostOrigin = req.get("host") ? `${req.protocol}://${req.get("host")}` : "";
    if (!requestOrigin || (!allowedOrigins.has(requestOrigin) && requestOrigin !== hostOrigin)) {
      logSystemEvent({
        category: "security",
        severity: "warn",
        eventType: "csrf_origin_blocked",
        message: "Blocked mutating request with untrusted origin",
        requestId: req.requestId,
        metadata: { path: req.originalUrl, method: req.method },
      });
      return res.status(403).json({ success: false, message: "Origin permintaan tidak diizinkan." });
    }

    if (CSRF_EXEMPT_PATHS.has(req.path)) return next();

    if (!verifyDoubleSubmitCsrf(req)) {
      logSystemEvent({
        category: "security",
        severity: "warn",
        eventType: "csrf_token_mismatch",
        message: "Blocked mutating request with missing or invalid CSRF token",
        requestId: req.requestId,
        metadata: { path: req.originalUrl, method: req.method },
      });
      return res.status(403).json({ success: false, message: "Token CSRF tidak valid atau kedaluwarsa." });
    }

    return next();
  };
}

module.exports = { createCsrfGuard };
