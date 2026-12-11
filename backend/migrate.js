require("node:dns").setDefaultResultOrder("ipv4first");
require("dotenv").config();
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const { buildSsl, sslHint } = require("./src/config/dbSsl");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: buildSsl(),
  max: 1,
  connectionTimeoutMillis: 10000,
});

const statements = [
  // Preserve the existing catalog rows while switching to the phone-store table name.
  `DO $$
   DECLARE properties_kind "char";
   BEGIN
     SELECT relkind INTO properties_kind
       FROM pg_class WHERE oid = to_regclass('properties');
     IF properties_kind IN ('r', 'p') THEN
       IF to_regclass('products') IS NOT NULL THEN
         RAISE EXCEPTION 'Both properties and products tables exist; reconcile them before migrating.';
       END IF;
       ALTER TABLE properties RENAME TO products;
     END IF;
   END $$;`,
  `CREATE TABLE IF NOT EXISTS products (
      id           SERIAL PRIMARY KEY,
      title        VARCHAR(255) NOT NULL,
      price        BIGINT NOT NULL CHECK (price >= 0),
      type         VARCHAR(50)  NOT NULL DEFAULT 'Android',
      status_legal VARCHAR(100) NOT NULL DEFAULT 'Second',
      location     VARCHAR(255) NOT NULL DEFAULT 'Medan',
      description  TEXT,
      contact      VARCHAR(50),
      owner        VARCHAR(150),
      size         VARCHAR(50),
      images       TEXT[] NOT NULL DEFAULT '{}',
      created_at   TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at   TIMESTAMP NOT NULL DEFAULT NOW()
    );`,
  `CREATE TABLE IF NOT EXISTS users (
      id         SERIAL PRIMARY KEY,
      username   VARCHAR(100) UNIQUE NOT NULL,
      password   VARCHAR(255) NOT NULL,
      role       VARCHAR(50) NOT NULL DEFAULT 'system_admin',
      is_active  BOOLEAN NOT NULL DEFAULT TRUE,
      last_login TIMESTAMP,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );`,
  `CREATE TABLE IF NOT EXISTS orders (
      id            BIGSERIAL PRIMARY KEY,
      order_code    VARCHAR(16) UNIQUE NOT NULL,
      product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_title VARCHAR(255) NOT NULL,
      amount        BIGINT NOT NULL CHECK (amount >= 0),
      buyer_identity_hash CHAR(64) NOT NULL,
      status        VARCHAR(24) NOT NULL DEFAULT 'inquiry'
                    CHECK (status IN ('inquiry','contacted','paid','completed','cancelled')),
      created_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
      updated_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at    TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMP NOT NULL DEFAULT NOW()
    );`,
  `CREATE TABLE IF NOT EXISTS customer_reviews (
      id               BIGSERIAL PRIMARY KEY,
      order_id         BIGINT UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      display_name     VARCHAR(60) NOT NULL DEFAULT 'Pembeli terverifikasi',
      rating           SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
      review_text      VARCHAR(700) NOT NULL,
      consent_publish  BOOLEAN NOT NULL CHECK (consent_publish = TRUE),
      status           VARCHAR(16) NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending','approved','rejected')),
      moderated_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
      moderated_at     TIMESTAMP,
      created_at       TIMESTAMP NOT NULL DEFAULT NOW()
    );`,
  `CREATE TABLE IF NOT EXISTS system_events (
      id            BIGSERIAL PRIMARY KEY,
      request_id    VARCHAR(64),
      category      VARCHAR(24) NOT NULL
                    CHECK (category IN ('security','transmission','forensic','diagnostic')),
      severity      VARCHAR(12) NOT NULL DEFAULT 'info'
                    CHECK (severity IN ('info','success','warn','error')),
      event_type    VARCHAR(80) NOT NULL,
      message       VARCHAR(300) NOT NULL,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      metadata      JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at    TIMESTAMP NOT NULL DEFAULT NOW()
    );`,
  `CREATE TABLE IF NOT EXISTS schema_migrations (
      version    INTEGER PRIMARY KEY,
      name       VARCHAR(120) NOT NULL,
      applied_at TIMESTAMP NOT NULL DEFAULT NOW()
    );`,

  // Add columns introduced by the storefront/admin to databases created by the old app.
  `ALTER TABLE products ALTER COLUMN type SET DEFAULT 'Android';`,
  `ALTER TABLE products ALTER COLUMN status_legal SET DEFAULT 'Second';`,
  `ALTER TABLE products ADD COLUMN IF NOT EXISTS images TEXT[] NOT NULL DEFAULT '{}';`,
  `ALTER TABLE products ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(50) NOT NULL DEFAULT 'system_admin';`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login TIMESTAMP;`,
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS product_id INTEGER REFERENCES products(id) ON DELETE SET NULL;`,
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;`,
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL;`,
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_identity_hash CHAR(64);`,
  `ALTER TABLE customer_reviews ADD COLUMN IF NOT EXISTS display_name VARCHAR(60) NOT NULL DEFAULT 'Pembeli terverifikasi';`,
  `ALTER TABLE customer_reviews ADD COLUMN IF NOT EXISTS consent_publish BOOLEAN NOT NULL DEFAULT TRUE;`,
  `ALTER TABLE customer_reviews ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'pending';`,
  `ALTER TABLE customer_reviews ADD COLUMN IF NOT EXISTS moderated_by INTEGER REFERENCES users(id) ON DELETE SET NULL;`,
  `ALTER TABLE customer_reviews ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMP;`,
  `ALTER TABLE system_events ADD COLUMN IF NOT EXISTS request_id VARCHAR(64);`,
  `ALTER TABLE system_events ADD COLUMN IF NOT EXISTS category VARCHAR(24) NOT NULL DEFAULT 'diagnostic';`,
  `ALTER TABLE system_events ADD COLUMN IF NOT EXISTS severity VARCHAR(12) NOT NULL DEFAULT 'info';`,
  `ALTER TABLE system_events ADD COLUMN IF NOT EXISTS event_type VARCHAR(80) NOT NULL DEFAULT 'legacy_event';`,
  `ALTER TABLE system_events ADD COLUMN IF NOT EXISTS message VARCHAR(300) NOT NULL DEFAULT 'Legacy event';`,
  `ALTER TABLE system_events ADD COLUMN IF NOT EXISTS actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;`,
  `ALTER TABLE system_events ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;`,
  `ALTER TABLE system_events ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW();`,

  // Index the real catalogue/filter/order paths; queries remain parameterized in controllers.
  `CREATE INDEX IF NOT EXISTS idx_products_storefront ON products(status_legal, type, price);`,
  `CREATE INDEX IF NOT EXISTS idx_products_created_at ON products(created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_orders_buyer_identity ON orders(buyer_identity_hash, created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_reviews_status_created ON customer_reviews(status, created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_system_events_category_id ON system_events(category, id DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_system_events_created ON system_events(created_at DESC);`,

  `ALTER TABLE users ALTER COLUMN password TYPE TEXT;`,
  `CREATE TABLE IF NOT EXISTS auth_sessions (
     family_id TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     current_refresh_jti TEXT NOT NULL,
     expires_at TIMESTAMPTZ NOT NULL,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   );`,
  `CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions (user_id);`,
  `CREATE INDEX IF NOT EXISTS auth_sessions_expires_idx ON auth_sessions (expires_at);`,
  `CREATE TABLE IF NOT EXISTS token_blacklist (
     jti TEXT PRIMARY KEY,
     user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
     reason TEXT NOT NULL DEFAULT 'revoked',
     expires_at TIMESTAMPTZ NOT NULL,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   );`,
  `CREATE INDEX IF NOT EXISTS token_blacklist_expires_idx ON token_blacklist (expires_at);`,
  `CREATE TABLE IF NOT EXISTS webauthn_credentials (
     id TEXT PRIMARY KEY,
     user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     public_key BYTEA NOT NULL,
     counter BIGINT NOT NULL DEFAULT 0,
     transports TEXT[] NOT NULL DEFAULT '{}',
     device_name TEXT,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     last_used_at TIMESTAMPTZ
   );`,
  `CREATE INDEX IF NOT EXISTS webauthn_credentials_user_idx ON webauthn_credentials (user_id);`,
  `CREATE TABLE IF NOT EXISTS webauthn_challenges (
     id TEXT PRIMARY KEY,
     user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
     username TEXT,
     challenge TEXT NOT NULL,
     kind TEXT NOT NULL CHECK (kind IN ('register', 'login')),
     expires_at TIMESTAMPTZ NOT NULL
   );`,
  `CREATE INDEX IF NOT EXISTS webauthn_challenges_expires_idx ON webauthn_challenges (expires_at);`,

  // Banner iklan storefront (dikelola dari panel Admin Sistem).
  `CREATE TABLE IF NOT EXISTS banners (
     id         SERIAL PRIMARY KEY,
     title      VARCHAR(120) NOT NULL DEFAULT '',
     image_url  TEXT NOT NULL,
     link_url   TEXT NOT NULL DEFAULT '',
     sort_order INTEGER NOT NULL DEFAULT 0,
     is_active  BOOLEAN NOT NULL DEFAULT TRUE,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   );`,
  `CREATE INDEX IF NOT EXISTS idx_banners_active_order ON banners(is_active, sort_order, id);`,

  // Keep older consumers working while the app uses `products` everywhere.
  `CREATE OR REPLACE VIEW properties AS
     SELECT id, title, price, type, status_legal, location, description,
            contact, owner, size, images, created_at, updated_at
     FROM products;`,
  `UPDATE users SET role = 'system_admin' WHERE role = 'admin';`,
  `UPDATE users SET role = 'marketing' WHERE role = 'founder';`,
  `INSERT INTO schema_migrations (version, name)
     VALUES (1, 'products_catalog_and_admin_security')
     ON CONFLICT (version) DO NOTHING;`,
];

async function seedUsers(client) {
  const { rows } = await client.query("SELECT COUNT(*)::int AS count FROM users");
  if (rows[0].count === 0) {
    const username = process.env.ADMIN_USERNAME?.trim();
    const password = process.env.ADMIN_PASSWORD;
    if (!username || username.length > 100 || typeof password !== "string" ||
        password.length < 12 || password.length > 128) {
      throw new Error("Set ADMIN_USERNAME and ADMIN_PASSWORD (12+ characters, at most 72 bytes) before the first migration.");
    }
    const hash = await hashPassword(password);
    await client.query(
      `INSERT INTO users (username, password, role, is_active) VALUES ($1, $2, 'system_admin', TRUE)`,
      [username, hash],
    );
    console.log("Akun Admin Sistem pertama berhasil dibuat.");
  }

  const founderUsername = process.env.FOUNDER_USERNAME?.trim();
  const founderPassword = process.env.FOUNDER_PASSWORD;
  if (founderUsername || founderPassword) {
    if (!founderUsername || founderUsername.length > 100 || typeof founderPassword !== "string" ||
        founderPassword.length < 12 || Buffer.byteLength(founderPassword, "utf8") > 72) {
      throw new Error("Set FOUNDER_USERNAME and FOUNDER_PASSWORD (12+ characters, at most 72 bytes).");
    }
    const existingFounder = await client.query(
      "SELECT role FROM users WHERE username = $1",
      [founderUsername],
    );
    if (existingFounder.rowCount === 0) {
      const hash = await hashPassword(founderPassword);
      await client.query(
        `INSERT INTO users (username, password, role, is_active) VALUES ($1, $2, 'marketing', TRUE)`,
        [founderUsername, hash],
      );
      console.log("Akun Pemasaran berhasil dibuat.");
    } else if (existingFounder.rows[0].role !== "marketing") {
      throw new Error("FOUNDER_USERNAME is already assigned to a different role.");
    }
  }
}

async function run() {
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    for (const statement of statements) await client.query(statement);
    await seedUsers(client);
    await client.query("COMMIT");
    console.log("Migrasi database selesai.");
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client?.release();
    await pool.end();
  }
}

run().catch((error) => {
  const parts = Array.isArray(error.errors) && error.errors.length ? error.errors : [error];
  console.error("Migrasi gagal:", (error.message || "(tanpa pesan)") + sslHint(error));
  for (const e of parts) {
    console.error("  - kode:", e.code || "-", "| alamat:", e.address || "-", "| port:", e.port || "-", "|", e.message || "");
  }
  if (!process.env.DATABASE_URL) console.error("  DATABASE_URL kosong. Pastikan file backend/.env ada dan terbaca.");
  process.exitCode = 1;
});