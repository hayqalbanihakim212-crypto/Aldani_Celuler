const crypto = require("node:crypto");
const { logSystemEvent } = require("../utils/systemLog");

const IP_SALT = process.env.LOG_IP_SALT || "";
const PRIVATE_READ_PATHS = new Set(["/api/admin/system-events", "/api/admin/system-overview"]);

function requestLogger(req, res, next) {
  req.requestId = crypto.randomUUID();
  res.setHeader("X-Request-ID", req.requestId);
  const started = process.hrtime.bigint();

  res.on("finish", () => {
    if (!req.path.startsWith("/api/") || PRIVATE_READ_PATHS.has(req.path)) return;
    const method = req.method.toUpperCase();
    const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000;
    const ipFingerprint = IP_SALT && req.ip
      ? crypto.createHmac("sha256", IP_SALT).update(req.ip).digest("hex").slice(0, 16)
      : undefined;
    logSystemEvent({
      category: "transmission",
      severity: res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
      eventType: `${method.toLowerCase()}_${res.statusCode}`,
      message: `${method} ${req.path} → ${res.statusCode}`,
      requestId: req.requestId,
      actorUserId: req.user?.id || null,
      metadata: {
        method,
        path: req.path,
        status: res.statusCode,
        durationMs: Math.round(durationMs * 10) / 10,
        ...(ipFingerprint ? { ipFingerprint } : {}),
      },
    });
  });
  next();
}

module.exports = { requestLogger };
