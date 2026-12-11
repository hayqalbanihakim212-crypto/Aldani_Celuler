"use strict";

/**
 * Penerjemah kueri pencarian bahasa natural (Indonesia) -> filter terstruktur.
 *
 * Contoh:
 *   "realme"                 -> terms: ["realme"]
 *   "hp dibawah 3 jt"        -> maxPrice: 3.000.000
 *   "hp 2 jt an"             -> minPrice 1.600.000 .. maxPrice 2.400.000 (kisaran)
 *   "samsung 2-3 jt"         -> 2.000.000 .. 3.000.000
 *   "iphone diatas 5 juta"   -> category iPhone, minPrice 5.000.000
 *   "oppo 500rb ke bawah"    -> maxPrice 500.000
 *   "redmi termurah"         -> terms ["redmi"], sort price ASC
 *
 * Fungsi ini murni (tanpa I/O) sehingga aman dan mudah diuji.
 */

const APPROX_TOLERANCE = 0.2; // "2 jt an" => 80% .. 120% dari 2 jt
const MAX_PRICE_VALUE = 1e12;
const MAX_QUERY_LENGTH = 120;
const MAX_TERMS = 6;
const MAX_TERM_LENGTH = 30;
const MIN_BARE_PRICE = 100000; // angka polos >= ini dianggap harga ("iphone 11" tetap teks)

const UNIT_MULTIPLIER = { juta: 1e6, jt: 1e6, ribu: 1e3, rb: 1e3, k: 1e3 };

const SMALL_NUMBER_WORDS = {
  satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5,
  enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10,
};

// Kata penghubung/pengisi yang tidak membantu pencarian teks.
const STOPWORDS = new Set([
  "hp", "handphone", "smartphone", "ponsel", "telepon", "telpon", "phone",
  "cari", "carikan", "carii", "tolong", "rekomendasi", "rekomendasikan", "saran", "kasih", "tampilkan", "lihat",
  "yang", "yg", "di", "ke", "dari", "dengan", "dgn", "untuk", "buat", "dan", "atau", "ada", "apa",
  "harga", "harganya", "kisaran", "sekitar", "sktr", "around", "budget", "antara", "an",
  "dibawah", "diatas", "bawah", "atas", "maks", "maksimal", "max", "min", "minimal", "under", "over", "sampai", "hingga",
  "murah", "bekas", "second", "seken", "sekon", "bagus", "dong", "ya", "aja", "nih", "saja", "rp",
]);

const CATEGORY_ALIASES = {
  android: "Android",
  iphone: "iPhone",
  ios: "iPhone",
  tablet: "Tablet",
  ipad: "Tablet",
  aksesori: "Aksesori",
  aksesoris: "Aksesori",
  sparepart: "Sparepart",
};

const SORT_PHRASES = [
  { re: /\b(?:paling\s+murah|termurah|harga\s+terendah|terendah)\b/g, sort: "price", order: "ASC" },
  { re: /\b(?:paling\s+mahal|termahal|harga\s+tertinggi|tertinggi)\b/g, sort: "price", order: "DESC" },
  { re: /\b(?:terbaru|paling\s+baru|baru\s+masuk)\b/g, sort: "created_at", order: "DESC" },
];

// Awalan/akhiran arah harga.
const PREFIX_MAX = /(?:^|[^a-z])(?:di\s*bawah|bawah|under|below|maks(?:imal|imum)?|max(?:imum)?|kurang\s+dari|sampai|hingga|budget)\s*(?:harga\s*)?(?:rp\.?\s*)?$/;
const PREFIX_MIN = /(?:^|[^a-z])(?:di\s*atas|atas|over|above|min(?:imal|imum)?|lebih\s+dari|mulai(?:\s+dari)?)\s*(?:harga\s*)?(?:rp\.?\s*)?$/;
const SUFFIX_MAX = /^\s*(?:ke\s*bawah|kebawah|maks(?:imal)?|max|ke\s*bawahnya)(?![a-z])/;
const SUFFIX_MIN = /^\s*(?:ke\s*atas|keatas|min(?:imal)?|ke\s*atasnya)(?![a-z])/;
const RANGE_CONNECTOR = /^\s*(?:-|–|—|sampai\s+dengan|sampai|hingga|s\/d|sd|to|dan)\s*$/;

// angka (+ satuan opsional). Lookbehind/lookahead mencegah mengambil bagian dari token seperti "c55" atau "128gb".
const NUM_RE = /(?<![a-z0-9.,])(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)(?:\s*(juta|jt|ribu|rb|k)(\s*an)?)?(?![a-z0-9])/g;

function normalize(raw) {
  let text = String(raw).slice(0, MAX_QUERY_LENGTH).toLowerCase().normalize("NFKC");

  // buang tag HTML ("<b>", "</script>"); "<3jt" aman karena tag wajib diawali huruf
  text = text.replace(/<\/?[a-z][^>]*>/g, " ");

  // simbol perbandingan -> kata (harus sebelum whitelist karakter)
  text = text
    .replace(/<=|≤/g, " maks ")
    .replace(/>=|≥/g, " minimal ")
    .replace(/</g, " dibawah ")
    .replace(/>/g, " diatas ")
    .replace(/~/g, " sekitar ");

  // angka berupa kata: "sejuta", "dua juta", "setengah juta", "seratus ribu"
  text = text
    .replace(/\bsetengah\s+(juta|jt)/g, "0.5 $1")
    .replace(/\bseratus\s+(ribu|rb)/g, "100 $1")
    .replace(/\bse(juta|ribu)/g, "1 $1")
    .replace(/\b(satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)\s+(?=juta|jt|ribu|rb)/g,
      (_, word) => `${SMALL_NUMBER_WORDS[word]} `);

  // whitelist: huruf, angka, spasi, dan . , - + / (penting untuk "note 12 pro+", "3.000.000", "2-3 jt")
  text = text.replace(/[^\p{L}\p{N}\s.,\-+/–—]/gu, " ");
  return text.replace(/\s+/g, " ").trim();
}

function toNumber(numStr, hasUnit) {
  if (hasUnit) return parseFloat(numStr.replace(",", "."));
  // tanpa satuan: "3.000.000" / "3,000,000" -> pemisah ribuan
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(numStr)) return Number(numStr.replace(/[.,]/g, ""));
  return Number(numStr.replace(",", "."));
}

function clampPrice(value) {
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.min(Math.round(value), MAX_PRICE_VALUE);
}

function collectNumbers(text) {
  const items = [];
  for (const m of text.matchAll(NUM_RE)) {
    const unit = m[2] || null;
    const value = toNumber(m[1], Boolean(unit));
    if (!Number.isFinite(value)) continue;
    items.push({
      start: m.index,
      end: m.index + m[0].length,
      unit,
      approxSuffix: Boolean(m[3]) || /(?:juta|ribu)an$/.test(m[0]),
      rawValue: value,
      value: unit ? value * UNIT_MULTIPLIER[unit] : value,
    });
  }
  return items;
}

function isPriceNumber(item) {
  return Boolean(item.unit) || item.value >= MIN_BARE_PRICE;
}

/**
 * @param {string} rawQuery
 * @param {{extractCategory?: boolean}} [options]
 */
function parseSearchQuery(rawQuery, { extractCategory = true } = {}) {
  const result = {
    original: typeof rawQuery === "string" ? rawQuery : "",
    terms: [],
    minPrice: null,
    maxPrice: null,
    approximate: false,
    category: null,
    sort: null,
    order: null,
  };
  if (typeof rawQuery !== "string" || !rawQuery.trim()) return result;

  let text = normalize(rawQuery);
  const removals = []; // [start, end)

  // --- 1. Harga ---
  const numbers = collectNumbers(text);
  for (let i = 0; i < numbers.length; i++) {
    const cur = numbers[i];
    const next = numbers[i + 1];

    // Rentang: "2-3 jt", "2 jt sampai 3 jt", "antara 2 jt dan 3 jt"
    if (next && next.unit && (cur.unit || cur.rawValue < MIN_BARE_PRICE || isPriceNumber(cur))) {
      const between = text.slice(cur.end, next.start);
      const connector = RANGE_CONNECTOR.test(between);
      const needsAntara = /^\s*dan\s*$/.test(between);
      const hasAntara = /antara\s*$/.test(text.slice(0, cur.start));
      if (connector && (!needsAntara || hasAntara)) {
        const mult = UNIT_MULTIPLIER[cur.unit || next.unit];
        const a = clampPrice(cur.rawValue * mult);
        const b = clampPrice(next.rawValue * mult);
        if (a !== null && b !== null) {
          result.minPrice = Math.min(a, b);
          result.maxPrice = Math.max(a, b);
          let start = cur.start;
          if (hasAntara) start = text.slice(0, cur.start).search(/antara\s*$/);
          removals.push([start, next.end]);
          i++;
          continue;
        }
      }
    }

    if (!isPriceNumber(cur)) continue;
    const price = clampPrice(cur.value);
    if (price === null) continue;

    const before = text.slice(0, cur.start);
    const after = text.slice(cur.end);
    let start = cur.start;
    let end = cur.end;
    let direction = null;

    const preMax = PREFIX_MAX.exec(before);
    const preMin = preMax ? null : PREFIX_MIN.exec(before);
    const sufMax = SUFFIX_MAX.exec(after);
    const sufMin = sufMax ? null : SUFFIX_MIN.exec(after);

    if (preMax) { direction = "max"; start = preMax.index; }
    else if (preMin) { direction = "min"; start = preMin.index; }
    if (sufMax) { direction = direction || "max"; end += sufMax[0].length; }
    else if (sufMin) { direction = direction || "min"; end += sufMin[0].length; }

    if (direction === "max") result.maxPrice = price;
    else if (direction === "min") result.minPrice = price;
    else {
      // tanpa arah ("hp 2 jt", "hp 2 jt an") -> kisaran di sekitar harga itu
      result.minPrice = clampPrice(price * (1 - APPROX_TOLERANCE));
      result.maxPrice = clampPrice(price * (1 + APPROX_TOLERANCE));
      result.approximate = true;
    }
    removals.push([start, end]);
  }

  if (result.minPrice !== null && result.maxPrice !== null && result.minPrice > result.maxPrice) {
    [result.minPrice, result.maxPrice] = [result.maxPrice, result.minPrice];
  }

  // buang bagian harga dari teks
  if (removals.length) {
    removals.sort((a, b) => b[0] - a[0]);
    for (const [s, e] of removals) text = `${text.slice(0, s)} ${text.slice(e)}`;
  }

  // --- 2. Urutan ("termurah", "terbaru") ---
  for (const phrase of SORT_PHRASES) {
    if (phrase.re.test(text)) {
      phrase.re.lastIndex = 0;
      result.sort = phrase.sort;
      result.order = phrase.order;
      text = text.replace(phrase.re, " ");
    }
    phrase.re.lastIndex = 0;
  }

  // --- 3. Token teks, kategori, stopword ---
  const seen = new Set();
  for (const rawToken of text.split(/\s+/)) {
    const token = rawToken.replace(/^[-.,/+]+|[-.,/]+$/g, "");
    if (!token || STOPWORDS.has(token)) continue;
    if (extractCategory && CATEGORY_ALIASES[token] && !result.category) {
      result.category = CATEGORY_ALIASES[token];
      continue;
    }
    if (token.length > MAX_TERM_LENGTH) continue;
    if (!/[\p{L}\p{N}]/u.test(token)) continue; // buang token yang cuma simbol
    if (seen.has(token)) continue;
    seen.add(token);
    if (result.terms.length < MAX_TERMS) result.terms.push(token);
  }

  return result;
}

module.exports = { parseSearchQuery, APPROX_TOLERANCE };
