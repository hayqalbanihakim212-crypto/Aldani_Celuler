import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { config } from "./config.js";

fs.mkdirSync(config.logDir, { recursive: true });
const stream = fs.createWriteStream(path.join(config.logDir, "audit.log"), { flags: "a", mode: 0o600 });

/**
 * Catatan audit (JSON lines). JANGAN pernah memasukkan password, kode tim, atau token ke sini.
 */
export function audit(event, req, fields = {}) {
  const line = {
    ts: new Date().toISOString(),
    event,
    ip: req?.ip,
    ua: String(req?.get?.("user-agent") ?? "").slice(0, 120),
    ...fields,
  };
  stream.write(JSON.stringify(line) + "\n");
  if (!config.isProd) console.log("[audit]", event, JSON.stringify(fields));
  if (config.auditWebhook) {
    const timestamp = String(Date.now());
    const eventId = crypto.randomUUID();
    const serialized = JSON.stringify(line);
    const signature = crypto.createHmac("sha256", config.auditWebhook.secret)
      .update(`${timestamp}.${eventId}.${serialized}`).digest("hex");
    fetch(config.auditWebhook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-QX-Timestamp": timestamp,
        "X-QX-Event-ID": eventId,
        "X-QX-Signature": signature,
      },
      body: serialized,
      signal: AbortSignal.timeout(1500),
    }).then((response) => {
      if (!response.ok && !config.isProd) console.warn("[audit] webhook delivery returned", response.status);
    }).catch((error) => {
      if (!config.isProd) console.warn("[audit] webhook delivery failed:", error.message);
    });
  }
}
