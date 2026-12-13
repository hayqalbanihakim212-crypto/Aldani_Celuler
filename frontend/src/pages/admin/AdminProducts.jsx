import { useState, useEffect, useRef, useCallback } from "react";
import {
  getProducts,
  createProduct,
  updateProduct,
  deleteProduct,
} from "../../services/api";
import FormGroup from "../../components/FormGroup";
import { STORE } from "../../config/store";
import ProductPreview from "./ProductPreview";

const CLOUDINARY_CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
const MAX_IMAGES = 5;

const INITIAL_FORM = {
  title: "",
  price: "",
  type: "Android",
  status_legal: "Second",
  location: "Medan",
  description: "",
  contact: STORE.whatsappDisplay,
  owner: "",
  size: "",
  images: [],
};

function buildForm(d) {
  if (!d) return INITIAL_FORM;
  return {
    title: d.title || "",
    price: d.price || "",
    type: d.type || "Android",
    status_legal: "Second",
    location: d.location || "Medan",
    description: d.description || "",
    contact: d.contact || STORE.whatsappDisplay,
    owner: d.owner || "",
    size: d.size || "",
    images: Array.isArray(d.images) ? d.images : [],
  };
}

/* ── Komponen upload foto ke Cloudinary ─────────────────── */
function ImageUploader({ images, onChange }) {
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;

    const remaining = MAX_IMAGES - images.length;
    if (remaining <= 0) {
      alert(`Maksimal ${MAX_IMAGES} foto.`);
      return;
    }

    const toUpload = files.slice(0, remaining);
    setUploading(true);

    try {
      const uploaded = await Promise.all(
        toUpload.map(async (file) => {
          const fd = new FormData();
          fd.append("file", file);
          fd.append("upload_preset", UPLOAD_PRESET);
          fd.append("folder", "aldanicelluler/products");

          const res = await fetch(
            `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`,
            { method: "POST", body: fd },
          );
          const data = await res.json();
          if (!data.secure_url)
            throw new Error(data.error?.message || "Upload gagal");
          return data.secure_url;
        }),
      );
      onChange([...images, ...uploaded]);
    } catch (err) {
      alert("Gagal upload foto: " + err.message);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const removeImage = (idx) => onChange(images.filter((_, i) => i !== idx));

  return (
    <div className="image-uploader">
      <label className="form-label">
        Foto Produk
        <span className="form-hint-inline">
          {" "}
          (upload langsung, maks {MAX_IMAGES})
        </span>
      </label>

      {images.length > 0 && (
        <div className="image-preview-grid">
          {images.map((url, i) => (
            <div key={i} className="image-thumb-wrap">
              <img
                src={url}
                alt={`Foto ${i + 1}`}
                className="image-thumb"
                onError={(e) => {
                  e.target.style.display = "none";
                }}
              />
              <button
                type="button"
                className="image-remove-btn"
                onClick={() => removeImage(i)}
                title="Hapus foto"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {images.length < MAX_IMAGES && (
        <label className={`upload-btn${uploading ? " uploading" : ""}`}>
          {uploading
            ? `Mengupload...`
            : `+ Pilih Foto (${images.length}/${MAX_IMAGES})`}
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            disabled={uploading}
            onChange={handleFile}
          />
        </label>
      )}
    </div>
  );
}

/* ── Form tambah/edit ────────────────────────────────────── */
function ProductForm({ editData, onSuccess, onCancel, token }) {
  const [form, setForm] = useState(() => buildForm(editData));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const isEdit = !!editData;
  const prevId = useRef(editData?.id);

  useEffect(() => {
    if (editData?.id !== prevId.current) {
      prevId.current = editData?.id;
      setForm(buildForm(editData));
    }
  }, [editData]);

  const handleChange = (e) =>
    setForm((p) => ({ ...p, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (isEdit) {
        await updateProduct(token, editData.id, form);
      } else {
        await createProduct(token, form);
      }
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-form card">
      <div className="form-header">
        <h2>{isEdit ? "Edit Produk" : "Tambah Produk"}</h2>
        <p className="subtitle">
          {isEdit
            ? "Perbarui informasi produk dan harga."
            : "Tambahkan produk HP, tablet, atau aksesori yang dijual."}
        </p>
      </div>

      <div className="product-form-columns">
      <form onSubmit={handleSubmit}>
        <FormGroup label="Nama Produk" required>
          <input
            type="text"
            name="title"
            required
            value={form.title}
            onChange={handleChange}
            placeholder="Contoh: Samsung Galaxy A55 5G"
          />
        </FormGroup>

        <div className="form-row">
          <FormGroup label="Harga (Rp)" required>
            <input
              type="number"
              name="price"
              required
              value={form.price}
              onChange={handleChange}
            placeholder="3500000"
            />
            {form.price && (
              <small className="form-hint">
                Rp {Number(form.price).toLocaleString("id-ID")}
              </small>
            )}
          </FormGroup>
          <FormGroup label="Varian / Penyimpanan">
            <input
              type="text"
              name="size"
              value={form.size}
              onChange={handleChange}
              placeholder="8/256 GB · warna hitam"
            />
          </FormGroup>
        </div>

        <div className="form-row">
          <FormGroup label="Kategori" required>
            <select name="type" value={form.type} onChange={handleChange}>
              <option value="Android">Android</option>
              <option value="iPhone">iPhone</option>
              <option value="Tablet">Tablet</option>
              <option value="Aksesori">Aksesori</option>
              <option value="Sparepart">Sparepart</option>
            </select>
          </FormGroup>
          <FormGroup label="Kondisi Produk">
            <select
              name="status_legal"
              value="Second"
              disabled
            >
              <option value="Second">Second</option>
            </select>
          </FormGroup>
        </div>

        <div className="form-row">
          <FormGroup label="Kota / Lokasi Toko" required>
            <input
              type="text"
              name="location"
              value={form.location}
              onChange={handleChange}
              placeholder="Medan"
            />
          </FormGroup>
          <FormGroup label="Garansi / Kelengkapan">
            <input
              type="text"
              name="owner"
              value={form.owner}
              onChange={handleChange}
              placeholder="Garansi toko 7 hari"
            />
          </FormGroup>
        </div>

        <FormGroup label="Deskripsi Produk">
          <textarea
            name="description"
            rows="3"
            value={form.description}
            onChange={handleChange}
            placeholder="Spesifikasi, kondisi, dan informasi penting lainnya..."
          />
        </FormGroup>

        <FormGroup label="Nomor Kontak" required>
          <input
            type="text"
            name="contact"
            value={form.contact}
            onChange={handleChange}
            placeholder="083836490900"
          />
        </FormGroup>

        <ImageUploader
          images={form.images}
          onChange={(imgs) => setForm((p) => ({ ...p, images: imgs }))}
        />

        {error && <div className="alert-error">{error}</div>}

        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Batal
          </button>
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading
              ? "Menyimpan..."
              : isEdit
                ? "Simpan Perubahan"
                : "Tambah Produk"}
          </button>
        </div>
      </form>
      <aside className="admin-product-preview">
        <div className="admin-preview-heading"><strong>Preview kartu di website</strong><span>Berubah mengikuti isian form</span></div>
        <ProductPreview product={form} />
      </aside>
      </div>
    </div>
  );
}

/* ── Tabel produk ───────────────────────────────────────── */
function ProductsTable({ products, onEdit, onDelete }) {
  if (products.length === 0)
    return (
      <div className="empty-state">
        <p>Belum ada produk.</p>
        <small>Tambahkan produk pertama menggunakan form di atas.</small>
      </div>
    );

  return (
    <div className="table-wrap">
      <table className="req-table">
        <thead>
          <tr>
            <th>Foto</th>
            <th>Produk</th>
            <th>Harga</th>
            <th>Kategori</th>
            <th>Lokasi</th>
            <th>Kondisi</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => {
            const firstImg = Array.isArray(p.images) && p.images[0];
            return (
              <tr key={p.id}>
                <td>
                  {firstImg ? (
                    <img
                      src={firstImg}
                      alt={p.title}
                      className="table-thumb"
                      onError={(e) => {
                        e.target.style.display = "none";
                      }}
                    />
                  ) : (
                    <div className="table-thumb-empty">-</div>
                  )}
                </td>
                <td>
                  <div className="req-nama">{p.title}</div>
                  {p.owner && <div className="req-telepon">{p.owner}</div>}
                </td>
                <td>Rp {Number(p.price).toLocaleString("id-ID")}</td>
                <td>
                  <span className="jenis-badge">{p.type}</span>
                </td>
                <td>{p.location}</td>
                <td>{p.status_legal}</td>
                <td>
                  <div className="req-actions">
                    <button className="btn-edit-sm" onClick={() => onEdit(p)}>
                      Edit
                    </button>
                    <button
                      className="btn-delete-sm"
                      onClick={() => onDelete(p.id, p.title)}
                    >
                      Hapus
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ── Halaman utama ───────────────────────────────────────── */
export default function AdminProducts({ token }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editData, setEditData] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getProducts({ limit: 100 });
      setProducts(data.data || []);
    } catch (err) {
      setError(err.message || "Produk belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSuccess = () => {
    fetchData();
    setShowForm(false);
    setEditData(null);
  };
  const handleEdit = (item) => {
    setEditData(item);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const handleDelete = async (id, title) => {
    if (!window.confirm(`Hapus produk "${title}"?`)) return;
    try {
      await deleteProduct(token, id);
      setProducts((p) => p.filter((x) => x.id !== id));
    } catch (err) {
      alert("Gagal: " + err.message);
    }
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <h2>Kelola Produk</h2>
          <p className="subtitle">
            {loading ? "Memuat..." : `${products.length} produk terdaftar`}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="btn-refresh"
            onClick={fetchData}
            disabled={loading}
          >
            Perbarui
          </button>
          {!showForm && (
            <button
              className="btn-primary-sm"
              onClick={() => {
                setEditData(null);
                setShowForm(true);
              }}
            >
              + Tambah Produk
            </button>
          )}
        </div>
      </div>

      {error && <div className="admin-error-panel" role="alert"><strong>Data produk belum tersambung</strong><p>{error}</p><button onClick={fetchData}>Coba lagi</button></div>}

      {showForm && (
        <div style={{ marginBottom: 28 }}>
          <ProductForm
            editData={editData}
            token={token}
            onSuccess={handleSuccess}
            onCancel={() => {
              setShowForm(false);
              setEditData(null);
            }}
          />
        </div>
      )}

      {loading ? (
        <div className="loading-text">Memuat data...</div>
      ) : error ? null : (
        <ProductsTable
          products={products}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      )}
    </div>
  );
}
