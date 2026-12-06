v1.3.2 — Upgrade deteksi atap gelap

## Yang baru
- **Atap gelap kini terbaca**: kandidat gelap dihitung terhadap *bagian terang di sekitarnya* sehingga interior atap gelap ikut menjadi kandidat, bukan hanya tepinya.
- Pelonggaran kontras & homogenitas khusus sisi gelap (atap gelap di permukiman padat dikelilingi bayangan).
- Kandidat gelap otomatis saat pengguna hanya memberi sampel atap terang.
- **Pemecah barisan rumah deret**: blob memanjang dipotong pada sendi antar rumah, tiap potongan diverifikasi ulang penuh; evaluasi bertingkat 6 level erosi.
- **Hardening peta**: OSM resmi gagal dimuat → otomatis pindah ke OSM via CARTO (data sama); tile Esri ikut dipantau; pesan jelas bila jaringan memblokir (dialog login/kunci = milik jaringan, bukan aplikasi).

## Hasil uji lapangan
| Lokasi | v1.3.1 | v1.3.2 |
|---|---|---|
| Kotagede z18 (kampung padat, atap gelap) | 12 | **92** |
| Depok, Sleman z17 | 68 | **109** |

Keyakinan median 78–92%, waktu <1 detik.

## Fitur aplikasi
Satu file HTML (±31 MB, berjalan offline): peta satelit Esri + OpenStreetMap, mesin deteksi klasik "gaya SCP" dengan sampel pengguna, **mode AI YOLOv8-seg (ONNX INT8)** dengan gaya boundary poligon/OBB + dukungan model .onnx sendiri, boundary KMZ/KML, ekspor KML/KMZ/Excel, responsif HP.

## Cara pakai
Unduh `Penghitung-Bangunan.html` di bawah, buka di browser (Chrome/Edge terbaru), biarkan internet aktif untuk tile peta. Pilih mode deteksi, set boundary (impor KMZ/KML atau gambar manual), lalu *HITUNG BANGUNAN*.
