#!/usr/bin/env bash
# Tes CAPTCHA qX end-to-end (tanpa menampilkan secret).
#   bash scripts/qx-test.sh
# Opsional: QX_GATE_URL=http://127.0.0.1:4000 API_URL=http://127.0.0.1:5000 ORIGIN=http://localhost:5173
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GATE="${QX_GATE_URL:-http://127.0.0.1:4000}"
API="${API_URL:-http://127.0.0.1:5000}"
ORIGIN="${ORIGIN:-http://localhost:5173}"
FAIL=0
TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT
pass() { echo "  ✔ $1"; }
fail() { echo "  ✘ $1"; FAIL=1; }
envval() { grep -E "^$2=" "$1" 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'"; }

echo "1) Konfigurasi site key (frontend vs backend)"
FK="$(envval "$ROOT/frontend/.env" VITE_QX_SITE_KEY)"; BK="$(envval "$ROOT/backend/.env" QX_SITE_KEY)"
[ -n "$FK" ] && pass "VITE_QX_SITE_KEY terisi" || fail "VITE_QX_SITE_KEY kosong"
[ -n "$BK" ] && [ "$FK" = "$BK" ] && pass "QX_SITE_KEY backend sama dengan frontend" || fail "QX_SITE_KEY backend berbeda/kosong"

echo "2) Layanan qX di $GATE"
code=$(curl -s -o "$TMP" -w '%{http_code}' -m 5 "$GATE/healthz")
[ "$code" = "200" ] && pass "/healthz = 200 (API + core sehat)" || fail "/healthz = $code (jalankan: bash scripts/qx-start.sh)"
code=$(curl -s -o /dev/null -w '%{http_code}' -m 5 "$GATE/sdk/qx-guard.js")
[ "$code" = "200" ] && pass "SDK /sdk/qx-guard.js bisa dimuat browser" || fail "SDK = $code"

echo "3) Backend toko menolak request TANPA paspor CAPTCHA ($API)"
for path in /api/orders/prepare /api/reviews; do
  body='{"productId":1}'; [ "$path" = "/api/reviews" ] && body='{"orderCode":"TEST","displayName":"Tes","rating":5,"reviewText":"uji captcha","consentPublish":true}'
  code=$(curl -s -o "$TMP" -w '%{http_code}' -m 8 -X POST "$API$path" -H "Origin: $ORIGIN" -H 'Content-Type: application/json' -d "$body")
  msg=$(head -c 140 "$TMP" | tr '\n' ' ')
  case "$code" in
    400|401|403|429) pass "POST $path ditolak ($code): $msg" ;;
    000)             fail "POST $path: backend tidak terjangkau di $API" ;;
    *)               fail "POST $path TIDAK ditolak (kode $code) — captcha belum aktif! $msg" ;;
  esac
done

echo; [ "$FAIL" = 0 ] && echo "SEMUA TES LOLOS ✔" || echo "ADA TES GAGAL ✘"; exit "$FAIL"
