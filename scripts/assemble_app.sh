#!/bin/bash
# Rakit aplikasi final dari bagian-bagian di app_parts/
set -euo pipefail
P="/home/z/my-project/scripts/app_parts"
OUT="/home/z/my-project/download/Penghitung-Bangunan.html"

# cek sintaks gabungan JS dulu (termasuk penutup IIFE yang ditambahkan saat rakit)
cat "$P/02_core.js" "$P/03_boundary.js" "$P/04_detect.js" "$P/05_image.js" "$P/06_results.js" "$P/07_ai.js" > /tmp/app_combined.js
printf '\n})();\n' >> /tmp/app_combined.js
node --check /tmp/app_combined.js && echo "Sintaks JS: OK" || { echo "SINTAKS GAGAL"; exit 1; }

cat "$P/01_head.html" "$P/02_core.js" "$P/03_boundary.js" "$P/04_detect.js" "$P/05_image.js" "$P/06_results.js" "$P/07_ai.js" "$P/08_ai_data.js" > "$OUT"
printf '\n})();\n</script>\n<script>\n' >> "$OUT"
cat "$P/vendor/ort.min.js" >> "$OUT"
printf '\n</script>\n</body>\n</html>\n' >> "$OUT"
echo "OK: $(wc -c < "$OUT") bytes, $(wc -l < "$OUT") baris -> $OUT"

# salin ke akar repo agar GitHub Pages menyajikannya di URL bersih
cp -f download/Penghitung-Bangunan.html Penghitung-Bangunan.html
