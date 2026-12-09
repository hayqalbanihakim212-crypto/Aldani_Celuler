const pool = require("../config/db");

const CATEGORIES = new Set(["security", "transmission", "forensic", "diagnostic"]);
const SEVERITIES = new Set(["info", "success", "warn", "error"]);
const PRIVATE_KEY = /(password|secret|token|authorization|phone|telepon|email|address|body|code|cookie)/i;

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
  const safeMetadata = cleanMetadata(metadata) || {};
  pool.query(
    `INSERT INTO system_events
       (request_id, category, severity, event_type, message, actor_user_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [requestId, category, severity, String(eventType).slice(0, 80), String(message).slice(0, 300), actorUserId, JSON.stringify(safeMetadata)],
  ).catch((error) => {
    console.error("[SYSTEM-LOG] Write failed:", error.message);
  });
}

module.exports = { logSystemEvent, cleanMetadata };
