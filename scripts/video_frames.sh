#!/usr/bin/env bash
# Ekstrak frame berlabel waktu dari video Mapflow untuk analisis visual
set -euo pipefail
V="/home/z/my-project/upload/automatically Building Footprint digitization in qgis_MapFlow_ how to Auto digitize in qgis_gtt.mp4"
OUT=/home/z/my-project/scripts/frames
FONT=/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf
rm -rf "$OUT" && mkdir -p "$OUT"
# konteks awal + proses utama menit 6 dst (video 685 dtk)
for t in 045 120 210 300 360 385 410 435 460 485 510 535 560 585 610 635 660 680; do
  ffmpeg -v error -ss "$t" -i "$V" -frames:v 1 \
    -vf "scale=960:-1,drawtext=fontfile=$FONT:text='t=${t}s':fontsize=30:fontcolor=yellow:box=1:boxcolor=black@0.65:boxborderw=8:x=12:y=12" \
    -q:v 3 "$OUT/f_${t}.jpg" -y
done
ls -la "$OUT" | tail -3
