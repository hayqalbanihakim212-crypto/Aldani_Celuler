import { useState } from "react";
import { prepareContact } from "../services/api";

export default function WaButton({ type, className = "", children }) {
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    try {
      const response = await prepareContact(type);
      window.location.assign(response.data.whatsappUrl);
    } catch (error) {
      window.alert(error.message || "Verifikasi gagal. Coba lagi.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className={`wa-button ${className}`} onClick={open} disabled={busy}>
      {children}
    </button>
  );
}
