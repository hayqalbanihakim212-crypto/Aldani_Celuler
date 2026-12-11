import { useEffect, useState } from "react";
import AnimatedCounter from "./AnimatedCounter";
import { getPublicReviews, submitBuyerReview } from "../services/api";

const emptyForm = { orderCode: "", displayName: "", rating: "5", reviewText: "", consentPublish: false };

export default function TrustSection() {
  const [data, setData] = useState({ reviews: [], count: 0, average_rating: 0 });
  const [loading, setLoading] = useState(true);
  const [openForm, setOpenForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const refresh = async () => {
    try {
      const response = await getPublicReviews();
      setData(response.data || { reviews: [], count: 0, average_rating: 0 });
    } catch {
      setMessage({ type: "error", text: "Ulasan belum dapat dimuat. Silakan coba lagi nanti." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage({ type: "", text: "" });
    setSubmitting(true);
    try {
      const response = await submitBuyerReview({
        orderCode: form.orderCode.trim().toUpperCase(),
        displayName: form.displayName.trim(),
        rating: Number(form.rating),
        reviewText: form.reviewText.trim(),
        consentPublish: form.consentPublish,
      });
      setMessage({ type: "success", text: response.message });
      setForm(emptyForm);
      setOpenForm(false);
    } catch (error) {
      setMessage({ type: "error", text: error.message || "Ulasan belum dapat dikirim." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="trust-section" id="ulasan">
      <div className="trust-heading">
        <div>
          <p className="trust-kicker">PENGALAMAN PEMBELI</p>
          <h2>Kepercayaan dibangun dari transaksi nyata.</h2>
          <p>Ulasan berasal dari pesanan selesai dan ditampilkan setelah disetujui.</p>
        </div>
        <div className="trust-summary" aria-live="polite">
          <div className="trust-purchase-stat">
            <strong><AnimatedCounter value={data.purchase_stats?.confirmed_purchases || 0} /></strong>
            <small>Pembelian terkonfirmasi</small>
          </div>
          <div className="trust-rating-stat">
            {loading ? <span>Memuat ulasan…</span> : data.count ? (
              <><strong>★ {Number(data.average_rating).toFixed(1)}</strong><small>{data.count} ulasan pembeli</small></>
            ) : <><strong>—</strong><small>Belum ada ulasan tayang</small></>}
          </div>
        </div>
      </div>

      {data.reviews.length ? (
        <div className="trust-review-grid">
          {data.reviews.map((review, index) => (
            <article className="trust-review-card" key={`${review.created_at}-${index}`}>
              <div className="trust-stars" aria-label={`Rating ${review.rating} dari 5`}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</div>
              <p>“{review.review_text}”</p>
              <div className="trust-review-by"><strong>{review.display_name}</strong><small>{review.product_title}</small></div>
            </article>
          ))}
        </div>
      ) : (
        <div className="trust-empty">
          <span className="trust-empty-mark" aria-hidden="true">✓</span>
          <p>Ulasan terverifikasi akan muncul di sini setelah pesanan selesai dan ditinjau.</p>
        </div>
      )}

      <div className="trust-form-toggle">
        <span>Pembeli yang transaksinya sudah ditandai selesai dapat berbagi pengalaman.</span>
        <button type="button" className="trust-submit-toggle" onClick={() => setOpenForm((value) => !value)}>
          {openForm ? "Tutup formulir" : "Tulis ulasan"}
        </button>
      </div>

      {message.text && <p className={`trust-message trust-message-${message.type}`} role={message.type === "error" ? "alert" : "status"}>{message.text}</p>}

      {openForm && (
        <form className="trust-form" onSubmit={handleSubmit}>
          <div className="trust-form-intro">
            <strong>Ulasan pembeli</strong>
            <small>Masukkan kode 16 karakter yang ada pada pesan WhatsApp pesanan Anda.</small>
          </div>
          <label>Kode pesanan
            <input required maxLength="16" minLength="16" autoCapitalize="characters" value={form.orderCode} onChange={(event) => setForm({ ...form, orderCode: event.target.value.toUpperCase() })} placeholder="Contoh: A1B2C3D4E5F60708" />
          </label>
          <div className="trust-form-row">
            <label>Nama tampilan (opsional)
              <input maxLength="60" value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} placeholder="Nama atau inisial" />
            </label>
            <label>Rating
              <select value={form.rating} onChange={(event) => setForm({ ...form, rating: event.target.value })}>
                {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} dari 5 bintang</option>)}
              </select>
            </label>
          </div>
          <label>Ceritakan pengalaman Anda
            <textarea required minLength="15" maxLength="700" rows="4" value={form.reviewText} onChange={(event) => setForm({ ...form, reviewText: event.target.value })} placeholder="Bagaimana pengalaman Anda saat membeli?" />
          </label>
          <label className="trust-consent">
            <input type="checkbox" required checked={form.consentPublish} onChange={(event) => setForm({ ...form, consentPublish: event.target.checked })} />
            <span>Saya setuju ulasan dan nama tampilan saya dipublikasikan setelah ditinjau. Nomor telepon dan email tidak diminta.</span>
          </label>
          <button type="submit" className="trust-submit-toggle" disabled={submitting}>{submitting ? "Memeriksa keamanan…" : "Kirim ulasan"}</button>
          <small className="trust-form-note">CAPTCHA dan verifikasi identitas qX akan muncul. Ulasan hanya tayang setelah pesanan selesai dan admin menyetujuinya.</small>
        </form>
      )}
    </section>
  );
}
