#!/usr/bin/env bash
# Menyalakan CAPTCHA qX (core Rust :7001 + API qX :4000) untuk pengembangan lokal.
# Jalankan dari root project:  bash scripts/qx-start.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SEC="$ROOT/Backend_Security"
RUN="$ROOT/.run"
GATE="${QX_GATE_URL:-http://127.0.0.1:4000}"

command -v node  >/dev/null || { echo "✘ Node.js >= 20.6 belum terpasang."; exit 1; }
command -v cargo >/dev/null || { echo "✘ Rust (cargo) belum terpasang. Pasang dari https://rustup.rs lalu ulangi."; exit 1; }
[ -f "$SEC/.env" ] || { echo "✘ $SEC/.env tidak ada (salin dari .env.example dan isi 4 secret sesuai README)."; exit 1; }
mkdir -p "$RUN"

start() { # nama  direktori  perintah...
  local name="$1" dir="$2"; shift 2
  if [ -f "$RUN/$name.pid" ] && kill -0 "$(cat "$RUN/$name.pid")" 2>/dev/null; then
    echo "• $name sudah berjalan (pid $(cat "$RUN/$name.pid"))"; return
  fi
  # .env hanya dimuat ke proses anak ini, tidak ke shell utama.
  ( set -a; . "$SEC/.env"; set +a; cd "$dir"; exec "$@" ) >"$RUN/$name.log" 2>&1 &
  echo $! >"$RUN/$name.pid"
  echo "▶ $name dimulai (pid $!, log: .run/$name.log)"
}

start qx-core "$SEC/core" cargo run --locked --release
( cd "$SEC/api" && [ -d node_modules ] || npm ci --silent )
start qx-api  "$SEC/api"  node src/server.js

echo -n "Menunggu $GATE/healthz (build Rust pertama bisa beberapa menit) "
for _ in $(seq 1 180); do
  if curl -fsS -m 2 "$GATE/healthz" >/dev/null 2>&1; then echo; echo "✔ qX sehat dan siap."; exit 0; fi
  echo -n "."; sleep 2
done
echo; echo "✘ qX belum sehat setelah 6 menit. Lihat: tail -n 40 .run/qx-core.log .run/qx-api.log"; exit 1
