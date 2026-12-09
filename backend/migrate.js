require("dotenv").config();
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: true } : false,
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
  `CREATE TABLE IF NOT EXISTS documents (
      id               SERIAL PRIMARY KEY,
      doc_type         VARCHAR(50)  NOT NULL,
      pihak1           VARCHAR(255) NOT NULL,
      pihak2           VARCHAR(255) NOT NULL,
      property_address TEXT         NOT NULL,
      nominal          BIGINT       NOT NULL,
      draft_text       TEXT         NOT NULL,
      created_by       INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at       TIMESTAMP NOT NULL DEFAULT NOW()
    );`,
  `CREATE TABLE IF NOT EXISTS client_requests (
      id            SERIAL PRIMARY KEY,
      nama          VARCHAR(255) NOT NULL,
      telepon       VARCHAR(50)  NOT NULL,
      email         VARCHAR(255),
      jenis_request VARCHAR(50)  NOT NULL,
      pesan         TEXT         NOT NULL,
      product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,
      status        VARCHAR(50) NOT NULL DEFAULT 'baru',
      catatan_admin TEXT,
      created_at    TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMP NOT NULL DEFAULT NOW()
    );`,
  `DO $$
   BEGIN
     IF EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'client_requests' AND column_name = 'property_id'
     ) AND NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'client_requests' AND column_name = 'product_id'
     ) THEN
       ALTER TABLE client_requests RENAME COLUMN property_id TO product_id;
     ELSIF EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'client_requests' AND column_name = 'property_id'
     ) AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'client_requests' AND column_name = 'product_id'
     ) THEN
       UPDATE client_requests SET product_id = COALESCE(product_id, property_id);
     END IF;
   END $$;`,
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
  `ALTER TABLE documents ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL;`,
  `ALTER TABLE client_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();`,
  `ALTER TABLE client_requests ADD COLUMN IF NOT EXISTS product_id INTEGER REFERENCES products(id) ON DELETE SET NULL;`,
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
  `CREATE INDEX IF NOT EXISTS idx_requests_status_created ON client_requests(status, created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_requests_product_created ON client_requests(product_id, created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders(status, created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_orders_buyer_identity ON orders(buyer_identity_hash, created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_reviews_status_created ON customer_reviews(status, created_at DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_system_events_category_id ON system_events(category, id DESC);`,
  `CREATE INDEX IF NOT EXISTS idx_system_events_created ON system_events(created_at DESC);`,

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
        password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
      throw new Error("Set ADMIN_USERNAME and ADMIN_PASSWORD (12+ characters, at most 72 bytes) before the first migration.");
    }
    const hash = await bcrypt.hash(password, 12);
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
      const hash = await bcrypt.hash(founderPassword, 12);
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
  console.error("Migrasi gagal:", error.message);
  process.exitCode = 1;
});
