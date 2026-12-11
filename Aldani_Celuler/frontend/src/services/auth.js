/**
 * Cache UI non-sensitif untuk profil admin.
 * Token autentikasi disimpan aman di HttpOnly cookie oleh backend (`aldani_session`).
 */
const USER_KEY = "aldani_admin_user";
const LEGACY_KEYS = ["aldani_admin_token", "ap_admin_token", "ap_admin_user"];

const safe = (fn, fallback = null) => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export const saveSession = (user) => {
  safe(() => {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
  });
};

export const getUser = () =>
  safe(() => {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  });

export const clearSession = () => {
  safe(() => {
    localStorage.removeItem(USER_KEY);
    LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
  });
};

export const isLoggedIn = () => !!getUser();
