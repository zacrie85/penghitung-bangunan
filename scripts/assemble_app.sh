#!/bin/bash
# Rakit aplikasi final dari bagian-bagian di app_parts/
set -euo pipefail
P="/home/z/my-project/scripts/app_parts"
OUT="/home/z/my-project/download/Penghitung-Bangunan.html"

# cek sintaks gabungan JS dulu
cat "$P/02_core.js" "$P/03_boundary.js" "$P/04_detect.js" "$P/05_image.js" "$P/06_results.js" > /tmp/app_combined.js
node --check /tmp/app_combined.js && echo "Sintaks JS: OK"

cat "$P/01_head.html" "$P/02_core.js" "$P/03_boundary.js" "$P/04_detect.js" "$P/05_image.js" "$P/06_results.js" > "$OUT"
printf '\n</script>\n</body>\n</html>\n' >> "$OUT"
echo "OK: $(wc -c < "$OUT") bytes, $(wc -l < "$OUT") baris -> $OUT"
