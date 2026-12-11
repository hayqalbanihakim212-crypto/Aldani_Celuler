const pool = require("../config/db");

const CATEGORIES = new Set(["security", "transmission", "forensic", "diagnostic"]);
const SEVERITIES = new Set(["info", "success", "warn", "error"]);
const PRIVATE_KEY = /(password|secret|token|authorization|phone|telepon|email|address|body|code|cookie)/i;

/** Circuit breaker: stop hammering DB when host is unreachable */
let dbAvailable = true;
let lastFailAt = 0;
let consecutiveFails = 0;
const RECOVERY_MS = 60_000; // coba lagi setelah 60 detik
const MAX_CONSOLE_SPAM = 3;

function formatErr(err) {
  if (!err) return "Unknown error";
  if (err.code) return err.code; // prioritaskan code (EHOSTUNREACH, ECONNREFUSED, …)
  if (err.message) return err.message;
  if (Array.isArray(err.errors) && err.errors.length > 0) {
    return err.errors.map((e) => e?.message || e?.code || String(e)).join("; ");
  }
  return String(err);
}

function isNetworkError(err) {
  const code = err?.code || "";
  const msg = String(err?.message || "").toUpperCase();
  return (
    code === "EHOSTUNREACH" ||
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "ETIMEDOUT" ||
    code === "ECONNRESET" ||
    code === "ENETUNREACH" ||
    msg.includes("EHOSTUNREACH") ||
    msg.includes("ECONNREFUSED") ||
    msg.includes("TIMEOUT")
  );
}

function cleanMetadata(value, depth = 0) {
  if (depth > 3) return undefined;
  if (Array.isArray(value)) return value.slice(0, 30).map((entry) => cleanMetadata(entry, depth + 1));
  if (!value || typeof value !== "object") {
    if (typeof value === "string") return value.slice(0, 240);
    if (typeof value === "number" || typeof value === "boolean" || value === null) return value;
    return undefined;
  }
  const result = {};
  for (const [key, entry] of Object.entries(value).slice(0, 40)) {
    if (PRIVATE_KEY.test(key)) continue;
    const safe = cleanMetadata(entry, depth + 1);
    if (safe !== undefined) result[key.slice(0, 64)] = safe;
  }
  return result;
}

/**
 * Fire-and-forget audit log.
 * Jika DB tidak reachable (EHOSTUNREACH dll), circuit breaker aktif:
 * - tidak spam console
 * - coba pulih otomatis setelah RECOVERY_MS
 */
function logSystemEvent({
  category,
  severity = "info",
  eventType,
  message,
  requestId = null,
  actorUserId = null,
  metadata = {},
}) {
  if (!CATEGORIES.has(category) || !SEVERITIES.has(severity) || !eventType || !message) return;

  // Circuit open → skip DB write, hanya console ringkas untuk severity tinggi
  if (!dbAvailable) {
    if (Date.now() - lastFailAt > RECOVERY_MS) {
      dbAvailable = true; // coba pulih
      consecutiveFails = 0;
    } else {
      if (severity === "error" || severity === "warn") {
        // tetap tulis ke console agar tidak hilang sama sekali
        console.warn(`[SYSTEM-LOG:OFFLINE] [${severity}] ${eventType}: ${String(message).slice(0, 120)}`);
      }
      return;
    }
  }

  const safeMetadata = cleanMetadata(metadata) || {};
  pool
    .query(
      `INSERT INTO system_events
         (request_id, category, severity, event_type, message, actor_user_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        requestId,
        category,
        severity,
        String(eventType).slice(0, 80),
        String(message).slice(0, 300),
        actorUserId,
        JSON.stringify(safeMetadata),
      ],
    )
    .then(() => {
      consecutiveFails = 0;
      dbAvailable = true;
    })
    .catch((error) => {
      consecutiveFails += 1;
      lastFailAt = Date.now();

      if (isNetworkError(error)) {
        dbAvailable = false;
        if (consecutiveFails <= MAX_CONSOLE_SPAM) {
          console.error(
            `[SYSTEM-LOG] DB unreachable (${formatErr(error)}). Circuit open for ${RECOVERY_MS / 1000}s. Further writes suppressed.`,
          );
        }
        return;
      }

      // error non-network tetap ditampilkan (schema, permission, dll)
      console.error("[SYSTEM-LOG] Write failed:", formatErr(error));
    });
}

module.exports = { logSystemEvent, cleanMetadata };
