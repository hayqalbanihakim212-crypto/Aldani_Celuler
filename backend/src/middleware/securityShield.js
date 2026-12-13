const { logSystemEvent } = require("../utils/systemLog");

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

const ATTACK_RULES = [
  {
    name: "sqli",
    eventType: "waf_sqli_blocked",
    pattern: /(\bunion\b\s+(all\s+)?\bselect\b|\bselect\b.{1,40}\bfrom\b\s+(users|information_schema|pg_)|;\s*(drop|truncate|alter|delete|insert|update)\b|('\s*(or|and)\s+['\d]+\s*=\s*['\d]+)|\b(sleep|pg_sleep|benchmark)\s*\(|\/\*[\s\S]*\*\/)/i,
  },
  {
    name: "xss",
    eventType: "waf_xss_blocked",
    pattern: /(<\s*script\b|<\/\s*script\s*>|javascript\s*:|vbscript\s*:|data\s*:\s*text\/html|on(error|load|click|mouseover|focus|submit)\s*=|\bdocument\s*\.\s*cookie\b|\beval\s*\()/i,
  },
  {
    name: "traversal_cmd",
    eventType: "waf_injection_blocked",
    pattern: /(\.\.[/\\]|%2e%2e[%2f%5c]|%00|\x00|\$\([^)]+\)|`[^`]+`)/i,
  },
];

function hasForbiddenKey(value, depth = 0) {
  if (depth > 5 || !value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((item) => hasForbiddenKey(item, depth + 1));
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasForbiddenKey(value[key], depth + 1)) return true;
  }
  return false;
}

function hasHttpParamPollution(query) {
  if (!query || typeof query !== "object") return false;
  return Object.values(query).some((val) => Array.isArray(val));
}

function inspectValue(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined) return null;
  if (typeof value === "string") {
    for (const rule of ATTACK_RULES) {
      if (rule.pattern.test(value)) return rule;
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 50)) {
      const hit = inspectValue(item, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof value === "object") {
    for (const val of Object.values(value).slice(0, 50)) {
      const hit = inspectValue(val, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

function securityShield(req, res, next) {
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  );

  if (hasForbiddenKey(req.body) || hasForbiddenKey(req.query)) {
    logSystemEvent({
      category: "security",
      severity: "warn",
      eventType: "waf_prototype_pollution_blocked",
      message: "Blocked request containing forbidden prototype key",
      requestId: req.requestId,
      metadata: { path: req.originalUrl, method: req.method },
    });
    return res.status(400).json({ success: false, message: "Payload permintaan tidak diizinkan." });
  }

  if (hasHttpParamPollution(req.query)) {
    logSystemEvent({
      category: "security",
      severity: "warn",
      eventType: "waf_hpp_blocked",
      message: "Blocked request with duplicate query parameters (HPP)",
      requestId: req.requestId,
      metadata: { path: req.originalUrl, method: req.method },
    });
    return res.status(400).json({ success: false, message: "Parameter query duplikat tidak diizinkan." });
  }

  const hit =
    inspectValue(req.query) ||
    inspectValue(req.params) ||
    inspectValue(req.body);

  if (hit) {
    logSystemEvent({
      category: "security",
      severity: "warn",
      eventType: hit.eventType,
      message: `WAF blocked suspicious ${hit.name} payload`,
      requestId: req.requestId,
      metadata: { path: req.originalUrl, method: req.method, rule: hit.name },
    });
    return res.status(403).json({
      success: false,
      message: "Permintaan ditolak oleh filter keamanan.",
    });
  }

  return next();
}

function noStoreCache(_req, res, next) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  next();
}

function publicCatalogCache(req, res, next) {
  // Public read endpoints (GET atau POST /query style) boleh di-cache singkat
  const isPublicRead =
    req.method === "GET" ||
    (req.method === "POST" && /\/(query|search|list)$/i.test(req.path));
  if (isPublicRead) {
    res.setHeader("Cache-Control", "public, max-age=15, stale-while-revalidate=30");
  } else {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  }
  next();
}

module.exports = { securityShield, noStoreCache, publicCatalogCache };
