# ALDANI CELLULER · Medan Store

Website katalog HP second dengan slogan **“Smartphone Murah, Belanja Lebih Mudah.”** Pengunjung memilih rentang harga dan memesan lewat WhatsApp toko.

## Struktur proyek

```text
frontend/                 React + Vite: storefront dan panel admin
  src/config/store.js      Nama toko, slogan, dan kontak utama
  src/Storefront.css       Gaya biru minimalis dengan aksen geometris ringan
backend/                  Express API, PostgreSQL, autentikasi admin
Backend_Security/          Layanan qX security gate mandiri
```

Backend katalog dan layanan qX berjalan sebagai dua proses, dengan integrasi pemesanan yang tersambung. Setiap klik **Pesan Sekarang** menjalankan CAPTCHA qX; backend toko memverifikasi paspor, membaca ulang harga dari database, lalu mengirim pembeli ke WhatsApp. Jika qX belum dikonfigurasi, pemesanan ditolak. Site key bersifat publik; jangan pernah taruh admin key, kode pengguna, atau kunci privat di browser.

## Menjalankan lokal

Contoh konfigurasi berada di `backend/.env.example`, `frontend/.env.example`, dan `Backend_Security/.env.example`. Buat file `.env` lokal terpisah untuk tiap layanan dan isi nilai asli sendiri; file `.env` diabaikan Git. Jangan mengganti contoh dengan kredensial atau mengunggah file `.env`.

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
cp Backend_Security/.env.example Backend_Security/.env
```

Untuk Supabase, ambil PostgreSQL connection string dari Dashboard → Connect → Transaction pooler untuk backend Vercel. Simpan string itu sebagai `DATABASE_URL`; jangan gunakan anon key atau service-role key sebagai pengganti URL database. Untuk development, isi URL database yang dapat dijangkau dari komputer lokal.

Backend memerlukan PostgreSQL dan file `backend/.env` dengan `DATABASE_URL`, `JWT_SECRET`, dan `FRONTEND_URL`. `ADMIN_USERNAME` serta `ADMIN_PASSWORD` minimal 12 karakter dan hanya dipakai ketika database belum memiliki akun admin.

Panel `/admin` memiliki dua peran terpisah: `system_admin` untuk pengelolaan sistem dan produk, serta `marketing` untuk dashboard penjualan dan moderasi ulasan. Isi `FOUNDER_USERNAME` dan `FOUNDER_PASSWORD` di `backend/.env` untuk membuat akun pemasaran Bang Manik saat migrasi. Jangan menaruh kredensial nyata di `.env.example` atau mengunggah file `.env` ke Git.

```bash
cd backend
npm install
npm run migrate
npm run dev
```

API memakai jalur satu domain `/api`; server Vite meneruskannya ke `localhost:5000`. Produksi perlu reverse proxy yang meneruskan `/api` ke backend toko dan `/api/gate` serta `/sdk` ke qX. Untuk upload gambar lewat panel admin, isi juga `VITE_CLOUDINARY_CLOUD_NAME` dan `VITE_CLOUDINARY_UPLOAD_PRESET`.

Untuk mengaktifkan pemesanan dan ulasan, jalankan qX di host layanan yang mendukung API Node dan core Rust, lalu provision tenant dengan `botChallenge:true`, `alwaysChallenge:true`, dan `require2fa:true`. Setiap pembeli harus memiliki identitas qX yang diprovisikan melalui endpoint admin loopback; qX menandatangani subjek identitas pada paspor. Backend mewajibkan bukti `2fa_verified` dan mengikat ulasan ke identitas pesanan melalui HMAC. Salin site key publik ke `frontend/.env` serta `backend/.env`, pin `public_key_b64` ke `QX_PINNED_PUBLIC_KEY_B64`, dan buat `QX_IDENTITY_HMAC_SECRET` acak yang sama stabilnya selama pemakaian database. Atur `QX_EXPECTED_ORIGIN` sama dengan domain frontend. Untuk log qX di panel realtime, aktifkan webhook HMAC. Vercel tidak menjalankan core Rust dan penyimpanan berkas qX sebagai satu proses; tempatkan layanan qX secara terpisah lalu arahkan `VITE_QX_GATE_URL` ke origin itu. Panduan rinci berada di [Backend_Security/README.md](Backend_Security/README.md).

## Login admin

Buka `/admin`. Akun Admin Sistem dibuat pada migrasi pertama memakai `ADMIN_USERNAME` dan `ADMIN_PASSWORD`; akun Bang Manik dibuat memakai `FOUNDER_USERNAME` dan `FOUNDER_PASSWORD`. Jika database sudah memiliki akun admin lama, migrasi mengubah perannya menjadi `system_admin` dan password lama tetap dipakai. Migrasi tidak membuat atau menampilkan password default.

## Pengelolaan katalog

Masuk melalui `/admin`, lalu tambah HP second dengan kategori Android, iPhone, Tablet, atau Aksesori. Toko dapat mengubah data dan gambar katalog melalui panel yang sama. Endpoint baru tersedia pada `/api/products`; `/api/properties` dipertahankan sebagai alias kompatibilitas. Katalog publik hanya menampilkan produk berkondisi second.

Nomor kontak toko berada di `frontend/src/config/store.js` dan `STORE_WHATSAPP_NUMBER` backend. Katalog mengambil 12 produk per halaman saat pengguna menggulir; gambar juga memakai lazy loading browser. Filter harga tersedia di bawah Rp500 ribu, di bawah Rp1 juta, dan di atas Rp1 juta.

## Perintah penting

| Lokasi | Perintah | Fungsi |
| --- | --- | --- |
| `backend` | `npm run migrate` | Membuat/menyesuaikan skema database (aman diulang; mengubah tabel lama `properties` menjadi `products`) |
| `backend` | `npm run cleanup:legacy` | Dry-run: melaporkan sisa data Agent_Properties. Tambahkan `-- --apply` untuk menghapus (backup dulu) |
| `backend` | `npm run dev` | API lokal di `localhost:5000`; cek `GET /api/health` |
| `frontend` | `npm run dev` / `npm run build` / `npm run lint` | Pengembangan, build produksi, pemeriksaan kode |

Catatan: nilai `.env` yang mengandung `#` atau `$` harus diberi tanda kutip ganda, kalau tidak password terpotong. Endpoint lama `/api/requests` dan `/api/documents` (formulir klien dan draf dokumen properti) sudah dihapus; tabelnya tidak disentuh sampai Anda menjalankan `cleanup:legacy`.

## Deploy dan migrasi dari Agent_Properties

Langkah lengkap mengganti nama GitHub, Vercel, dan Supabase ada di [MIGRASI.md](MIGRASI.md). Untuk sitemap, robots.txt, dan tag SEO, isi `SITE_URL` (opsional) saat build; di Vercel otomatis memakai domain produksi proyek.
