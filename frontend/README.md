# ALDANICELLULER Storefront

Frontend React + Vite untuk ALDANICELLULER Medan Store. Ikuti [panduan proyek utama](../README.md) untuk menjalankan frontend dan backend.

## Pengembangan lokal

```bash
npm install
npm run dev
```

Salin `.env.example` ke `.env`. API pemesanan harus satu domain dengan frontend (`/api`) agar SDK qX dapat melindungi permintaan. Atur `VITE_QX_GATE_URL` dan `VITE_QX_SITE_KEY` setelah tenant qX dibuat. Panel admin tersedia di `/admin`. Untuk upload foto produk melalui Cloudinary, isi `VITE_CLOUDINARY_CLOUD_NAME` dan `VITE_CLOUDINARY_UPLOAD_PRESET`.
