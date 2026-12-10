/**
 * Auth state sederhana berbasis localStorage.
 * Tidak menyimpan data sensitif — hanya token + info user non-sensitif.
 */
const KEY = "aldani_admin_token";
const USER_KEY = "aldani_admin_user";
// Kunci lama dari Agent_Properties; dibersihkan agar tidak tertinggal di browser admin.
const LEGACY_KEYS = ["ap_admin_token", "ap_admin_user"];

const safe = (fn, fallback = null) => {
  try {
    return fn();
  } catch {
    // localStorage bisa diblokir (mode privat / kebijakan browser); anggap tidak ada sesi.
    return fallback;
  }
};

export const saveSession = (token, user) => {
  safe(() => {
    localStorage.setItem(KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
  });
};

export const getToken = () => safe(() => localStorage.getItem(KEY) || null);

export const getUser = () =>
  safe(() => {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  });

export const clearSession = () => {
  safe(() => {
    localStorage.removeItem(KEY);
    localStorage.removeItem(USER_KEY);
    LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
  });
};

export const isLoggedIn = () => !!getToken();
