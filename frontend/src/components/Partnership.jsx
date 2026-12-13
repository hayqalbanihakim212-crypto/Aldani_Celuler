import "./Partnership.css";

export default function Partnership({ admin = false }) {
  return (
    <section className={`partnership${admin ? " partnership-admin" : ""}`} id="mitra">
      <h2>{admin ? "Kelola Kemitraan" : "Mitra ALDANI CELLULER"}</h2>
      <p>
        {admin
          ? "Daftar mitra dan pengajuan akan tersedia setelah fitur ini diaktifkan."
          : "Program kemitraan untuk Anda yang ingin bekerja sama dengan toko kami."}
      </p>
      <div className="partnership-actions">
        <button type="button" disabled>{admin ? "Daftar Mitra" : "Lihat Mitra"}</button>
        <button type="button" disabled>{admin ? "Tinjau Pengajuan" : "Ajukan Kemitraan"}</button>
      </div>
      <small>Belum aktif. Menunggu hasil diskusi sebelum diaktifkan.</small>
    </section>
  );
}
