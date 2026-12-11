# ALDANICELLULER API

Express API untuk katalog produk, autentikasi panel admin, dan data operasional toko.

## Komponen

```text
server.js                    Registrasi middleware dan route API
migrate.js                   Pembuatan/perubahan skema PostgreSQL
src/config/db.js             Koneksi database
src/routes/products.js        Route katalog utama: /api/products
src/routes/properties.js      Alias endpoint lama: /api/properties (boleh dihapus setelah semua klien lama hilang)
src/controllers/productController.js  Query katalog dan operasi CRUD
src/middleware/               Autentikasi serta validasi input
```

Skema katalog memakai tabel PostgreSQL `products`. Migrasi mengganti nama tabel lama `properties` menjadi `products` tanpa menyalin atau menghapus data, lalu membuat view `properties` yang dapat ditulis untuk kompatibilitas endpoint lama. Kolom katalog memuat nama produk, harga, kategori, kondisi, garansi/kelengkapan, varian, dan foto. Katalog hanya menampilkan produk berkondisi `Second`; kategori admin adalah Android, iPhone, Tablet, dan Aksesori.

## Konfigurasi

Buat `backend/.env` dari `backend/.env.example`, lalu isi database, secret JWT, dan kredensial admin pertama. Untuk deployment serverless Vercel, gunakan connection string PostgreSQL Supabase dari Dashboard → Connect → Transaction pooler sebagai `DATABASE_URL`. URL tersebut berisi password database; jangan taruh nilainya di Git atau di frontend.

```env
DATABASE_URL=postgresql://user:password@localhost:5432/aldanicelluler
JWT_SECRET=secret_acak_minimal_32_byte
FRONTEND_URL=http://localhost:5173
ADMIN_USERNAME=admin-toko
ADMIN_PASSWORD=isi_password_acak_minimal_12_karakter
PORT=5000
```

`ADMIN_USERNAME` dan `ADMIN_PASSWORD` hanya diperlukan saat migrasi pertama membuat admin. Untuk produksi, atur `NODE_ENV=production`; koneksi PostgreSQL memakai verifikasi sertifikat TLS. API memakai Helmet, pembatasan request, dan query parameterized.

Panel memisahkan peran `system_admin` dan `marketing`. Untuk membuat akun Bang Manik, isi `FOUNDER_USERNAME` dan `FOUNDER_PASSWORD` (minimal 12 karakter) sebelum menjalankan migrasi. Akun pemasaran hanya mendapat dashboard penjualan dan moderasi ulasan; pengelolaan produk serta log keamanan tetap khusus admin sistem. Simpan semua nilai rahasia hanya di `.env`, jangan di Git.

Pemesanan dan ulasan memerlukan paspor qX untuk WAF, CAPTCHA, dan `2fa_verified` dari identitas pembeli. Atur tenant dengan `require2fa:true`, provision akun pembeli lewat admin qX, dan isi `QX_SITE_KEY`, `QX_PINNED_PUBLIC_KEY_B64`, `QX_EXPECTED_ORIGIN`, serta rahasia acak stabil `QX_IDENTITY_HMAC_SECRET`. Backend mengambil harga terbaru dari PostgreSQL sebelum membentuk tautan WhatsApp; ulasan hanya diterima dari identitas qX yang sama dengan pesanan selesai. Tanpa konfigurasi valid, endpoint menolak permintaan. Batas laju bawaan disimpan per proses; beberapa replika memerlukan rate limiter terdistribusi.

Migrasi mengganti nama tabel lama `properties` menjadi `products` di dalam satu transaksi, mempertahankan data dan membuat view kompatibilitas `properties`. Jalankan migrasi sekali terhadap database target sebelum deploy kode API baru; jangan memasukkan `npm run migrate` ke proses build Vercel.

Jalankan:

```bash
npm install
npm run migrate
npm run dev
```

## Deploy Vercel

`vercel.json` di root melayani frontend statis dan meneruskan `/api/*` ke `backend/server.js`. Atur environment backend pada project Vercel: `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL` (origin produksi persis), `STORE_WHATSAPP_NUMBER`, `QX_SITE_KEY`, `QX_PINNED_PUBLIC_KEY_B64`, `QX_EXPECTED_ORIGIN`, `QX_IDENTITY_HMAC_SECRET`, dan `QX_HEALTH_URL`. Untuk audit qX, isi `QX_AUDIT_WEBHOOK_URL` dengan `https://<domain-produksi>/api/internal/qx-audit` serta secret HMAC yang sama di kedua layanan. Environment build frontend: `VITE_API_URL=/api`, `VITE_QX_GATE_URL` (origin qX terpisah), `VITE_QX_SITE_KEY`, serta `VITE_CLOUDINARY_CLOUD_NAME` dan `VITE_CLOUDINARY_UPLOAD_PRESET` bila upload foto melalui Cloudinary diaktifkan. Gunakan unsigned upload preset yang dibatasi pada folder dan tipe file gambar; jangan pernah memasukkan Cloudinary API secret ke variabel `VITE_*`. Tambahkan environment backend dan frontend di Project Settings → Environment Variables untuk Production, Preview, dan Development sesuai kebutuhan, lalu buat deployment baru agar perubahan berlaku.

Jalankan `npm run migrate` satu kali dari folder `backend` dengan `DATABASE_URL` target dan `ADMIN_USERNAME`/`ADMIN_PASSWORD` tersedia. Migrasi tidak dijalankan otomatis saat build/deploy. Setelah itu deploy `main`; jika Vercel terhubung ke GitHub, push ke branch tersebut memulai deployment. Backend qX harus berada di layanan terpisah yang mendukung Node, core Rust, dan penyimpanan persisten.

## Pemeriksaan dan pembersihan

- `GET /api/health` memeriksa koneksi database (`200` bila tersambung, `503` bila tidak). Pakai ini setelah deploy.
- Jika koneksi ke Supabase gagal dengan `self-signed certificate in certificate chain`, lihat `src/config/dbSsl.js` (`DATABASE_SSL_CA` atau `DATABASE_SSL_REJECT_UNAUTHORIZED=false`).
- `npm run cleanup:legacy` melaporkan baris properti lama (rumah/tanah) dan tabel `client_requests`/`documents`. Tambahkan `-- --apply` untuk menghapus baris lama dan `-- --apply --drop-legacy-tables` untuk ikut menghapus tabel lama. Backup database sebelum memakai `--apply`.
