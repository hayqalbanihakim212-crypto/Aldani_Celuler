const crypto = require("node:crypto");

const KEY_INFO_SEAL = Buffer.from("aldanicelluler-aes256gcm-cookie-seal");
const KEY_INFO_HMAC = Buffer.from("aldanicelluler-hmac-sha256-csrf");
const KEY_SALT = Buffer.from("aldanicelluler-hkdf-v1");

function getMasterSecret() {
  const secret = process.env.JWT_SECRET || "";
  if (Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("JWT_SECRET minimal 32 byte untuk operasi kriptografi");
  }
  return secret;
}

function deriveKey(info) {
  return Buffer.from(
    crypto.hkdfSync("sha256", getMasterSecret(), KEY_SALT, info, 32),
  );
}

function sealPayload(plaintext) {
  const key = deriveKey(KEY_INFO_SEAL);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plaintext), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

function unsealPayload(sealed) {
  if (typeof sealed !== "string" || !sealed.startsWith("v1.")) return null;
  const parts = sealed.split(".");
  if (parts.length !== 4) return null;
  try {
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    const ciphertext = Buffer.from(parts[3], "base64url");
    if (iv.length !== 12 || tag.length !== 16) return null;
    const key = deriveKey(KEY_INFO_SEAL);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

function signHmac(value) {
  const key = deriveKey(KEY_INFO_HMAC);
  return crypto.createHmac("sha256", key).update(String(value)).digest("base64url");
}

function verifyHmac(value, signature) {
  if (typeof value !== "string" || typeof signature !== "string") return false;
  const expected = signHmac(value);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function hashToken(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function randomId(bytes = 24) {
  return crypto.randomBytes(bytes).toString("base64url");
}

module.exports = {
  sealPayload,
  unsealPayload,
  signHmac,
  verifyHmac,
  hashToken,
  randomId,
};
