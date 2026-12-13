const crypto = require("node:crypto");
const pool = require("../config/db");
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require("@simplewebauthn/server");
const { logSystemEvent } = require("../utils/systemLog");
const { formatErrorMessage, setSessionCookie, setRefreshCookie, issueCsrfCookie } = require("../utils/cookieEngine");
const { createSessionRecord } = require("../utils/sessionStore");
const { JWT_SECRET, JWT_EXPIRY } = require("../middleware/auth");
const jwt = require("jsonwebtoken");

const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function rpID() {
  return process.env.WEBAUTHN_RP_ID || "localhost";
}

function rpName() {
  return process.env.WEBAUTHN_RP_NAME || "ALDANI CELLULER";
}

function expectedOrigin() {
  const raw = process.env.WEBAUTHN_ORIGIN || process.env.FRONTEND_URL || "http://localhost:5173";
  return raw.split(",")[0].trim();
}

function b64url(buf) {
  return Buffer.from(buf).toString("base64url");
}

function extractRegistration(info) {
  if (!info) return null;
  if (info.credential?.publicKey) {
    return {
      id: info.credential.id,
      publicKey: Buffer.from(info.credential.publicKey),
      counter: Number(info.credential.counter || 0),
      transports: info.credential.transports || [],
    };
  }
  if (info.credentialID && info.credentialPublicKey) {
    return {
      id: b64url(info.credentialID),
      publicKey: Buffer.from(info.credentialPublicKey),
      counter: Number(info.counter || 0),
      transports: [],
    };
  }
  return null;
}

async function saveChallenge({ userId, username, challenge, kind }) {
  const id = crypto.randomUUID();
  await pool.query(
    `INSERT INTO webauthn_challenges (id, user_id, username, challenge, kind, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, userId || null, username || null, challenge, kind, new Date(Date.now() + CHALLENGE_TTL_MS).toISOString()],
  );
  return id;
}

async function takeChallenge(id, kind) {
  const result = await pool.query(
    `DELETE FROM webauthn_challenges
      WHERE id = $1 AND kind = $2 AND expires_at > NOW()
      RETURNING user_id, username, challenge`,
    [id, kind],
  );
  return result.rows[0] || null;
}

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

const registerOptions = async (req, res) => {
  try {
    const existing = await pool.query(
      "SELECT id, transports FROM webauthn_credentials WHERE user_id = $1",
      [req.user.id],
    );
    const options = await generateRegistrationOptions({
      rpName: rpName(),
      rpID: rpID(),
      userID: Buffer.from(String(req.user.id)),
      userName: req.user.username,
      attestationType: "none",
      excludeCredentials: existing.rows.map((row) => ({
        id: row.id,
        type: "public-key",
        transports: row.transports || undefined,
      })),
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
    });
    const challengeId = await saveChallenge({
      userId: req.user.id,
      username: req.user.username,
      challenge: options.challenge,
      kind: "register",
    });
    res.json({ success: true, challengeId, options });
  } catch (err) {
    console.error("[WEBAUTHN] register options:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Passkey belum bisa disiapkan. Jalankan migrasi SQL dulu." });
  }
};

const registerVerify = async (req, res) => {
  const { challengeId, credential, deviceName } = req.body || {};
  if (!challengeId || !credential) {
    return res.status(400).json({ success: false, message: "Data passkey tidak lengkap" });
  }
  try {
    const stored = await takeChallenge(challengeId, "register");
    if (!stored || stored.user_id !== req.user.id) {
      return res.status(400).json({ success: false, message: "Tantangan passkey kedaluwarsa" });
    }
    const verification = await verifyRegistrationResponse({
      response: credential,
      expectedChallenge: stored.challenge,
      expectedOrigin: expectedOrigin(),
      expectedRPID: rpID(),
      requireUserVerification: false,
    });
    if (!verification.verified) {
      return res.status(400).json({ success: false, message: "Passkey ditolak perangkat" });
    }
    const cred = extractRegistration(verification.registrationInfo);
    if (!cred) {
      return res.status(400).json({ success: false, message: "Format kredensial tidak dikenali" });
    }
    await pool.query(
      `INSERT INTO webauthn_credentials (id, user_id, public_key, counter, transports, device_name)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO NOTHING`,
      [
        cred.id,
        req.user.id,
        cred.publicKey,
        cred.counter,
        cred.transports,
        typeof deviceName === "string" ? deviceName.slice(0, 80) : null,
      ],
    );
    logSystemEvent({
      category: "security",
      severity: "success",
      eventType: "webauthn_registered",
      message: "Admin registered a passkey",
      requestId: req.requestId,
      actorUserId: req.user.id,
    });
    res.json({ success: true, message: "Passkey terdaftar" });
  } catch (err) {
    console.error("[WEBAUTHN] register verify:", formatErrorMessage(err));
    res.status(400).json({ success: false, message: "Verifikasi passkey gagal" });
  }
};

const loginOptions = async (req, res) => {
  const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
  if (!username || username.length > 100) {
    return res.status(400).json({ success: false, message: "Username wajib diisi" });
  }
  try {
    const userResult = await pool.query(
      "SELECT id, username FROM users WHERE username = $1 AND is_active = TRUE",
      [username],
    );
    const user = userResult.rows[0];
    let allowCredentials;
    if (user) {
      const creds = await pool.query(
        "SELECT id, transports FROM webauthn_credentials WHERE user_id = $1",
        [user.id],
      );
      allowCredentials = creds.rows.map((row) => ({
        id: row.id,
        type: "public-key",
        transports: row.transports || undefined,
      }));
    }
    const options = await generateAuthenticationOptions({
      rpID: rpID(),
      userVerification: "preferred",
      allowCredentials: allowCredentials && allowCredentials.length ? allowCredentials : undefined,
    });
    const challengeId = await saveChallenge({
      userId: user?.id || null,
      username,
      challenge: options.challenge,
      kind: "login",
    });
    res.json({ success: true, challengeId, options, hasPasskey: Boolean(allowCredentials?.length) });
  } catch (err) {
    console.error("[WEBAUTHN] login options:", formatErrorMessage(err));
    res.status(500).json({ success: false, message: "Passkey belum tersedia. Jalankan migrasi SQL." });
  }
};

const loginVerify = async (req, res) => {
  const { challengeId, credential } = req.body || {};
  if (!challengeId || !credential?.id) {
    return res.status(400).json({ success: false, message: "Data passkey tidak lengkap" });
  }
  try {
    const stored = await takeChallenge(challengeId, "login");
    if (!stored) {
      return res.status(401).json({ success: false, message: "Tantangan passkey kedaluwarsa" });
    }
    const credResult = await pool.query(
      `SELECT c.id, c.public_key, c.counter, c.transports, c.user_id,
              u.username, u.role, u.is_active
         FROM webauthn_credentials c
         JOIN users u ON u.id = c.user_id
        WHERE c.id = $1`,
      [credential.id],
    );
    const row = credResult.rows[0];
    if (!row || !row.is_active || (stored.user_id && stored.user_id !== row.user_id)) {
      return res.status(401).json({ success: false, message: "Passkey tidak dikenali" });
    }
    const { verifyAuthenticationResponse } = await loadWebAuthn();
    const verification = await verifyAuthenticationResponse({
      response: credential,
      expectedChallenge: stored.challenge,
      expectedOrigin: expectedOrigin(),
      expectedRPID: rpID(),
      requireUserVerification: false,
      credential: {
        id: row.id,
        publicKey: new Uint8Array(row.public_key),
        counter: Number(row.counter),
        transports: row.transports || undefined,
      },
    });
    if (!verification.verified) {
      return res.status(401).json({ success: false, message: "Passkey ditolak" });
    }
    const newCounter = verification.authenticationInfo?.newCounter ?? row.counter;
    await pool.query(
      "UPDATE webauthn_credentials SET counter = $1, last_used_at = NOW() WHERE id = $2",
      [newCounter, row.id],
    );
    await pool.query("UPDATE users SET last_login = NOW() WHERE id = $1", [row.user_id]);

    const user = { id: row.user_id, username: row.username, role: row.role };
    const { jti, refreshJti, familyId } = await createSessionRecord(user.id);
    setSessionCookie(res, signAccessToken(user, jti, familyId), JWT_EXPIRY);
    setRefreshCookie(res, signRefreshToken(user, refreshJti, familyId), "7d");
    const csrfToken = issueCsrfCookie(res, JWT_EXPIRY);

    logSystemEvent({
      category: "security",
      severity: "success",
      eventType: "webauthn_login_succeeded",
      message: "Admin passkey login succeeded",
      requestId: req.requestId,
      actorUserId: user.id,
    });
    res.json({ success: true, user, csrfToken });
  } catch (err) {
    console.error("[WEBAUTHN] login verify:", formatErrorMessage(err));
    res.status(401).json({ success: false, message: "Login passkey gagal" });
  }
};

module.exports = { registerOptions, registerVerify, loginOptions, loginVerify };
