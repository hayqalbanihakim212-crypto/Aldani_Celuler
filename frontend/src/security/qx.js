let qxScriptPromise;

export function isQxConfigured() {
  return Boolean(import.meta.env.VITE_QX_GATE_URL && import.meta.env.VITE_QX_SITE_KEY);
}

export function ensureQxGuardLoaded() {
  if (qxScriptPromise) return qxScriptPromise;

  const gateUrlValue = import.meta.env.VITE_QX_GATE_URL;
  const siteKey = import.meta.env.VITE_QX_SITE_KEY;
  if (!gateUrlValue || !siteKey) {
    return Promise.reject(new Error("Verifikasi CAPTCHA belum dikonfigurasi untuk toko ini."));
  }

  const apiUrl = new URL(import.meta.env.VITE_API_URL || "/api", window.location.origin);
  if (apiUrl.origin !== window.location.origin) {
    return Promise.reject(new Error("Endpoint pemesanan harus satu domain dengan website agar verifikasi keamanan aktif."));
  }

  let gateUrl;
  try {
    gateUrl = new URL(gateUrlValue);
    const localHttp = gateUrl.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(gateUrl.hostname);
    if ((!localHttp && gateUrl.protocol !== "https:") || gateUrl.username || gateUrl.password ||
        gateUrl.pathname !== "/" || gateUrl.search || gateUrl.hash) {
      throw new Error("URL qX harus berupa origin HTTPS yang valid.");
    }
  } catch {
    return Promise.reject(new Error("URL layanan CAPTCHA belum valid."));
  }

  qxScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL("/sdk/qx-guard.js", gateUrl).toString();
    script.async = true;
    script.setAttribute("data-site-key", siteKey);
    script.setAttribute(
      "data-protect",
      "/api/orders/prepare,/api/contact/prepare,/api/reviews,/api/auth/login,/api/auth/change-password",
    );
    script.onload = () => resolve();
    script.onerror = () => {
      qxScriptPromise = undefined;
      reject(new Error("Layanan verifikasi CAPTCHA tidak dapat dihubungi."));
    };
    document.head.appendChild(script);
  });

  return qxScriptPromise;
}
