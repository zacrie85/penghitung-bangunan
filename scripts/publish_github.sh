#!/usr/bin/env bash
# ============================================================
# Rilis "Penghitung Bangunan Otomatis" v1.3.2 ke GitHub
# Sekali jalan: buat repo publik → push → buat Release v1.3.2
# dengan aplikasi (±31 MB, siap pakai offline) sebagai aset.
#
# Cara pakai (pilih salah satu):
#   A) GH_TOKEN=github_pat_xxxxx bash scripts/publish_github.sh [nama-repo]
#      Token: GitHub → Settings → Developer settings →
#             Fine-grained tokens → repository access: All/1 repo,
#             Permissions: Contents (read+write) + Administration (read+write, untuk buat repo)
#   B) gh auth login   lalu   bash scripts/publish_github.sh
#
# Opsi: argumen 1 = nama repo (default: penghitung-bangunan)
#       argumen 2 = username GitHub (opsional, ditanya otomatis dari token)
# ============================================================
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="${1:-penghitung-bangunan}"
VER="v1.3.3"
ASSET="download/Penghitung-Bangunan.html"
NOTES="v1.3.3 — Empat trik engineering Mapflow: filter luas poligon final (m² sadar-zoom) di SCP AI, isi lubang mask AI, ketegasan zoom, ambang adaptif per-scene. Sebelumnya: kandidat gelap ber-acuan bagian terang sekitar (interior atap gelap ikut terbaca), pelonggaran kontras/homogenitas sisi gelap, pemecah barisan rumah deret, evaluasi 6 level. Uji: Kotagede 12→92, Depok 68→109 bangunan. Aplikasi tunggal offline: peta satelit + OSM, mesin SCP klasik, AI YOLOv8 (poligon/OBB), boundary KMZ/KML, ekspor KML/KMZ/Excel."

[ -f "$ASSET" ] || { echo "Aset $ASSET tidak ada — rakit dulu: bash scripts/assemble_app.sh"; exit 1; }
git tag -f "$VER" >/dev/null 2>&1 || true

api() { # api METHOD PATH [JSON] — pakai GH_TOKEN
  curl -sS -X "$1" -H "Authorization: Bearer ${GH_TOKEN:?Set GH_TOKEN=...}" \
    -H "Accept: application/vnd.github+json" \
    ${3:+-d "$3"} "https://api.github.com$2"
}

if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  echo "== Jalur gh CLI =="
  gh repo create "$REPO" --public --source=. --push --remote=origin 2>/dev/null || git push -u origin main
  gh release create "$VER" "$ASSET#Aplikasi lengkap (offline, ±31 MB)" --title "$VER — Upgrade deteksi atap gelap" --notes "$NOTES"
  echo "Selesai: https://github.com/$(gh api user -q .login)/$REPO"
else
  echo "== Jalur REST API (GH_TOKEN) =="
  LOGIN=$(api GET /user | grep -m1 '"login"' | cut -d'"' -f4)
  [ -n "$LOGIN" ] || { echo "Token tidak valid / tidak terbaca."; exit 1; }
  echo "Akun: $LOGIN"
  api POST /user/repos "{\"name\":\"$REPO\",\"description\":\"Penghitung bangunan otomatis dari citra satelit — mesin SCP klasik + AI YOLOv8, satu file HTML offline\",\"private\":false,\"has_wiki\":false}" >/dev/null
  git remote remove origin 2>/dev/null || true
  git remote add origin "https://x-access-token:${GH_TOKEN}@github.com/${LOGIN}/${REPO}.git"
  git push -u origin main --force-with-lease
  git remote set-url origin "https://github.com/${LOGIN}/${REPO}.git"   # bersihkan token dari konfigurasi
  git push -u origin "$VER" >/dev/null 2>&1 || true
  REL=$(api POST "/repos/$LOGIN/$REPO/releases" "{\"tag_name\":\"$VER\",\"name\":\"$VER — Upgrade deteksi atap gelap\",\"body\":\"$NOTES\"}" | grep -m1 '"id"' | cut -d: -f2 | tr -d ' ,')
  echo "Upload aset (±31 MB, mohon tunggu)…"
  curl -sS -X POST -H "Authorization: Bearer $GH_TOKEN" \
    -H "Content-Type: text/html" \
    --data-binary @"$ASSET" \
    "https://uploads.github.com/repos/$LOGIN/$REPO/releases/$REL/assets?name=Penghitung-Bangunan.html" >/dev/null
  echo "Selesai: https://github.com/$LOGIN/$REPO"
  echo "Aplikasi: https://github.com/$LOGIN/$REPO/releases/tag/$VER"
fi
