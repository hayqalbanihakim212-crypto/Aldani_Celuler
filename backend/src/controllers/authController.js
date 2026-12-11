const pool = require("../config/db");
const { hashPassword, verifyPassword, needsRehash } = require("../utils/passwordHasher");
const jwt = require("jsonwebtoken");
const { JWT_SECRET, JWT_EXPIRY } = require("../middleware/auth");
const { logSystemEvent } = require("../utils/systemLog");
const {
  CSRF_COOKIE_NAME,
  setSessionCookie,
  setRefreshCookie,
  issueCsrfCookie,
  clearSessionCookie,
  getRefreshToken,
  getSessionToken,
  formatErrorMessage,
} = require("../utils/cookieEngine");
const {
  createSessionRecord,
  revokeJti,
  rotateRefreshRecord,
  revokeFamily,
  revokeAllUserSessions,
} = require("../utils/sessionStore");

const loginAttempts = new Map();
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

const checkBruteForce = (ip) => {
  const entry = loginAttempts.get(ip);
  if (!entry) return false;
  if (Date.now() - entry.firstAttempt > LOCKOUT_MS) {
    loginAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
};

const recordFailedAttempt = (ip) => {
  const entry = loginAttempts.get(ip) || { count: 0, firstAttempt: Date.now() };
  entry.count += 1;
  loginAttempts.set(ip, entry);
};

const clearAttempts = (ip) => loginAttempts.delete(ip);

function signAccessToken(user, jti, familyId) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, jti, fid: familyId },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRY, issuer: "aldanicelluler" },
  );
}

function signRefreshToken(user, refreshJti, familyId) {
  return jwt.sign(
    { id: user.id, rjti: refreshJti, fid: familyId, type: "refresh" },
    JWT_SECRET,
    { expiresIn: "7d", issuer: "aldanicelluler" },
  );
}

// POST /api/auth/login
const login = async (req, res) => {
  const ip = req.ip || req.connection?.remoteAddress || "unknown";

  if (checkBruteForce(ip)) {
    logSystemEvent({
      category: "security", severity: "warn", eventType: "login_lockout",
      message: "Login attempt rejected by the local brute-force lockout",
      requestId: req.requestId, metadata: { path: req.path },
    });
    return res.status(429).json({
      success: false,
      message: "Terlalu banyak percobaan login. Coba lagi dalam 15 menit.",
    });
  }

  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some((key) => !["username", "password"].includes(key))) {
    return res.status(400).json({ success: false, message: "Input tidak valid" });
  }
  const { username, password } = body;

  if (!username || !password || typeof username !== "string" || typeof password !== "string") {
    return res.status(400).json({ success: false, message: "Username dan password wajib diisi" });
  }

  if (username.length > 100 || password.length > 128) {
    return res.status(400).json({ success: false, message: "Input tidak valid" });
  }

  try {
    const result = await pool.queryWithRetry(
      "SELECT id, username, password, role, is_active FROM users WHERE username = $1",
      [username.trim()],
    );

    const user = result.rows[0] || null;
    const valid = await verifyPassword(password, user ? user.password : null);

    if (!user || !valid || !user.is_active) {
      recordFailedAttempt(ip);
      logSystemEvent({
        category: "security", severity: "warn", eventType: "login_failed",
        message: "Admin login failed",
        requestId: req.requestId, metadata: { path: req.path },
      });
      return res.status(401).json({ success: false, message: "Username atau password salah" });
    }

    clearAttempts(ip);
    if (needsRehash(user.password)) {
      const upgraded = await hashPassword(password);
      await pool.queryWithRetry("UPDATE users SET password = $1, last_login = NOW() WHERE id = $2", [
        upgraded,
        user.id,
      ]);
    } else {
      await pool.queryWithRetry("UPDATE users SET last_login = NOW() WHERE id = $1", [user.id]);
    }

    const { jti, refreshJti, familyId } = await createSessionRecord(user.id);
    const accessToken = signAccessToken(user, jti, familyId);
    const refreshToken = signRefreshToken(user, refreshJti, familyId);

    setSessionCookie(res, accessToken, JWT_EXPIRY);
    setRefreshCookie(res, refreshToken, "7d");
    const csrfToken = issueCsrfCookie(res, JWT_EXPIRY);

    logSystemEvent({
      category: "security", severity: "success", eventType: "login_succeeded",
      message: "Admin login succeeded", requestId: req.requestId, actorUserId: user.id,
      metadata: { role: user.role, authMode: "sealed_cookie_with_csrf" },
    });

    res.json({
      success: true,
      user: { id: user.id, username: user.username, role: user.role },
      csrfToken,
    });
  } catch (err) {
    console.error("[AUTH] Login error:", formatErrorMessage(err));
    logSystemEvent({
      category: "diagnostic", severity: "error", eventType: "login_service_error",
      message: "Login service could not complete its database operation", requestId: req.requestId,
    });
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// POST /api/auth/refresh
const refreshSession = async (req, res) => {
  const rawRefresh = getRefreshToken(req);
  if (!rawRefresh) {
    return res.status(401).json({ success: false, message: "Refresh token tidak ditemukan." });
  }

  let decoded;
  try {
    decoded = jwt.verify(rawRefresh, JWT_SECRET, {
      issuer: "aldanicelluler",
      algorithms: ["HS256"],
    });
  } catch {
    clearSessionCookie(res);
    return res.status(401).json({ success: false, message: "Refresh token tidak valid." });
  }

  if (decoded.type !== "refresh" || !decoded.fid || !decoded.rjti) {
    clearSessionCookie(res);
    return res.status(401).json({ success: false, message: "Format refresh token tidak valid." });
  }

  const rotated = await rotateRefreshRecord(decoded.fid, decoded.rjti);
  if (!rotated.ok) {
    clearSessionCookie(res);
    logSystemEvent({
      category: "security",
      severity: "warn",
      eventType: rotated.reason,
      message: "Refresh token rotation failed or reuse detected",
      requestId: req.requestId,
      actorUserId: rotated.userId || null,
    });
    return res.status(401).json({ success: false, message: "Sesi perlu login ulang." });
  }

  try {
    const result = await pool.queryWithRetry(
      "SELECT id, username, role FROM users WHERE id = $1 AND is_active = TRUE",
      [rotated.userId],
    );
    if (!result.rowCount) {
      await revokeFamily(rotated.familyId);
      clearSessionCookie(res);
      return res.status(401).json({ success: false, message: "Akun tidak aktif." });
    }
    const user = result.rows[0];
    const nextAccess = signAccessToken(user, rotated.jti, rotated.familyId);
    const nextRefresh = signRefreshToken(user, rotated.refreshJti, rotated.familyId);

    setSessionCookie(res, nextAccess, JWT_EXPIRY);
    setRefreshCookie(res, nextRefresh, "7d");
    const csrfToken = issueCsrfCookie(res, JWT_EXPIRY);

    return res.json({ success: true, user, csrfToken });
  } catch (err) {
    console.error("[AUTH] Refresh error:", formatErrorMessage(err));
    return res.status(503).json({ success: false, message: "Layanan sesi sementara tidak tersedia." });
  }
};

// POST /api/auth/logout
const logout = async (req, res) => {
  try {
    const { token } = getSessionToken(req);
    if (token) {
      const decoded = jwt.verify(token, JWT_SECRET, {
        issuer: "aldanicelluler",
        algorithms: ["HS256"],
      });
      if (decoded?.jti) await revokeJti(decoded.jti, undefined, decoded.id);
      if (decoded?.fid) await revokeFamily(decoded.fid);
    }
  } catch {
    /* token kedaluwarsa tetap dibersihkan */
  }
  clearSessionCookie(res);
  logSystemEvent({
    category: "security",
    severity: "info",
    eventType: "logout_succeeded",
    message: "Admin session cookie cleared and token revoked",
    requestId: req.requestId,
  });
  res.json({ success: true, message: "Sesi berhasil diakhiri" });
};

// GET & POST /api/auth/me
const me = async (req, res) => {
  try {
    const result = await pool.queryWithRetry(
      "SELECT id, username, role, last_login, created_at FROM users WHERE id = $1 AND is_active = TRUE",
      [req.user.id],
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "User tidak ditemukan" });
    }
    const csrfToken = req.cookies?.[CSRF_COOKIE_NAME] || issueCsrfCookie(res, JWT_EXPIRY);
    res.json({ success: true, data: result.rows[0], csrfToken });
  } catch (err) {
    console.error("[AUTH] Me error:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// POST /api/auth/change-password
const changePassword = async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some((key) => !["currentPassword", "newPassword"].includes(key))) {
    return res.status(400).json({ success: false, message: "Input tidak valid" });
  }
  const { currentPassword, newPassword } = body;

  if (typeof currentPassword !== "string" || typeof newPassword !== "string" ||
      !currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: "Semua field wajib diisi" });
  }
  if (newPassword.length < 12 || newPassword.length > 128) {
    return res.status(400).json({
      success: false,
      message: "Password baru harus 12–128 karakter",
    });
  }

  try {
    const result = await pool.queryWithRetry(
      "SELECT password FROM users WHERE id = $1",
      [req.user.id],
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "User tidak ditemukan" });
    }

    const valid = await verifyPassword(currentPassword, result.rows[0].password);
    if (!valid) {
      return res.status(401).json({ success: false, message: "Password lama salah" });
    }

    const hash = await hashPassword(newPassword);
    await pool.queryWithRetry("UPDATE users SET password = $1 WHERE id = $2", [
      hash,
      req.user.id,
    ]);

    if (req.tokenPayload?.jti) await revokeJti(req.tokenPayload.jti, undefined, req.user.id);
    await revokeAllUserSessions(req.user.id);
    clearSessionCookie(res);

    logSystemEvent({
      category: "forensic", severity: "success", eventType: "account_password_changed",
      message: "An admin account password was changed and all sessions revoked",
      requestId: req.requestId,
      actorUserId: req.user.id,
    });

    res.json({ success: true, message: "Password berhasil diubah" });
  } catch (err) {
    console.error("[AUTH] Change password error:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Server error" });
  }
};

module.exports = { login, refreshSession, logout, me, changePassword };
