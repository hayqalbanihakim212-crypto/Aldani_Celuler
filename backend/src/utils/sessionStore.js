const { randomId } = require("./cryptoEngine");
const pool = require("../config/db");

const DEFAULT_REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_ACCESS_TTL_MS = 8 * 60 * 60 * 1000;

let redisClient = null;
let redisState = "idle";
let lastPruneAt = 0;

function toIso(ms) {
  return new Date(ms).toISOString();
}

async function getRedis() {
  if (!process.env.REDIS_URL) return null;
  if (redisState === "off") return null;
  if (redisClient?.isOpen) return redisClient;
  try {
    const { createClient } = require("redis");
    const client = createClient({
      url: process.env.REDIS_URL,
      socket: { connectTimeout: 2000, reconnectStrategy: false },
    });
    client.on("error", () => {});
    await client.connect();
    redisClient = client;
    redisState = "ready";
    console.log("[SESSION] Redis connected");
    return client;
  } catch (err) {
    redisState = "off";
    console.error("[SESSION] Redis unavailable, Postgres tetap dipakai:", err?.message || err);
    return null;
  }
}

async function pruneExpired() {
  const now = Date.now();
  if (now - lastPruneAt < 5 * 60 * 1000) return;
  lastPruneAt = now;
  try {
    await pool.query(
      "DELETE FROM token_blacklist WHERE expires_at <= NOW()",
    );
    await pool.query("DELETE FROM auth_sessions WHERE expires_at <= NOW()");
    await pool.query("DELETE FROM webauthn_challenges WHERE expires_at <= NOW()");
  } catch (err) {
    if (err?.code !== "42P01") {
      console.error("[SESSION] Prune skipped:", err?.code || err?.message);
    }
  }
}

async function cacheBlacklist(jti, ttlMs) {
  const redis = await getRedis();
  if (!redis || !jti) return;
  const seconds = Math.max(1, Math.ceil(ttlMs / 1000));
  await redis.set(`bl:${jti}`, "1", { EX: seconds }).catch(() => {});
}

async function cacheFamily(familyId, record, ttlMs) {
  const redis = await getRedis();
  if (!redis) return;
  const seconds = Math.max(1, Math.ceil(ttlMs / 1000));
  await redis.set(`fam:${familyId}`, JSON.stringify(record), { EX: seconds }).catch(() => {});
}

async function dropFamilyCache(familyId) {
  const redis = await getRedis();
  if (!redis || !familyId) return;
  await redis.del(`fam:${familyId}`).catch(() => {});
}

async function createSessionRecord(userId, refreshTtlMs = DEFAULT_REFRESH_TTL_MS) {
  await pruneExpired();
  const jti = randomId(18);
  const refreshJti = randomId(24);
  const familyId = randomId(16);
  const expiresAtMs = Date.now() + refreshTtlMs;

  await pool.query(
    `INSERT INTO auth_sessions (family_id, user_id, current_refresh_jti, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [familyId, userId, refreshJti, toIso(expiresAtMs)],
  );
  await cacheFamily(familyId, { userId, currentRefreshJti: refreshJti, expiresAtMs }, refreshTtlMs);
  return { jti, refreshJti, familyId };
}

async function revokeJti(jti, ttlMs = DEFAULT_ACCESS_TTL_MS, userId = null) {
  if (!jti) return;
  const expiresAtMs = Date.now() + ttlMs;
  await pool.query(
    `INSERT INTO token_blacklist (jti, user_id, reason, expires_at)
     VALUES ($1, $2, 'revoked', $3)
     ON CONFLICT (jti) DO UPDATE SET expires_at = EXCLUDED.expires_at`,
    [jti, userId, toIso(expiresAtMs)],
  );
  await cacheBlacklist(jti, ttlMs);
}

async function isJtiRevoked(jti) {
  if (!jti) return false;
  const redis = await getRedis();
  if (redis) {
    const hit = await redis.get(`bl:${jti}`).catch(() => null);
    if (hit === "1") return true;
  }
  const result = await pool.query(
    "SELECT 1 FROM token_blacklist WHERE jti = $1 AND expires_at > NOW()",
    [jti],
  );
  if (result.rowCount > 0) {
    await cacheBlacklist(jti, DEFAULT_ACCESS_TTL_MS);
    return true;
  }
  return false;
}

async function rotateRefreshRecord(familyId, presentedRefreshJti, refreshTtlMs = DEFAULT_REFRESH_TTL_MS) {
  await pruneExpired();
  const existing = await pool.query(
    "SELECT user_id, current_refresh_jti, expires_at FROM auth_sessions WHERE family_id = $1",
    [familyId],
  );
  if (!existing.rowCount || new Date(existing.rows[0].expires_at).getTime() <= Date.now()) {
    return { ok: false, reason: "family_missing_or_expired" };
  }
  const row = existing.rows[0];
  if (row.current_refresh_jti !== presentedRefreshJti) {
    await pool.query("DELETE FROM auth_sessions WHERE family_id = $1", [familyId]);
    await dropFamilyCache(familyId);
    return { ok: false, reason: "refresh_token_reuse_detected", userId: row.user_id };
  }

  const nextJti = randomId(18);
  const nextRefreshJti = randomId(24);
  const expiresAtMs = Date.now() + refreshTtlMs;
  const updated = await pool.query(
    `UPDATE auth_sessions
        SET current_refresh_jti = $1, expires_at = $2
      WHERE family_id = $3 AND current_refresh_jti = $4
      RETURNING user_id`,
    [nextRefreshJti, toIso(expiresAtMs), familyId, presentedRefreshJti],
  );
  if (!updated.rowCount) {
    await pool.query("DELETE FROM auth_sessions WHERE family_id = $1", [familyId]);
    await dropFamilyCache(familyId);
    return { ok: false, reason: "refresh_token_reuse_detected", userId: row.user_id };
  }
  await cacheFamily(
    familyId,
    { userId: updated.rows[0].user_id, currentRefreshJti: nextRefreshJti, expiresAtMs },
    refreshTtlMs,
  );
  return {
    ok: true,
    userId: updated.rows[0].user_id,
    jti: nextJti,
    refreshJti: nextRefreshJti,
    familyId,
  };
}

async function revokeFamily(familyId) {
  if (!familyId) return;
  await pool.query("DELETE FROM auth_sessions WHERE family_id = $1", [familyId]);
  await dropFamilyCache(familyId);
}

async function revokeAllUserSessions(userId) {
  if (!userId) return;
  const families = await pool.query(
    "SELECT family_id FROM auth_sessions WHERE user_id = $1",
    [userId],
  );
  await pool.query("DELETE FROM auth_sessions WHERE user_id = $1", [userId]);
  for (const row of families.rows) {
    await dropFamilyCache(row.family_id);
  }
}

module.exports = {
  createSessionRecord,
  revokeJti,
  isJtiRevoked,
  rotateRefreshRecord,
  revokeFamily,
  revokeAllUserSessions,
};
