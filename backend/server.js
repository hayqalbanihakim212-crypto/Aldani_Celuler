const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const qxAuditRoutes = require("./src/routes/qxAudit");
require("dotenv").config();

const productRoutes = require("./src/routes/products");
const propertyRoutes = require("./src/routes/properties");
const authRoutes = require("./src/routes/auth");
const orderRoutes = require("./src/routes/orders");
const reviewRoutes = require("./src/routes/reviews");
const adminRoutes = require("./src/routes/admin");
const pool = require("./src/config/db");
const { sslHint } = require("./src/config/dbSsl");
const { requestLogger } = require("./src/middleware/requestLogger");

const app = express();
const PORT = process.env.PORT || 5000;
app.disable("x-powered-by");
app.use(helmet());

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

// FRONTEND_URL boleh berisi beberapa origin dipisah koma, mis. domain sendiri dan *.vercel.app.
const frontendOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);
app.use(
  cors({
    origin: [
      ...frontendOrigins,
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:5174",
      "http://127.0.0.1:5174",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
    ],
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-QX-Passport"],
    credentials: true,
  }),
);

app.use(
  "/api/internal/qx-audit",
  webhookLimiter,
  express.raw({ type: "application/json", limit: "8kb" }),
  qxAuditRoutes,
);
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));

app.use(requestLogger);
app.use("/api", apiLimiter);
app.use("/api/auth/login", loginLimiter);
app.use("/api/orders", orderLimiter, orderRoutes);
app.use("/api/reviews", reviewLimiter, reviewRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/properties", propertyRoutes);
app.use("/api/products", productRoutes);
app.use("/api/auth", authRoutes);

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "OK", database: "connected" });
  } catch (error) {
    console.error("[HEALTH] Database check failed:", error.message + sslHint(error));
    res.status(503).json({ status: "ERROR", database: "unreachable" });
  }
});

app.get("/", (req, res) => {
  res.json({ status: "OK", message: "ALDANICELLULER API aktif", version: "1.0.0" });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Endpoint tidak ditemukan",
  });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  console.error("Error:", err.message);
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  res.status(status).json({ success: false, message: status === 500 ? "Internal server error" : "Permintaan tidak valid" });
});
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
  });
}

module.exports = app;
