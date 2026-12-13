import { ensureQxGuardLoaded, isQxConfigured } from "../security/qx";

const BASE_URL = import.meta.env.VITE_API_URL || "/api";
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

let cachedCsrfToken = "";

function readCsrfCookie() {
  if (typeof document === "undefined") return cachedCsrfToken;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("aldani_csrf="));
  if (!match) return cachedCsrfToken;
  try {
    return decodeURIComponent(match.slice("aldani_csrf=".length));
  } catch {
    return match.slice("aldani_csrf=".length);
  }
}

const handleResponse = async (res) => {
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (data?.csrfToken) cachedCsrfToken = data.csrfToken;
  if (!res.ok) {
    const msg =
      data.message ||
      (res.status === 502 || res.status === 504
        ? "Backend tidak merespons. Pastikan server berjalan di port 5000."
        : res.status === 0
          ? "Tidak dapat terhubung ke server (proxy/network)."
          : "Terjadi kesalahan pada server");
    throw new Error(msg);
  }
  return data;
};

const rawFetch = (path, options = {}) => {
  const method = (options.method || "GET").toUpperCase();
  const csrfToken = MUTATING_METHODS.has(method) ? readCsrfCookie() : "";
  return fetch(`${BASE_URL}${path}`, {
    credentials: "include",
    ...options,
    method,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      ...(options.headers || {}),
    },
  }).catch((err) => {
    // ECONNREFUSED / network error dari Vite proxy
    const isNetwork =
      err?.name === "TypeError" ||
      /failed to fetch|network|ECONNREFUSED|proxy/i.test(String(err?.message || err));
    if (isNetwork) {
      throw new Error(
        "Backend tidak terjangkau (ECONNREFUSED). Jalankan `cd backend && npm run dev` lalu pastikan port 5000 aktif.",
      );
    }
    throw err;
  });
};

let refreshPromise = null;

async function tryRefreshSession() {
  if (!refreshPromise) {
    refreshPromise = rawFetch("/auth/refresh", { method: "POST" })
      .then(async (res) => {
        if (!res.ok) return false;
        const data = await res.json().catch(() => ({}));
        if (data?.csrfToken) cachedCsrfToken = data.csrfToken;
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const apiFetch = async (path, options = {}) => {
  let res;
  try {
    res = await rawFetch(path, options);
  } catch (err) {
    // Network / proxy error already normalized in rawFetch
    throw err;
  }

  const skipRefresh =
    path.startsWith("/auth/login") ||
    path.startsWith("/auth/refresh") ||
    path.startsWith("/auth/logout") ||
    path.startsWith("/auth/webauthn/");

  if (res.status === 401 && !skipRefresh) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      return rawFetch(path, options);
    }
  }
  return res;
};

// ===== AUTH =====
export const login = async (username, password) => {
  if (isQxConfigured()) await ensureQxGuardLoaded();
  const res = await apiFetch("/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
  return handleResponse(res);
};

export const passkeyLoginOptions = async (username) => {
  const res = await apiFetch("/auth/webauthn/login/options", {
    method: "POST",
    body: JSON.stringify({ username }),
  });
  return handleResponse(res);
};

export const passkeyLoginVerify = async (challengeId, credential) => {
  const res = await apiFetch("/auth/webauthn/login/verify", {
    method: "POST",
    body: JSON.stringify({ challengeId, credential }),
  });
  return handleResponse(res);
};

export const passkeyRegisterOptions = async () => {
  const res = await apiFetch("/auth/webauthn/register/options", { method: "POST" });
  return handleResponse(res);
};

export const passkeyRegisterVerify = async (challengeId, credential, deviceName) => {
  const res = await apiFetch("/auth/webauthn/register/verify", {
    method: "POST",
    body: JSON.stringify({ challengeId, credential, deviceName }),
  });
  return handleResponse(res);
};

export const logout = async () => {
  const res = await apiFetch("/auth/logout", { method: "POST" });
  cachedCsrfToken = "";
  return handleResponse(res);
};

export const getMe = async () => {
  const res = await apiFetch("/auth/me", { method: "POST" });
  return handleResponse(res);
};

export const changePassword = async (_token, currentPassword, newPassword) => {
  if (isQxConfigured()) await ensureQxGuardLoaded();
  const res = await apiFetch("/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  return handleResponse(res);
};

// ===== PRODUK (publik) =====
export const getProducts = async (filters = {}) => {
  const res = await apiFetch("/products/query", {
    method: "POST",
    body: JSON.stringify(filters || {}),
  });
  return handleResponse(res);
};

export const prepareProductOrder = async (productId) => {
  if (isQxConfigured()) await ensureQxGuardLoaded();
  const res = await apiFetch("/orders/prepare", {
    method: "POST",
    body: JSON.stringify({ productId }),
  });
  return handleResponse(res);
};

export const getPublicReviews = async () => {
  const res = await apiFetch("/reviews");
  return handleResponse(res);
};

export const submitBuyerReview = async (data) => {
  if (isQxConfigured()) await ensureQxGuardLoaded();
  const res = await apiFetch("/reviews", {
    method: "POST",
    body: JSON.stringify(data),
  });
  return handleResponse(res);
};

// ===== ROLE-SCOPED ADMIN =====
export const getSystemOverview = async () => {
  const res = await apiFetch("/admin/system-overview", { method: "POST" });
  return handleResponse(res);
};

export const getSystemEvents = async (_tokenOrFilters, maybeFilters) => {
  const filters = typeof _tokenOrFilters === "object" && _tokenOrFilters !== null
    ? _tokenOrFilters
    : (maybeFilters || {});
  const res = await apiFetch("/admin/system-events/query", {
    method: "POST",
    body: JSON.stringify(filters),
  });
  return handleResponse(res);
};

export const getMarketingOverview = async () => {
  const res = await apiFetch("/admin/marketing/overview", { method: "POST" });
  return handleResponse(res);
};

export const getMarketingOrders = async (filters = {}) => {
  const res = await apiFetch("/admin/marketing/orders/query", {
    method: "POST",
    body: JSON.stringify(filters || {}),
  });
  return handleResponse(res);
};

export const updateSaleStatus = async (_token, id, status) => {
  const res = await apiFetch(`/admin/marketing/orders/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  return handleResponse(res);
};

export const updateReviewStatus = async (_token, id, status) => {
  const res = await apiFetch(`/admin/marketing/reviews/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  return handleResponse(res);
};

export const createProduct = async (_token, data) => {
  const res = await apiFetch("/products", {
    method: "POST",
    body: JSON.stringify(data),
  });
  return handleResponse(res);
};

export const updateProduct = async (_token, id, data) => {
  const res = await apiFetch(`/products/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
  return handleResponse(res);
};

export const patchProduct = async (id, data) => {
  const res = await apiFetch(`/products/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  return handleResponse(res);
};

export const deleteProduct = async (_token, id) => {
  const res = await apiFetch(`/products/${id}`, {
    method: "DELETE",
  });
  return handleResponse(res);
};

// ===== BANNER IKLAN =====
export const getBanners = async () => {
  const res = await apiFetch("/banners");
  return handleResponse(res);
};

export const getAdminBanners = async () => {
  const res = await apiFetch("/banners/admin/query", { method: "POST" });
  return handleResponse(res);
};

export const createBanner = async (data) => {
  const res = await apiFetch("/banners", { method: "POST", body: JSON.stringify(data) });
  return handleResponse(res);
};

export const updateBanner = async (id, data) => {
  const res = await apiFetch(`/banners/${id}`, { method: "PATCH", body: JSON.stringify(data) });
  return handleResponse(res);
};

export const deleteBanner = async (id) => {
  const res = await apiFetch(`/banners/${id}`, { method: "DELETE" });
  return handleResponse(res);
};

export const getPendingReviews = async () => {
  const res = await apiFetch("/admin/marketing/reviews/query", { method: "POST" });
  return handleResponse(res);
};

export const prepareContact = async (type) => {
  if (isQxConfigured()) await ensureQxGuardLoaded();
  const res = await apiFetch("/contact/prepare", { method: "POST", body: JSON.stringify({ type }) });
  return handleResponse(res);
};
