/**
 * Cookie Engine — single responsibility: parse, set, clear, and verify
 * session / refresh / CSRF cookies with sealed payloads.
 *
 * Security defaults:
 * - HttpOnly for session & refresh
 * - Secure in production
 * - SameSite=Lax (Strict optional via COOKIE_SAME_SITE=strict)
 * - Path scoping for refresh cookie
 * - AES-256-GCM sealed values (via cryptoEngine)
 */
const {
  sealPayload,
  unsealPayload,
  signHmac,
  verifyHmac,
  randomId,
} = require("./cryptoEngine");

const COOKIE_NAME = "aldani_session";
const REFRESH_COOKIE_NAME = "aldani_refresh";
const CSRF_COOKIE_NAME = "aldani_csrf";

function parseCookies(header) {
  const cookies = {};
  if (typeof header !== "string" || !header) return cookies;
  for (const part of header.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

function parseExpiryToMs(expiry = "8h") {
  if (typeof expiry === "number" && Number.isFinite(expiry)) return expiry * 1000;
  const match = String(expiry).trim().match(/^(\d+)\s*(s|m|h|d)$/i);
  if (!match) return 8 * 60 * 60 * 1000;
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return amount * (multipliers[unit] || 3_600_000);
}

function isProduction() {
  return process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
}

function resolveSameSite() {
  const raw = (process.env.COOKIE_SAME_SITE || "lax").toLowerCase();
  if (raw === "strict" || raw === "none" || raw === "lax") return raw;
  return "lax";
}

/**
 * Base cookie options.
 * When SameSite=None, Secure is forced (browser requirement).
 */
function baseCookieOptions(maxAgeMs, { httpOnly = true, path = "/" } = {}) {
  const sameSite = resolveSameSite();
  const opts = {
    httpOnly,
    secure: isProduction() || sameSite === "none",
    sameSite,
    path,
  };
  if (typeof maxAgeMs === "number" && Number.isFinite(maxAgeMs)) {
    opts.maxAge = Math.max(0, Math.floor(maxAgeMs));
  }
  // Optional domain (only set if explicitly configured)
  if (process.env.COOKIE_DOMAIN) {
    opts.domain = process.env.COOKIE_DOMAIN;
  }
  return opts;
}

function setSessionCookie(res, token, expiry = process.env.JWT_EXPIRY || "8h") {
  const sealed = sealPayload(token);
  res.cookie(
    COOKIE_NAME,
    sealed,
    baseCookieOptions(parseExpiryToMs(expiry), { httpOnly: true, path: "/" }),
  );
}

function setRefreshCookie(res, refreshToken, expiry = "7d") {
  const sealed = sealPayload(refreshToken);
  // Path scoped to /api/auth so refresh token is not sent on every request
  res.cookie(
    REFRESH_COOKIE_NAME,
    sealed,
    baseCookieOptions(parseExpiryToMs(expiry), { httpOnly: true, path: "/api/auth" }),
  );
}

function issueCsrfCookie(res, expiry = process.env.JWT_EXPIRY || "8h") {
  const nonce = randomId(16);
  const token = `${nonce}.${signHmac(nonce)}`;
  // CSRF cookie must be readable by JS (double-submit pattern)
  res.cookie(
    CSRF_COOKIE_NAME,
    token,
    baseCookieOptions(parseExpiryToMs(expiry), { httpOnly: false, path: "/" }),
  );
  return token;
}

function verifyDoubleSubmitCsrf(req) {
  const cookies = req.cookies || parseCookies(req.headers?.cookie);
  const cookieToken = cookies[CSRF_COOKIE_NAME];
  const headerToken = req.get("x-csrf-token");
  if (!cookieToken || !headerToken || cookieToken !== headerToken) return false;
  const dotIdx = cookieToken.indexOf(".");
  if (dotIdx <= 0) return false;
  const nonce = cookieToken.slice(0, dotIdx);
  const sig = cookieToken.slice(dotIdx + 1);
  return verifyHmac(nonce, sig);
}

function clearSessionCookie(res) {
  // clearCookie must use the same path/domain/sameSite attributes
  const sessionOpts = baseCookieOptions(undefined, { httpOnly: true, path: "/" });
  const refreshOpts = baseCookieOptions(undefined, { httpOnly: true, path: "/api/auth" });
  const csrfOpts = baseCookieOptions(undefined, { httpOnly: false, path: "/" });

  res.clearCookie(COOKIE_NAME, sessionOpts);
  res.clearCookie(REFRESH_COOKIE_NAME, refreshOpts);
  res.clearCookie(CSRF_COOKIE_NAME, csrfOpts);
}

function getSessionToken(req) {
  const cookies = req.cookies || parseCookies(req.headers?.cookie);
  const rawCookie = cookies[COOKIE_NAME];
  if (rawCookie) {
    const unsealed = unsealPayload(rawCookie);
    if (unsealed) return { token: unsealed, source: "cookie_sealed" };
    // Fallback for legacy unsealed cookies (migrate away)
    return { token: rawCookie, source: "cookie" };
  }
  const header = req.headers?.authorization;
  if (header && typeof header === "string" && header.startsWith("Bearer ")) {
    const bearer = header.slice(7).trim();
    if (bearer && bearer !== "null" && bearer !== "undefined") {
      return { token: bearer, source: "bearer" };
    }
  }
  return { token: null, source: null };
}

function getRefreshToken(req) {
  const cookies = req.cookies || parseCookies(req.headers?.cookie);
  const rawCookie = cookies[REFRESH_COOKIE_NAME];
  if (!rawCookie) return null;
  return unsealPayload(rawCookie) || rawCookie;
}

function formatErrorMessage(err) {
  if (!err) return "Unknown error";
  if (err.message) return err.message;
  if (err.code) return err.code;
  if (Array.isArray(err.errors) && err.errors.length > 0) {
    return err.errors.map((e) => e?.message || e?.code || String(e)).join("; ");
  }
  return String(err);
}

module.exports = {
  COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  parseCookies,
  parseExpiryToMs,
  setSessionCookie,
  setRefreshCookie,
  issueCsrfCookie,
  verifyDoubleSubmitCsrf,
  clearSessionCookie,
  getSessionToken,
  getRefreshToken,
  formatErrorMessage,
};
