const express = require("express");
const crypto = require("node:crypto");
const { logSystemEvent } = require("../utils/systemLog");

const router = express.Router();
const secret = process.env.QX_AUDIT_WEBHOOK_SECRET || "";
const spentEventIds = new Map();
const ipSalt = process.env.LOG_IP_SALT || "";

router.post("/", (req, res) => {
  if (!secret || !Buffer.isBuffer(req.body) || req.body.length > 8192) {
    return res.sendStatus(secret ? 400 : 404);
  }

  const timestamp = req.get("x-qx-timestamp") || "";
  const eventId = req.get("x-qx-event-id") || "";
  const received = req.get("x-qx-signature") || "";
  const timestampNumber = Number(timestamp);
  if (!/^\d{13}$/.test(timestamp) || !Number.isSafeInteger(timestampNumber) ||
      Math.abs(Date.now() - timestampNumber) > 90_000 || !/^[0-9a-f-]{36}$/i.test(eventId) ||
      !/^[0-9a-f]{64}$/i.test(received)) return res.sendStatus(401);

  const expected = crypto.createHmac("sha256", secret)
    .update(`${timestamp}.${eventId}.${req.body.toString("utf8")}`).digest();
  const actual = Buffer.from(received, "hex");
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return res.sendStatus(401);

  for (const [id, expiresAt] of spentEventIds) {
    if (expiresAt <= Date.now()) spentEventIds.delete(id);
  }
  if (spentEventIds.has(eventId) || spentEventIds.size >= 20_000) return res.sendStatus(409);
  spentEventIds.set(eventId, Date.now() + 120_000);

  let event;
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.sendStatus(400);
  }
  if (!event || typeof event.event !== "string" || !/^[a-zA-Z0-9_.-]{1,80}$/.test(event.event)) {
    return res.sendStatus(400);
  }

  const eventType = `qx_${event.event.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`.slice(0, 80);
  const highSignal = /failed|blocked|rejected|lockout|forbidden/i.test(event.event);
  const successful = /passed|succeeded|issued|verified/i.test(event.event);
  const ipFingerprint = ipSalt && typeof event.ip === "string"
    ? crypto.createHmac("sha256", ipSalt).update(event.ip).digest("hex").slice(0, 16)
    : undefined;
  const metadata = { source: "qx", ...(ipFingerprint ? { ipFingerprint } : {}) };
  for (const key of ["siteKey", "targetPath", "method", "rule", "checksPassed", "attemptsLeft"]) {
    if (Object.hasOwn(event, key)) metadata[key] = event[key];
  }

  logSystemEvent({
    category: "security",
    severity: highSignal ? "warn" : successful ? "success" : "info",
    eventType,
    message: `qX security event: ${event.event.replace(/[_-]+/g, " ")}`,
    requestId: `qx:${eventId}`,
    metadata,
  });
  return res.sendStatus(202);
});

module.exports = router;
