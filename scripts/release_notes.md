v1.3.3 — Empat trik engineering Mapflow, diterapkan penuh

Dipicu analisis video tutorial Mapflow+QGIS: keempat "rahasia akurasi" Mapflow kini ada di aplikasi ini.

## Yang baru
1. **Filter luas pada poligon FINAL (m², sadar-zoom)** — bukan hanya di komponen awal: poligon jadi kembali diverifikasi terhadap "Luas minimum/maksimum (m²)" di UI untuk mesin klasik SCP **dan** mode AI. Memangkas false positive di halaman kosong/pertanian.
2. **Pembersihan mask AI** — lubang interior mask YOLO diisi otomatis (BFS dari tepi) sehingga satu bangunan = satu poligon utuh, bukan blob berlubang.
3. **Ketegasan zoom** — di bawah zoom 17, kedua mesin (klasik & AI) kini meminta konfirmasi tegas: akurasi turun drastis di zoom rendah, berlaku juga untuk Mapflow.
4. **Ambang adaptif per-scene** — ketegasan ambang kontras mengikuti statistik luminansi citra lokal (standar deviasi), bukan angka tetap: scene rendah-kontras dilonggarkan, scene tajam diperketat. Ini kunci pembacaan atap gelap.

## Hasil uji (A/B terhadap v1.3.2)
| Uji | v1.3.2 | v1.3.3 |
|---|---|---|
| Kotagede z18 (klasik) | 92 | **100** |
| Depok, Sleman z17 (klasik) | 109 | **119** |
| Kotagede z18 (AI YOLOv8) | 845 | **843** (tanpa duplikat, distribusi luas identik — paritas) |

Smoke test: aplikasi termuat, runtime ONNX siap, tile peta 15/15, nol error konsol.

## Catatan
- Parameter "Luas minimum (m²)" (default 15) & "Luas maksimum (m²)" (2000) tetap bisa diubah di panel deteksi — isi 20 untuk perilaku persis Mapflow.
- Luas deteksi AI yang besar (ratusan m²) di kampung padat = mask klaster dari model; turunkan "Luas maksimum" bila ingin lebih selektif.

Aplikasi: satu file HTML ±33 MB, berjalan offline, AI YOLOv8s-seg INT8 tertanam. Buka langsung: https://zacrie85.github.io/penghitung-bangunan/
