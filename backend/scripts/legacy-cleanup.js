/**
 * Membersihkan sisa data Agent_Properties setelah migrasi ke ALDANICELLULER.
 *
 *   npm run cleanup:legacy                         → HANYA melaporkan (dry-run, tidak mengubah apa pun)
 *   npm run cleanup:legacy -- --apply              → hapus baris properti lama (rumah/tanah, dll.)
 *   npm run cleanup:legacy -- --apply --drop-legacy-tables
 *                                                  → ...dan hapus tabel client_requests & documents
 *
 * Yang dianggap "lama": baris `products` yang kategorinya BUKAN Android/iPhone/Tablet/Aksesori
 * atau kondisinya BUKAN 'Second'. Baris itu tidak tampil di toko dan tidak bisa dihapus dari panel admin.
 * Pesanan (orders) tidak ikut terhapus; kolom product_id-nya otomatis menjadi NULL.
 *
 * PENTING: buat backup database dulu sebelum memakai --apply.
 */
require("dotenv").config();
const { Pool } = require("pg");
const { buildSsl, sslHint } = require("../src/config/dbSsl");

const CATEGORIES = ["Android", "iPhone", "Tablet", "Aksesori"];
const apply = process.argv.includes("--apply");
const dropTables = process.argv.includes("--drop-legacy-tables");

if (dropTables && !apply) {
  console.error("--drop-legacy-tables hanya berlaku bersama --apply.");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: buildSsl(), max: 1, connectionTimeoutMillis: 10000 });

async function tableCount(client, table) {
  const exists = await client.query("SELECT to_regclass($1) AS oid", [table]);
  if (!exists.rows[0].oid) return null;
  const { rows } = await client.query(`SELECT COUNT(*)::int AS n FROM ${table}`);
  return rows[0].n;
}

async function run() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const legacy = await client.query(
      `SELECT id, title, type, status_legal FROM products
       WHERE NOT (type = ANY($1) AND status_legal = 'Second') ORDER BY id`,
      [CATEGORIES],
    );
    const kept = await client.query(
      `SELECT COUNT(*)::int AS n FROM products WHERE type = ANY($1) AND status_legal = 'Second'`,
      [CATEGORIES],
    );
    const requests = await tableCount(client, "client_requests");
    const documents = await tableCount(client, "documents");

    console.log(`Produk HP yang AKAN DIPERTAHANKAN : ${kept.rows[0].n}`);
    console.log(`Baris properti lama                : ${legacy.rowCount}`);
    legacy.rows.slice(0, 20).forEach((r) => console.log(`   #${r.id}  ${r.title}  [${r.type} / ${r.status_legal}]`));
    if (legacy.rowCount > 20) console.log(`   ... dan ${legacy.rowCount - 20} lainnya`);
    console.log(`Tabel client_requests              : ${requests === null ? "tidak ada" : `${requests} baris`}`);
    console.log(`Tabel documents                    : ${documents === null ? "tidak ada" : `${documents} baris`}`);

    if (!apply) {
      await client.query("ROLLBACK");
      console.log("\nDry-run selesai: tidak ada yang diubah. Tambahkan --apply untuk menghapus.");
      return;
    }

    if (legacy.rowCount) {
      await client.query("DELETE FROM products WHERE NOT (type = ANY($1) AND status_legal = 'Second')", [CATEGORIES]);
    }
    if (dropTables) {
      await client.query("DROP TABLE IF EXISTS client_requests");
      await client.query("DROP TABLE IF EXISTS documents");
    }
    await client.query("COMMIT");
    console.log(`\nSelesai: ${legacy.rowCount} baris properti dihapus${dropTables ? "; tabel lama dihapus" : ""}.`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((error) => {
  console.error("Pembersihan gagal:", error.message + sslHint(error));
  process.exitCode = 1;
});
