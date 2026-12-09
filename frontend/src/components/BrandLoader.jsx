import { STORE } from "../config/store";

export default function BrandLoader({ message = "Menyiapkan halaman…", overlay = false }) {
  return (
    <div className={"brand-loader" + (overlay ? " brand-loader-overlay" : " brand-loader-full")} role="status" aria-live="polite">
      <img src="/brand-logo.png" alt="" />
      <span className="brand-loader-ring" aria-hidden="true" />
      <strong>{STORE.slogan}</strong>
      <small>{message}</small>
    </div>
  );
}
