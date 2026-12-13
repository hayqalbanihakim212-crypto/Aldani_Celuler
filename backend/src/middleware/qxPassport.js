const crypto = require("node:crypto");
const { logSystemEvent } = require("../utils/systemLog");

const PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const SPENT_PASSPORTS = new Map();
const isBase64Url = (value) => typeof value === "string" && /^[A-Za-z0-9_-]+$/.test(value);
const hashBody = (body) =>
  crypto.createHash("sha256").update(JSON.stringify(body === undefined ? null : body)).digest("base64url");
const rejectPassport = (res) => res.status(403).json({
  success: false,
  message: "Verifikasi keamanan pesanan gagal. Silakan coba lagi.",
});

function securityEvent(req, severity, eventType, message) {
  logSystemEvent({
    category: "security",
    severity,
    eventType,
    message,
    requestId: req.requestId,
    metadata: { path: req.path, method: req.method },
  });
}

const siteKey = process.env.QX_SITE_KEY || "";
const publicKeyB64 = process.env.QX_PINNED_PUBLIC_KEY_B64 || "";
const expectedOrigin = process.env.QX_EXPECTED_ORIGIN || "";
const buyerIdentitySecret = process.env.QX_IDENTITY_HMAC_SECRET || "";
const requiredChecks = (process.env.QX_REQUIRED_CHECKS || "waf,bot_challenge")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);
let passportPublicKey = null;
let configurationError = "";

if (buyerIdentitySecret.length < 32 || /^(.)\1+$/.test(buyerIdentitySecret)) {
  configurationError = "QX_IDENTITY_HMAC_SECRET must be a strong random secret of at least 32 characters.";
}

if (siteKey && publicKeyB64 && expectedOrigin) {
  try {
    if (!isBase64Url(publicKeyB64)) throw new Error("The pinned key must be base64url.");
    const rawKey = Buffer.from(publicKeyB64, "base64url");
    if (rawKey.length !== 32) throw new Error("The pinned key must be 32 bytes.");
    passportPublicKey = crypto.createPublicKey({
      key: Buffer.concat([PREFIX, rawKey]),
      format: "der",
      type: "spki",
    });
  } catch (error) {
    configurationError = error.message;
  }
}

function createQxCaptchaGuard(expectedPath, actionLabel, { optional = false } = {}) {
  return function qxCaptchaGuard(req, res, next) {
  if (!passportPublicKey || configurationError) {
    if (optional || !siteKey || !publicKeyB64) {
      const secret = buyerIdentitySecret || process.env.JWT_SECRET || "aldani-anon";
      req.qxBuyerIdentityHash = crypto.createHmac("sha256", secret)
        .update(`anon:${req.ip || "local"}`).digest("hex");
      return next();
    }
    if (configurationError) console.error("[QX] Invalid order verifier configuration:", configurationError);
    securityEvent(req, "error", "qx_verifier_unavailable", "Order security verifier unavailable");
    return res.status(503).json({
      success: false,
      message: "Verifikasi keamanan pesanan belum dikonfigurasi.",
    });
  }

  try {
    const token = req.get("x-qx-passport") || "";
    if (token.length > 4096) {
      securityEvent(req, "warn", "qx_passport_rejected", "Oversized security passport rejected");
      return rejectPassport(res);
    }
    const chunks = token.split(".");
    if (chunks.length !== 3 || !chunks.every(isBase64Url)) {
      securityEvent(req, "warn", "qx_passport_rejected", "Malformed security passport rejected");
      return rejectPassport(res);
    }
    const [head, payload, signaturePart] = chunks;
    const signature = Buffer.from(signaturePart, "base64url");
    if (signature.length !== 64 || !crypto.verify(
      null,
      Buffer.from(`${head}.${payload}`),
      passportPublicKey,
      signature,
    )) {
      securityEvent(req, "warn", "qx_passport_rejected", "Invalid security passport signature");
      return rejectPassport(res);
    }

    const header = JSON.parse(Buffer.from(head, "base64url").toString("utf8"));
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const now = Math.floor(Date.now() / 1000);
    const hasValidSub = claims.sub === null || claims.sub === undefined ||
      (typeof claims.sub === "string" && /^[a-zA-Z0-9._@-]{1,64}$/.test(claims.sub));
    if (header?.alg !== "EdDSA" || header?.typ !== "JWT" ||
        claims?.iss !== "qx-gatekeeper" || claims.aud !== siteKey ||
        claims.org !== expectedOrigin || claims.pth !== expectedPath ||
        claims.mth !== "POST" || claims.bsh !== hashBody(req.body) ||
        !Number.isSafeInteger(claims.iat) || !Number.isSafeInteger(claims.nbf) ||
        !Number.isSafeInteger(claims.exp) || claims.exp <= now || claims.nbf > now + 5 ||
        claims.iat > now + 5 || claims.exp - claims.iat > 60 || claims.exp <= claims.iat ||
        !isBase64Url(claims.jti) || claims.jti.length > 64 || !Array.isArray(claims.chk) ||
        !requiredChecks.every((check) => claims.chk.includes(check)) || !hasValidSub) {
      securityEvent(req, "warn", "qx_passport_rejected", "Security passport claims rejected");
      return rejectPassport(res);
    }

    for (const [jti, expiry] of SPENT_PASSPORTS) {
      if (expiry <= now) SPENT_PASSPORTS.delete(jti);
    }
    const replayId = `${siteKey}:${claims.jti}`;
    if (SPENT_PASSPORTS.has(replayId) || SPENT_PASSPORTS.size >= 20000) {
      securityEvent(req, "warn", "qx_passport_replay_blocked", "Replayed or capacity-limited passport rejected");
      return rejectPassport(res);
    }
    SPENT_PASSPORTS.set(replayId, claims.exp);
    req.qxSecurity = claims;
    const identitySubject = typeof claims.sub === "string" && claims.sub
      ? claims.sub.toLowerCase()
      : `anon:${claims.jti}`;
    req.qxBuyerIdentityHash = crypto.createHmac("sha256", buyerIdentitySecret)
      .update(`${claims.aud}:${identitySubject}`).digest("hex");
    securityEvent(req, "success", "qx_captcha_passed", `qX checks and CAPTCHA verified for ${actionLabel}`);
    return next();
  } catch {
    securityEvent(req, "warn", "qx_passport_rejected", "Security passport could not be parsed");
    return rejectPassport(res);
  }
  };
}

const requireOrderCaptcha = createQxCaptchaGuard("/api/orders/prepare", "order");
const requireReviewCaptcha = createQxCaptchaGuard("/api/reviews", "review");
const requireLoginCaptcha = createQxCaptchaGuard("/api/auth/login", "login", { optional: true });
const requirePasswordChangeCaptcha = createQxCaptchaGuard("/api/auth/change-password", "password_change", { optional: true });

const requireContactCaptcha = createQxCaptchaGuard("/api/contact/prepare", "contact");

module.exports = { requireContactCaptcha, requireOrderCaptcha, requireReviewCaptcha, requireLoginCaptcha, requirePasswordChangeCaptcha };
