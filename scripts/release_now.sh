#!/usr/bin/env bash
# Rilis v1.3.3 SEKARANG (dijalankan agen; token lewat env GH_TOKEN).
# Log push di-sanitasi (token diganti ***) dan dihapus saat selesai.
set -uo pipefail
cd "$(dirname "$0")/.."
: "${GH_TOKEN:?Set GH_TOKEN}"
REPO=penghitung-bangunan
AUTH="Authorization: Bearer ${GH_TOKEN}"
LOG=/tmp/rel_push.log
trap 'rm -f "$LOG"' EXIT
SANE() { sed -E 's/x-access-token:[^@\" ]+@/x-access-token:***@/g'; }

echo "== 1. Verifikasi token =="
LOGIN=$(curl -sS -H "$AUTH" https://api.github.com/user | grep -m1 '"login"' | cut -d'"' -f4)
[ -n "$LOGIN" ] || { echo "Token tidak valid / scope kurang."; exit 1; }
echo "Akun GitHub: $LOGIN"

echo "== 2. Buat repo (abaikan bila sudah ada) =="
CODE=$(curl -sS -o /tmp/rel_repo.json -w '%{http_code}' -X POST -H "$AUTH" -H "Accept: application/vnd.github+json" \
  -d '{"name":"penghitung-bangunan","description":"Penghitung bangunan otomatis dari citra satelit - mesin SCP klasik + AI YOLOv8, satu file HTML offline","private":false,"has_wiki":false}' \
  https://api.github.com/user/repos)
if [ "$CODE" = "201" ]; then echo "Repo dibuat: $LOGIN/$REPO"; else echo "HTTP $CODE — kemungkinan repo sudah ada, lanjut."; fi

echo "== 3. Push main (±180 MB, beberapa menit) =="
git config http.postBuffer 157286400
# riwayat remote bisa berbeda (repo lama) — rilis ini menimpa dengan riwayat lokal
if git push --force "https://x-access-token:${GH_TOKEN}@github.com/${LOGIN}/${REPO}.git" main >"$LOG" 2>&1; then
  echo "Push main: OK"
else
  echo "Push main GAGAL — ringkasan:"; SANE < "$LOG" | tail -10; exit 1
fi
git tag -f v1.3.3 >/dev/null 2>&1
if git push -f "https://x-access-token:${GH_TOKEN}@github.com/${LOGIN}/${REPO}.git" v1.3.3 >>"$LOG" 2>&1; then
  echo "Push tag v1.3.3: OK"
else echo "Push tag gagal (mungkin sudah ada) — lanjut."; fi

echo "== 4. Buat Release v1.3.3 =="
BODY=$(python3 -c "import json;print(json.dumps({'tag_name':'v1.3.3','name':'v1.3.3 - Empat trik engineering Mapflow','body':open('scripts/release_notes.md',encoding='utf-8').read()}))")
REL=$(curl -sS -X POST -H "$AUTH" -H "Accept: application/vnd.github+json" -d "$BODY" \
  "https://api.github.com/repos/$LOGIN/$REPO/releases" | grep -m1 '"id"' | cut -d: -f2 | tr -d ' ,')
if [ -z "$REL" ]; then
  REL=$(curl -sS -H "$AUTH" "https://api.github.com/repos/$LOGIN/$REPO/releases/tags/v1.3.3" | grep -m1 '"id"' | cut -d: -f2 | tr -d ' ,')
  echo "Pakai release yang sudah ada (id=$REL)."
fi
[ -n "$REL" ] || { echo "Gagal mendapat id release."; exit 1; }

echo "== 5. Upload aset (±31 MB) =="
UP=$(curl -sS -o /tmp/rel_up.json -w '%{http_code}' -X POST -H "$AUTH" -H "Content-Type: text/html" \
  --data-binary @"download/Penghitung-Bangunan.html" \
  "https://uploads.github.com/repos/$LOGIN/$REPO/releases/$REL/assets?name=Penghitung-Bangunan.html")
if [ "$UP" = "201" ]; then echo "Aset terunggah."; else echo "Upload HTTP $UP:"; grep -m1 '"message"' /tmp/rel_up.json; fi

echo "== 6. Verifikasi =="
curl -sS -H "$AUTH" "https://api.github.com/repos/$LOGIN/$REPO/releases/tags/v1.3.3" | python3 -c "
import json,sys
r=json.load(sys.stdin)
a=(r.get('assets') or [{}])[0]
print('Release :', r.get('html_url','?'))
print('Aset    :', a.get('name','?'), '-', a.get('size','?'), 'byte')
print('Unduhan :', a.get('browser_download_url','?'))"
echo "Repo    : https://github.com/$LOGIN/$REPO"
