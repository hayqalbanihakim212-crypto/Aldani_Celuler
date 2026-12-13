import { useCallback, useEffect, useState } from "react";
import FormGroup from "../../components/FormGroup";
import {
  createBanner,
  deleteBanner,
  getAdminBanners,
  updateBanner,
} from "../../services/api";

const CLOUDINARY_CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
const MAX_FILE_MB = 5;

/* Halaman Admin Sistem: kelola banner iklan yang tampil di slider storefront. */
export default function AdminBanners() {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getAdminBanners();
      setBanners(res.data || []);
    } catch (err) {
      setError(err.message || "Banner belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setNotice("");
    if (!file.type.startsWith("image/"))
      return setError("File harus berupa gambar.");
    if (file.size > MAX_FILE_MB * 1024 * 1024)
      return setError(`Ukuran gambar maksimal ${MAX_FILE_MB} MB.`);
    if (!CLOUDINARY_CLOUD || !UPLOAD_PRESET)
      return setError("Cloudinary belum dikonfigurasi di frontend/.env.");

    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("upload_preset", UPLOAD_PRESET);
      form.append("folder", "aldanicelluler/banners");
      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`,
        { method: "POST", body: form },
      );
      const data = await res.json();
      if (!data.secure_url)
        throw new Error(data.error?.message || "Upload gagal");

      await createBanner({
        title: title.trim(),
        link_url: link.trim(),
        image_url: data.secure_url,
      });
      setTitle("");
      setLink("");
      setNotice("Banner ditambahkan dan langsung tampil di website.");
      await load();
    } catch (err) {
      setError(err.message || "Gagal menambahkan banner.");
    } finally {
      setUploading(false);
    }
  };

  const mutate = async (id, action, successMessage) => {
    setBusyId(id);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(successMessage);
      await load();
    } catch (err) {
      setError(err.message || "Perubahan gagal disimpan.");
    } finally {
      setBusyId(null);
    }
  };

  const move = (index, direction) => {
    const other = banners[index + direction];
    const current = banners[index];
    if (!other || !current) return;
    mutate(
      current.id,
      async () => {
        // Tukar urutan dua banner bertetangga.
        await updateBanner(current.id, {
          sort_order:
            other.sort_order === current.sort_order
              ? other.sort_order + direction
              : other.sort_order,
        });
        await updateBanner(other.id, { sort_order: current.sort_order });
      },
      "Urutan diperbarui.",
    );
  };

  return (
    <div className="page-form card">
      <div className="form-header">
        <h2>Banner Iklan</h2>
        <p className="subtitle">
          Gambar yang tampil sebagai slider di bawah bagian atas website (maks.
          10 banner, disarankan rasio lebar 16:5).
        </p>
      </div>

      <div className="banner-admin-form">
        <FormGroup label="Judul (opsional)">
          <input
            type="text"
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Promo akhir tahun"
          />
        </FormGroup>
        <FormGroup label="Link tujuan (opsional, https)">
          <input
            type="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://…"
          />
        </FormGroup>
        <label className={`upload-btn${uploading ? " uploading" : ""}`}>
          {uploading ? "Mengupload…" : "+ Pilih gambar & tambahkan banner"}
          <input
            type="file"
            accept="image/*"
            hidden
            disabled={uploading}
            onChange={handleUpload}
          />
        </label>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {notice && <div className="alert-success">{notice}</div>}

      {loading ? (
        <p>Memuat banner…</p>
      ) : banners.length === 0 ? (
        <div className="empty-state">
          <p>Belum ada banner.</p>
          <small>
            Slider otomatis disembunyikan di website selama belum ada banner
            aktif.
          </small>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="req-table">
            <thead>
              <tr>
                <th>Gambar</th>
                <th>Judul / Link</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {banners.map((banner, index) => (
                <tr key={banner.id}>
                  <td>
                    <img
                      className="banner-admin-thumb"
                      src={banner.image_url}
                      alt={banner.title || "Banner"}
                    />
                  </td>
                  <td>
                    <div className="req-nama">
                      {banner.title || "(tanpa judul)"}
                    </div>
                    {banner.link_url && (
                      <div className="req-telepon">{banner.link_url}</div>
                    )}
                  </td>
                  <td>
                    <span className="jenis-badge">
                      {banner.is_active ? "Tampil" : "Disembunyikan"}
                    </span>
                  </td>
                  <td>
                    <div className="req-actions">
                      <button
                        className="btn-edit-sm"
                        disabled={busyId === banner.id || index === 0}
                        onClick={() => move(index, -1)}
                        aria-label="Naikkan"
                      >
                        ↑
                      </button>
                      <button
                        className="btn-edit-sm"
                        disabled={
                          busyId === banner.id || index === banners.length - 1
                        }
                        onClick={() => move(index, 1)}
                        aria-label="Turunkan"
                      >
                        ↓
                      </button>
                      <button
                        className="btn-edit-sm"
                        disabled={busyId === banner.id}
                        onClick={() =>
                          mutate(
                            banner.id,
                            () =>
                              updateBanner(banner.id, {
                                is_active: !banner.is_active,
                              }),
                            banner.is_active
                              ? "Banner disembunyikan."
                              : "Banner ditampilkan.",
                          )
                        }
                      >
                        {banner.is_active ? "Sembunyikan" : "Tampilkan"}
                      </button>
                      <button
                        className="btn-delete-sm"
                        disabled={busyId === banner.id}
                        onClick={() => {
                          if (window.confirm("Hapus banner ini?"))
                            mutate(
                              banner.id,
                              () => deleteBanner(banner.id),
                              "Banner dihapus.",
                            );
                        }}
                      >
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
