require("node:dns").setDefaultResultOrder("ipv4first");
const { Pool } = require("pg");
require("dotenv").config();
const { buildSsl } = require("./dbSsl");

const serverless = process.env.VERCEL === "1" || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: buildSsl(),
  max: serverless ? 2 : 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on("error", (err) => {
  console.error("[DB] Unexpected error on idle client:", err?.message || err?.code || "pool error");
});

const TRANSIENT_CODES = new Set([
  "EHOSTUNREACH",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "57P01",
]);

function isTransientDbError(err) {
  if (!err) return false;
  if (TRANSIENT_CODES.has(err.code)) return true;
  if (Array.isArray(err.errors)) {
    return err.errors.some((inner) => TRANSIENT_CODES.has(inner?.code));
  }
  return false;
}

async function queryWithRetry(text, params, retries = 2) {
  let attempt = 0;
  while (true) {
    try {
      return await pool.query(text, params);
    } catch (err) {
      if (attempt >= retries || !isTransientDbError(err)) throw err;
      const delayMs = 150 * Math.pow(2, attempt);
      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

pool.queryWithRetry = queryWithRetry;

module.exports = pool;
