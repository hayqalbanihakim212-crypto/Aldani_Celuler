/**
 * Pengaturan SSL untuk koneksi PostgreSQL (Supabase).
 *
 * - Host lokal (localhost / 127.0.0.1) → tanpa SSL, cocok untuk PostgreSQL di komputer sendiri.
 * - Host lain (Supabase) → SSL aktif dan sertifikat DIVERIFIKASI secara default.
 *
 * Jika koneksi ke Supabase gagal dengan "self-signed certificate in certificate chain",
 * pilih salah satu (urut dari yang paling aman):
 *   1. DATABASE_SSL_CA=<isi sertifikat CA PEM dari Supabase Dashboard → Database → SSL>
 *      (baris baru boleh ditulis sebagai \n)
 *   2. DATABASE_SSL_REJECT_UNAUTHORIZED=false   (terenkripsi, tetapi sertifikat tidak diverifikasi)
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function buildSsl(connectionString = process.env.DATABASE_URL) {
  let host = "";
  try {
    host = new URL(connectionString).hostname;
  } catch {
    // DATABASE_URL kosong/tidak valid: biarkan driver pg yang melaporkan kesalahannya.
  }
  if (process.env.DATABASE_SSL === "disable" || LOCAL_HOSTS.has(host)) return false;

  const ca = process.env.DATABASE_SSL_CA;
  if (ca) return { ca: ca.replace(/\\n/g, "\n"), rejectUnauthorized: true };
  if (process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === "false") return { rejectUnauthorized: false };
  return { rejectUnauthorized: true };
}

function sslHint(error) {
  return /self[- ]signed|unable to verify|certificate/i.test(error?.message || "")
    ? " Petunjuk: lihat komentar di backend/src/config/dbSsl.js (DATABASE_SSL_CA atau DATABASE_SSL_REJECT_UNAUTHORIZED=false)."
    : "";
}

module.exports = { buildSsl, sslHint };
