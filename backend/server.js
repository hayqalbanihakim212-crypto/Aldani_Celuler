require("node:dns").setDefaultResultOrder("ipv4first");
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const qxAuditRoutes = require("./src/routes/qxAudit");
const productRoutes = require("./src/routes/products");
const propertyRoutes = require("./src/routes/properties");
const authRoutes = require("./src/routes/auth");
const orderRoutes = require("./src/routes/orders");
const contactRoutes = require("./src/routes/contact");
const reviewRoutes = require("./src/routes/reviews");
const adminRoutes = require("./src/routes/admin");
const bannerRoutes = require("./src/routes/banners");
const pool = require("./src/config/db");
const { sslHint } = require("./src/config/dbSsl");
const { requestLogger } = require("./src/middleware/requestLogger");
const { securityShield, noStoreCache, publicCatalogCache } = require("./src/middleware/securityShield");
const { createCsrfGuard } = require("./src/middleware/csrfGuard");
const { parseCookies, formatErrorMessage } = require("./src/utils/cookieEngine");

const app = express();
const PORT = process.env.PORT || 5000;
app.disable("x-powered-by");
if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}
app.use(
  helmet({
    frameguard: { action: "deny" },
    noSniff: true,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Terlalu banyak permintaan. Coba lagi nanti." },
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Terlalu banyak percobaan masuk. Coba lagi nanti." },
});
const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Terlalu banyak percobaan pemesanan. Coba lagi nanti." },
});
const reviewLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Terlalu banyak percobaan ulasan. Coba lagi nanti." },
});
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

const frontendOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const allowedOrigins = new Set([
  ...frontendOrigins,
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(null, false);
    },
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-QX-Passport", "X-CSRF-Token"],
    credentials: true,
  }),
);

app.use((req, _res, next) => {
  req.cookies = parseCookies(req.headers.cookie);
  next();
});

app.use(
  "/api/internal/qx-audit",
  webhookLimiter,
  express.raw({ type: "application/json", limit: "8kb" }),
  qxAuditRoutes,
);
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));

app.use(requestLogger);
app.use("/api", apiLimiter, securityShield, createCsrfGuard(allowedOrigins));
app.use("/api/auth/login", loginLimiter);
app.use("/api/auth", noStoreCache, authRoutes);
app.use("/api/admin", noStoreCache, adminRoutes);
app.use("/api/orders", noStoreCache, orderLimiter, orderRoutes);
app.use("/api/contact", noStoreCache, orderLimiter, contactRoutes);
app.use("/api/reviews", publicCatalogCache, reviewRoutes);
app.use("/api/properties", publicCatalogCache, propertyRoutes);
app.use("/api/products", publicCatalogCache, productRoutes);
app.use("/api/banners", publicCatalogCache, bannerRoutes);

app.get("/api/health", async (req, res) => {
  try {
    await pool.queryWithRetry("SELECT 1");
    res.json({ status: "OK", database: "connected" });
  } catch (error) {
    console.error("[HEALTH] Database check failed:", formatErrorMessage(error) + sslHint(error));
    res.status(503).json({ status: "ERROR", database: "unreachable" });
  }
});

app.get("/", (req, res) => {
  res.json({ status: "OK", message: "ALDANI CELLULER API aktif", version: "1.0.0" });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Endpoint tidak ditemukan",
  });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error("Error:", formatErrorMessage(err));
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  res.status(status).json({ success: false, message: status === 500 ? "Internal server error" : "Permintaan tidak valid" });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
  });
}

module.exports = app;
