#!/usr/bin/env bash
# Menghentikan proses qX yang dijalankan oleh scripts/qx-start.sh
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for name in qx-api qx-core; do
  f="$ROOT/.run/$name.pid"
  if [ -f "$f" ] && kill -0 "$(cat "$f")" 2>/dev/null; then kill "$(cat "$f")" && echo "■ $name dihentikan"; fi
  rm -f "$f"
done
