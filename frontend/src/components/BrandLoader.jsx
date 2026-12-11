export default function BrandLoader({
  message = "Menyiapkan halaman…",
  overlay = false,
  compact = false,
}) {
  const modeClass = compact
    ? " brand-loader-compact"
    : overlay
      ? " brand-loader-overlay"
      : " brand-loader-full";

  return (
    <div className={"brand-loader" + modeClass} role="status" aria-live="polite">
      <div className="brand-lazy-card">
        <div className="brand-lazy-head">
          <img src="/brand-logo.png" alt="" />
          <div className="brand-lazy-tagline" aria-label="Smartphone Murah, Belanja Lebih Mudah">
            <span className="lazy-phrase-line1">Smartphone Murah,</span>
            <span className="lazy-phrase-line2">Belanja Lebih Mudah</span>
          </div>
        </div>
        <div className="brand-lazy-skeletons" aria-hidden="true">
          <span className="lazy-skel-bar w-85" />
          <span className="lazy-skel-bar w-65" />
        </div>
        <div className="brand-lazy-track" aria-hidden="true">
          <span className="brand-lazy-fill" />
        </div>
        {message && <small className="brand-lazy-msg">{message}</small>}
      </div>
    </div>
  );
}
