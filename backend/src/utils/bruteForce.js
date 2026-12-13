const crypto = require("node:crypto");
const pool = require("../config/db");

const WINDOW_MS = 15 * 60 * 1000;
const memory = new Map();
let ready;

const table = () => (ready ||= pool.query(
  "CREATE TABLE IF NOT EXISTS login_lockouts (key TEXT PRIMARY KEY, count INT NOT NULL, first_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
).catch((error) => { ready = undefined; throw error; }));

// [kunci, batas]: akun+IP 5x, akun 30x, IP 20x dalam 15 menit
function keys(req) {
  const ip = req.ip || "unknown";
  const user = String(req.body?.username || "").trim().toLowerCase().slice(0, 100);
  const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");
  return [[hash(`pair:${user}|${ip}`), 5], [hash(`user:${user}`), 30], [hash(`ip:${ip}`), 20]];
}

const fromMemory = (key) => {
  const entry = memory.get(key);
  return entry && Date.now() - entry.at < WINDOW_MS ? entry : { count: 0, at: Date.now() };
};

async function isLocked(req) {
  const list = keys(req);
  if (list.some(([key, max]) => fromMemory(key).count >= max)) return true;
  try {
    await table();
    const { rows } = await pool.query(
      "SELECT key, count FROM login_lockouts WHERE key = ANY($1) AND first_at > NOW() - INTERVAL '15 minutes'",
      [list.map(([key]) => key)],
    );
    return rows.some((row) => row.count >= list.find(([key]) => key === row.key)[1]);
  } catch (error) {
    console.error("[BRUTEFORCE] memakai memori:", error.message);
    return false;
  }
}

async function fail(req) {
  for (const [key] of keys(req)) {
    const entry = fromMemory(key);
    memory.set(key, { count: entry.count + 1, at: entry.at });
    try {
      await table();
      await pool.query(
        `INSERT INTO login_lockouts AS l (key, count) VALUES ($1, 1)
         ON CONFLICT (key) DO UPDATE SET
           count = CASE WHEN l.first_at < NOW() - INTERVAL '15 minutes' THEN 1 ELSE l.count + 1 END,
           first_at = CASE WHEN l.first_at < NOW() - INTERVAL '15 minutes' THEN NOW() ELSE l.first_at END`,
        [key],
      );
    } catch (error) {
      console.error("[BRUTEFORCE] gagal simpan:", error.message);
    }
  }
}

// Hitungan per IP sengaja tidak dihapus saat login berhasil.
async function clear(req) {
  const list = keys(req).slice(0, 2).map(([key]) => key);
  list.forEach((key) => memory.delete(key));
  try {
    await pool.query("DELETE FROM login_lockouts WHERE key = ANY($1)", [list]);
  } catch (error) {
    console.error("[BRUTEFORCE] gagal hapus:", error.message);
  }
}

module.exports = { isLocked, fail, clear };
