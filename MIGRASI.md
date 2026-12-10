# Panduan migrasi: Agent_Properties → ALDANICELLULER

Urutan yang aman: **backup → timpa file → GitHub → Supabase (migrasi) → Vercel → verifikasi**.
Database dimigrasi *sebelum* kode baru live, karena migrasi membuat view `properties`
sehingga situs lama tetap berjalan selama peralihan (tanpa downtime).

---

## 1. Menimpa folder lama `Aldani_Celuler`

ZIP hasil kerja berisi semua file proyek **tanpa** `.git`, `node_modules`, `dist`, dan `.env`.
Jadi riwayat Git dan file `.env` Anda tidak tertimpa.

1. **Backup dulu**: salin folder lama ke tempat lain (atau `git commit` semua perubahan lama).
2. Buat cabang agar mudah dibatalkan:
   ```bash
   cd Aldani_Celuler
   git checkout -b rebrand-aldanicelluler
   ```
3. Ekstrak ZIP ke folder sementara, lalu salin **isinya** menimpa folder lama.

   macOS / Linux:
   ```bash
   rsync -av --exclude '.git' --exclude 'node_modules' --exclude '.env' \
         /lokasi/ekstrak/Aldani_Celuler/ ./
   ```
   Windows (PowerShell):
   ```powershell
   robocopy "C:\lokasi\ekstrak\Aldani_Celuler" "C:\lokasi\Aldani_Celuler" /E /XD .git node_modules /XF .env
   ```
   Menyalin hanya **menimpa dan menambah**; file yang sengaja dihapus tidak ikut hilang.
4. **Hapus file yang sudah dibuang** (peninggalan modul properti, tidak dipakai lagi):
   ```text
   backend/src/controllers/documentController.js
   backend/src/controllers/requestController.js
   backend/src/routes/documents.js
   backend/src/routes/requests.js
   frontend/public/sitemap.xml            (kini dibuat otomatis saat build)
   frontend/src/components/PropertyCard.jsx   (diganti ProductCard.jsx)
   frontend/src/hooks/useShare.js
   frontend/src/pages/DetailProperty.jsx
   frontend/src/pages/DraftLegal.jsx
   frontend/src/pages/HubungiAgen.jsx
   frontend/src/pages/TambahListing.jsx
   frontend/src/pages/admin/AdminDocuments.jsx
   frontend/src/pages/admin/AdminRequests.jsx
   frontend/src/services/whatsapp.js
   ```
5. Pasang ulang dependensi (frontend berubah: `gh-pages` dibuang) lalu cek hasilnya:
   ```bash
   cd frontend && npm install && npm run lint && npm run build && cd ..
   cd backend  && npm install && cd ..
   git status          # tinjau semua perubahan sebelum commit
   ```
6. **Perbaiki `.env` lokal Anda**: nilai yang mengandung `#` atau `$` harus diberi tanda kutip ganda,
   mis. `ADMIN_PASSWORD="abc#123..."`. Tanpa kutip, tanda `#` dianggap komentar sehingga password
   terpotong dan `npm run migrate` gagal dengan "password 12+ karakter". Contoh lengkap ada di
   `backend/.env.example`.

## 2. GitHub: ganti nama repositori

1. Repo `Agent_Properties` → **Settings → General → Repository name** → `Aldani_Celuler` → Rename.
   Tautan lama otomatis dialihkan oleh GitHub.
2. Perbarui remote lokal:
   ```bash
   git remote set-url origin https://github.com/<akun-anda>/Aldani_Celuler
   git remote -v
   ```
3. Commit dan push:
   ```bash
   git add -A
   git commit -m "Rebrand: Agent_Properties menjadi ALDANICELLULER Medan Store"
   git push -u origin rebrand-aldanicelluler
   ```
   Buka Pull Request, tinjau diff, lalu merge ke `main` **setelah langkah 3 (Supabase) selesai**,
   karena push ke `main` memicu deploy Vercel.
4. Opsional: ubah deskripsi repo dan topics di halaman utama repo.

## 3. Supabase: backup, migrasi, pembersihan

Nama project Supabase boleh diganti di **Project Settings → General → Project name**. Ini hanya label:
`project ref`, URL, dan connection string **tidak berubah**, jadi tidak perlu mengubah kode.

1. **Backup**: Dashboard → Database → Backups (jika tersedia di paket Anda), atau dari komputer:
   ```bash
   pg_dump "<connection string session pooler / direct>" -Fc -f backup-sebelum-migrasi.dump
   ```
2. **Migrasi** (aman diulang; satu transaksi, otomatis rollback bila gagal). Di `backend/.env` isi
   `DATABASE_URL`, `JWT_SECRET`, lalu:
   ```bash
   cd backend
   npm run migrate
   ```
   Yang terjadi: tabel `properties` diganti nama menjadi `products` **dengan seluruh barisnya**,
   dibuat tabel `orders`, `customer_reviews`, `system_events`, role admin lama diubah menjadi
   `system_admin`, dan dibuat view `properties` agar situs lama tetap jalan. Password admin lama tetap berlaku.
   Untuk membuat akun pemasaran (Bang Manik) isi `FOUNDER_USERNAME` dan `FOUNDER_PASSWORD` sebelum menjalankan.
   Jika migrasi lewat *Transaction pooler* (port 6543) bermasalah, jalankan lewat *Session pooler* atau koneksi direct (port 5432).
3. **Bersihkan sisa data properti** (rumah/tanah lama tidak tampil di toko dan tidak bisa dihapus dari panel):
   ```bash
   npm run cleanup:legacy                                   # hanya melaporkan
   npm run cleanup:legacy -- --apply                        # hapus baris properti lama
   npm run cleanup:legacy -- --apply --drop-legacy-tables   # + hapus tabel client_requests & documents
   ```
   Jalankan laporan dulu, cocokkan jumlah "produk HP yang dipertahankan" dengan yang Anda harapkan.

## 4. Vercel: nama, variabel lingkungan, deploy

1. **Root Directory**: Project → Settings → General. Konfigurasi `vercel.json` di akar repo menayangkan
   frontend dan backend dalam **satu proyek** (`/api` → backend). Root Directory harus `./` (akar repo).
   Jika Anda punya dua proyek terpisah (frontend dan backend), `VITE_API_URL` di frontend harus berisi
   URL penuh backend (mis. `https://api-anda.vercel.app/api`) dan `FRONTEND_URL` di backend berisi URL frontend.
2. **Ganti nama**: Settings → General → Project Name → `aldanicelluler`. Domain bawaan `*.vercel.app`
   mengikuti nama proyek, jadi tautan lama bisa berhenti bekerja. Untuk alamat yang stabil, tambahkan domain
   sendiri di Settings → Domains.
3. **Environment Variables** (Production, dan Preview bila dipakai):

   | Variabel | Nilai |
   | --- | --- |
   | `DATABASE_URL` | Connection string Supabase (Transaction pooler) |
   | `JWT_SECRET` | Nilai acak baru: `openssl rand -base64 48` |
   | `FRONTEND_URL` | Domain situs; boleh beberapa, dipisah koma |
   | `STORE_WHATSAPP_NUMBER` | Nomor WhatsApp toko, format `62…` |
   | `QX_*` | Hanya setelah layanan qX aktif (tanpa itu tombol **Pesan Sekarang** ditolak) |
   | `VITE_QX_GATE_URL`, `VITE_QX_SITE_KEY` | Alamat dan site key publik qX |
   | `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET` | Upload foto produk |
   | `SITE_URL` (opsional) | Domain sendiri untuk sitemap/canonical; kosong = domain produksi Vercel |

   Variabel `VITE_*` dan `SITE_URL` dibaca saat **build**, jadi ubah lalu **Redeploy**.
4. Merge PR ke `main` (atau Redeploy) dan tunggu build selesai.
5. **Google Search Console**: domain baru perlu properti dan file verifikasi baru. Ganti
   `frontend/public/google63a9722a27d08884.html` dengan file dari Search Console, lalu kirim ulang sitemap.

## 5. Verifikasi setelah deploy

- `https://<domain>/api/health` → `{"status":"OK","database":"connected"}`
- Beranda menampilkan katalog HP, filter harga bekerja.
- `/admin` bisa login (semua admin harus login ulang; itu normal karena penerbit token JWT berganti).
- Tambah satu produk, pastikan muncul di beranda.

## 6. Jika ada masalah

| Gejala | Penyebab dan solusi |
| --- | --- |
| `/api/health` 503, log: `self-signed certificate in certificate chain` | Sertifikat Supabase tidak ada di daftar CA Node. Isi `DATABASE_SSL_CA` (PEM dari Supabase → Database → SSL), atau sementara `DATABASE_SSL_REJECT_UNAUTHORIZED=false` |
| `npm run migrate`: "Set ADMIN_USERNAME and ADMIN_PASSWORD…" padahal sudah diisi | Password di `.env` mengandung `#`/`$` tanpa kutip → beri tanda kutip ganda |
| "Both properties and products tables exist" | Ada dua tabel; cek isi keduanya, gabungkan manual, lalu ulangi migrasi |
| Tombol Pesan Sekarang: "Verifikasi keamanan pesanan belum dikonfigurasi" | Layanan qX belum diisi (`QX_*` dan `VITE_QX_*`); ini sengaja fail-closed |
| Browser memblokir request (CORS) | `FRONTEND_URL` belum berisi domain situs persis (tanpa garis miring akhir) |
| Halaman kosong setelah ganti env `VITE_*` | Belum Redeploy; variabel build-time |

## 7. Keputusan yang perlu Anda review

- **Endpoint `/api/requests` dan `/api/documents` dihapus** (formulir klien dan draf sewa/PPJB properti; tidak ada UI-nya lagi dan `POST /api/requests` adalah endpoint tulis publik tanpa fungsi). Tabel di database tidak disentuh kecuali Anda menjalankan `cleanup:legacy`.
- **`/api/properties` dipertahankan** sebagai alias, sesuai README sebelumnya; hapus setelah tidak ada klien lama.
- **SSL database**: tetap verifikasi sertifikat secara default (pilihan kode sebelumnya), dengan dua jalan keluar yang terdokumentasi. Versi Agent_Properties dulu memakai `rejectUnauthorized: false`.
- **Nama kolom database tidak diubah** (`status_legal` = kondisi, `owner` = garansi, `size` = varian) agar data lama aman. Untuk mengganti nama kolom diperlukan migrasi data terpisah.
- **ESLint**: aturan `react-hooks/set-state-in-effect` diturunkan jadi peringatan (8 titik pola "ambil data saat tampil"), agar lint hijau tanpa merombak alur data.
- **Kredensial**: file `.env` asli ikut terunggah ke percakapan ini. Sebagai kehati-hatian, ganti password database Supabase, `JWT_SECRET`, dan password admin/marketing, lalu perbarui di Vercel.
