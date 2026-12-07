# 🏠 Penghitung Bangunan Otomatis

Aplikasi desktop ringan (berbasis HTML, tanpa instalasi) untuk **menghitung jumlah bangunan secara otomatis** dari citra udara — peta OpenStreetMap, peta satelit Esri World Imagery, foto udara/drone, maupun tangkapan layar Google Earth Pro. Bangunan hanya dihitung **di dalam boundary** yang Anda tentukan (impor KMZ/KML atau gambar manual), setiap bangunan diberi **nomor**, dan seluruh hasil dapat diekspor ke **Excel (.xlsx)**, **KML**, dan **KMZ**.

**v1.1 — Mesin Deteksi v2 (gaya SCP QGIS):** deteksi kini memakai klasifikasi terbimbing dengan *sampel latihan* + verifikasi bentuk bertingkat, sehingga **pohon, rumput, jalan, dan lahan kosong tidak lagi ikut terhitung** sebagai bangunan.

**v1.2 — AI Bentuk Bangunan + aplikasi anti-gagal-muat:** boundary hasil deteksi kini **benar-benar mengikuti bentuk bangunan** (kotak rapi 4 sudut, poligon L/T/U yang ortogonal, sudut yang terpotong vegetasi dipulihkan). Seluruh pustaka aplikasi (Leaflet, JSZip, SheetJS) **disematkan di dalam file** — tidak bergantung CDN lagi, sehingga peta pasti bisa dibuka; tersedia pula layer cadangan **OSM CARTO** bila tile.openstreetmap.org terblokir/lambat.

**v1.2.1 — Peta dasar OSM via CARTO sebagai utama:** server OSM resmi (OSMF) kini sering **menolak aplikasi dengan 403 "Access blocked"**. Layer utama menjadi **OpenStreetMap via CARTO** (data OSM yang sama, termasuk bangunan, CDN yang ramah aplikasi); OSM resmi tetap tersedia namun **diuji otomatis** — bila ditolak 403, aplikasi langsung pindah ke CARTO dengan notifikasi. Deteksi "dari peta saat ini" ikut dilindungi: tile OSM yang ditolak otomatis diganti tile CARTO.

**v1.3 — Mode AI YOLOv8 (jaringan saraf, tetap offline):** deteksi bangunan kini juga tersedia dengan **YOLOv8 segmentasi** yang berjalan langsung di browser (onnxruntime-web WASM — tanpa server, tanpa instalasi Python). Model bawaan dilatih khusus pada citra udara bangunan (lisensi MIT, dikuantisasi INT8 menjadi 11 MB); tersedia gaya boundary **poligon mengikuti bentuk atap** atau **Kotak Berorientasi (OBB)** yang berputar mengikuti arah atap, dan tombol **muat model .onnx sendiri** (hasil latihan pada Inria/SpaceNet/WHU, termasuk varian OBB dengan rotated-NMS).

![Deteksi bangunan pada citra satelit](img/deteksi-satelit.png)

---

## ✨ Fitur

| Fitur | Keterangan |
|---|---|
| 🗺️ Peta dasar | OpenStreetMap via **CARTO (utama, andal)**, OpenStreetMap resmi (diuji otomatis — bila server menolak 403 langsung pindah ke CARTO), dan Satelit Esri World Imagery. Seluruh pustaka disematkan di dalam file, jadi aplikasi tetap terbuka walau CDN diblokir |
| 📦 Impor boundary KMZ/KML | Membaca KMZ (zip berisi KML) dan KML dari Google Earth / Google My Maps / ArcGIS. Koordinat WGS84 dipetakan persis ke peta |
| ✏️ Boundary manual | Klik titik demi titik langsung di peta (Undo / Selesai / Batal tersedia) |
| 🧮 Hitung otomatis | **Mesin Deteksi v2** — klasifikasi terbimbing (atap **terang maupun gelap**) + verifikasi bentuk, hanya dihitung di dalam boundary |
| 🧠 AI YOLOv8 (ONNX) | Mode deteksi jaringan saraf **langsung di browser** (onnxruntime-web): model YOLOv8s-seg bangunan bawaan (INT8 11 MB, MIT, offline) + tile adaptif 640×640 + satelit Esri otomatis; gaya boundary **Poligon** (ikuti bentuk) atau **Kotak Berorientasi/OBB**; bisa memuat model .onnx sendiri (detect/seg/OBB, rotated-NMS, tersimpan di IndexedDB) |
| 🧪 Sampel latihan (gaya SCP) | Klik 2–5 contoh atap & bukan-bangunan (tanah/jalan/rumput) — mesin mengklasifikasi seluruh citra seperti plugin *Semi-Automatic Classification* di QGIS |
| 🤖 AI Bentuk Bangunan | Boundary menempel pada bentuk bangunan: kotak 4 sudut rapi (kaliper rect luas-minimum), poligon ortogonal untuk L/T/U, dan **pemulihan sudut yang terpotong** vegetasi/bayangan; dipilih otomatis lewat skor IoU piksel |
| 🔍 Verifikasi bentuk | Persegi-panjang (PCA), solidity, aspek rasio, kontras atap-vs-lingkungan, indeks vegetasi ExG (buang pohon/rumput), homogenitas interior — lahan kosong & kanopi ditolak |
| 🔢 Nomor per bangunan | Setiap bangunan terdeteksi mendapat badge nomor di atasnya; nomor dipakai juga di hasil ekspor |
| ⚙️ Parameter | Sensitivitas deteksi, luas minimum & maksimum (m²) — memakai skala zoom (m/piksel) sehingga ukuran bangunan dihitung dalam meter sungguhan; ambang kontras & jendela analisis ikut menyesuaikan zoom |
| 📷 Citra sendiri | Impor foto udara / tangkapan Google Earth, lalu georeferensi cepat dengan 2 titik koordinat |
| 🌐 Data OSM resmi | Mode alternatif: ambil poligon bangunan resmi OpenStreetMap (Overpass API) di dalam boundary — bukan tebakan, tapi data asli |
| 💾 Ekspor | Excel (.xlsx) berisi No, nama, Latitude, Longitude, Luas (m²), Panjang, Lebar, Keliling, **Jenis Atap**, **Keyakinan (%)**, Sumber, Zoom, Waktu + sheet Ringkasan; KML & KMZ berisi poligon tiap bangunan + boundary; CSV sebagai cadangan |

![Tampilan ponsel](img/tampilan-hp.png)

---

## 🧠 Mode AI — YOLOv8 (ONNX, jalan di browser)

Mode deteksi 🧠 menjalankan **jaringan saraf YOLOv8** langsung di browser melalui **onnxruntime-web (WASM SIMD)** — tanpa server dan tanpa instalasi Python; runtime (±11 MB) dan model (±11 MB) disematkan di dalam file aplikasi sehingga tetap berjalan offline.

- **Model bawaan** — YOLOv8s-**seg** kelas "building" (bobot: [flkennedy/YOLOv8s-building-segmentation-demo](https://huggingface.co/flkennedy/YOLOv8s-building-segmentation-demo), lisensi **MIT**) yang dilatih pada **citra udara bangunan** — bukan dataset umum seperti COCO — lalu dikuantisasi INT8 (45 MB → 11 MB); pada citra satelit nyata kualitasnya setara (26/27 bangunan tetap terdeteksi pada tile uji).
- **Gaya boundary** — pilih **Poligon** (mask mengikuti bentuk atap, termasuk L/T/U) atau **Kotak Berorientasi (OBB)**: kotak berluas-minimum yang **berputar mengikuti arah atap**, dihitung dengan *rotating calipers* dari mask.
- **Citra sumber otomatis** — mode AI memakai **Satelit Esri** saat mendeteksi dari peta (model dilatih pada citra udara, bukan peta jalan); mode citra terunggah tetap didukung.
- **Tile adaptif** — area deteksi dipecah menjadi tile bertumpang-tumpang lalu dinaikskala ke ±0,3 m/piksel (setara zoom 19) agar atap kecil tetap terbaca; deteksi antar-tile digabung dengan NMS.
- **Pakai model sendiri** — tombol *Muat model .onnx sendiri* menerima **YOLOv8 detect / segmentasi / OBB** (ekspor: `yolo export format=onnx imgsz=640`). Untuk OBB asli pilih jenis model *YOLOv8-OBB*: sudut kotak dibaca dari kanal sudut model dan digabung dengan *rotated NMS* (IoU poligon berputar). Model tersimpan di IndexedDB sehingga tidak perlu dimuat ulang.

> **Catatan dataset & OBB (jika ingin melatih sendiri):** bobot resmi `yolov8n-obb.pt` dilatih pada DOTA (pesawat, kendaraan, pelabuhan — **tanpa kelas bangunan**), jadi tidak bisa langsung dipakai untuk atap rumah. Latih ulang dengan dataset bangunan publik seperti **Inria Aerial Image Labeling**, **SpaceNet**, atau **WHU Building Dataset** (banyak tersedia di Roboflow Universe dan Hugging Face), lalu ekspor ke ONNX dan muat ke aplikasi. Model segmentasi bawaan aplikasi ini sebenarnya sudah menghasilkan *footprint* lebih detail daripada kotak OBB — gaya OBB disediakan untuk kebutuhan format kotak berputar.

## 🖥️ Cara Menjalankan di Windows

Tidak perlu instalasi apa pun:

1. **Cara tercepat** — klik dua kali file `Penghitung-Bangunan.html`. Aplikasi terbuka di browser (Edge/Chrome) dan langsung siap dipakai.
2. **Seperti aplikasi desktop** — klik dua kali `Jalankan-Aplikasi.bat`. Jika Microsoft Edge tersedia, aplikasi dibuka dalam jendela khusus (tanpa bilah alamat browser), terlihat seperti program Windows biasa.
3. Butuh koneksi internet saat memakai peta/satelit (tile peta dimuat daring). Untuk foto udara sendiri, fitur deteksi tetap bekerja setelah peta/citra termuat.

> Aplikasi juga bisa dipakai di Android/iPhone — buka file HTML-nya lewat browser ponsel; tampilan menyesuaikan layar.

---

## 🚀 Panduan Cepat

1. **Pilih peta dasar** — *OpenStreetMap* atau *Satelit Esri*.
2. **Pasang boundary**
   - Klik **📥 Impor KMZ/KML** dan pilih file batasan Anda (contoh: `contoh-boundary.kml` di repo ini), **atau**
   - Klik **✏️ Gambar Manual** → klik titik-titik di peta → **✅ Selesai**.
   - Peta otomatis menuju area boundary.
3. **Atur zoom** — perbesar hingga **zoom 18–19** agar bangunan terlihat jelas (indikator zoom di pojok kanan atas menampilkan skala m/piksel dan status: hijau = ideal).
4. **🧪 Beri sampel latihan (disarankan — ini kunci akurasi)** — klik **🟡 Atap Terang** lalu klik 2–5 contoh atap terang di peta; klik **⚫ Atap Gelap** untuk atap gelap; klik **🟢 Bukan Bangunan** lalu klik contoh tanah kosong, jalan, rumput, dan pohon. Tanpa sampel mesin klasik dipakai; dengan sampel, deteksi jauh lebih tepat.
5. **Klik 🧮 HITUNG BANGUNAN** — aplikasi mengambil citra peta yang tampil, mengklasifikasi & memverifikasi objek berbentuk bangunan, dan menampilkan poligon cyan + nomor untuk tiap bangunan **di dalam boundary**.
6. **Periksa & rapikan** — naikkan/turunkan *Sensitivitas*, ubah *Luas minimum/maksimum (m²)*, tambah sampel di area yang keliru, lalu hitung ulang bila perlu. Arahkan kursor ke poligon untuk melihat luas, dimensi, jenis atap, dan keyakinannya.
7. **Ekspor** — 📗 Excel (.xlsx), 📄 KML, 🗺️ KMZ (poligon bangunan + boundary, koordinat sesuai peta), dan 📦 Boundary (KML).

### Zoom yang disarankan

| Zoom | Skala ± | Kegunaan |
|---|---|---|
| ≤ 16 | ≥ 1,2 m/px | Terlalu kecil — deteksi tidak akurat (aplikasi memberi peringatan) |
| 17 | ± 1,2 m/px | Masih bisa, cocok untuk bangunan besar/perumahan padat |
| **18** | **± 0,6 m/px** | **Direkomendasikan** |
| 19 | ± 0,3 m/px | Paling akurat untuk bangunan kecil |

---

## 📷 Menghitung dari Foto Udara / Tangkapan Google Earth

1. Di Google Earth Pro, atur tampilan tegak (atas = utara), lalu simpan gambar (*File → Save → Save Image*) atau tangkap layar.
2. Di aplikasi: **🖼️ Impor Citra (PNG/JPG)** → citra muncul di peta.
3. Lakukan **georeferensi 2 titik** agar hasil memiliki koordinat sungguhan:
   - Klik **Klik di peta** baris **A** → klik lokasi titik A pada citra (pilih sudut/persimpangan yang jelas) → isi *latitude & longitude* titik A tersebut (bisa dibaca di Google Earth dengan meletakkan kursor di titik yang sama).
   - Ulangi untuk titik **B** di bagian lain citra (semakin jauh jarak A–B, semakin akurat).
   - Klik **✅ Terapkan Georeferensi** — aplikasi menampilkan resolusi hasil (m/piksel).
4. Klik **🧮 HITUNG BANGUNAN** — hasil, nomor, dan ekspor kini memakai koordinat nyata (bisa langsung dibuka di Google Earth).

## 🌐 Mode Data Bangunan OSM (Overpass)

Pilih mode **🌐 Data bangunan OSM resmi**, pasang boundary, lalu **HITUNG**. Aplikasi mengunduh poligon bangunan hasil pemetaan komunitas OpenStreetMap di dalam boundary — akurasi geometrinya tinggi (bukan perkiraan citra) dan bisa langsung diekspor. Cocok sebagai pembanding hasil deteksi citra. (Butuh koneksi ke layanan Overpass yang kadang sibuk; coba lagi bila gagal.)

---

## 🧪 Mesin Deteksi v2 — gaya plugin SCP (Semi-Automatic Classification) QGIS

Cara kerjanya mengadopsi alur plugin **Semi-Automatic Classification (SCP)** yang populer di QGIS, diadaptasi agar berjalan langsung di browser:

1. **Sampel latihan (ROI)** — seperti ROI di SCP: Anda memberi contoh spektrum untuk kelas *Atap Terang*, *Atap Gelap*, dan *Bukan Bangunan* (tanah, jalan, rumput, pohon). Setiap klik mengambil potongan 7×7 piksel di sekitar titik.
2. **Klasifikasi kelas-minimum** — setiap piksel citra dibandingkan ke model tiap kelas (rata-rata + simpangan fitur r, g, b, saturasi, kecerahan). Piksel hanya jadi kandidat bangunan bila **jelas lebih dekat ke kelas atap daripada ke bukan-bangunan**. Bila Anda tidak memberi contoh "Bukan Bangunan", aplikasi membuat model latarnya otomatis — tapi hasil terbaik selalu dengan sampel buatan Anda.
3. **Verifikasi bentuk bertingkat** — tiap kandidat diperiksa: fraksi vegetasi (indeks **ExG**), homogenitas interior, **persegi-panjang** via PCA (bangunan berbentuk kotak), *solidity* (convex hull), aspek rasio, **kontras interior vs lingkungan**, dan ukuran dalam meter berdasarkan skala zoom. Objek berbentuk kanopi, rumput, jalan memanjang, dan lahan kosong gugur di tahap ini.
4. **Pemecahan blob** — rangkaian bangunan yang menempel dipisah lewat erosi bertingkat agar hitungan lebih per-orang-huni.
5. **🤖 AI Bentuk Bangunan** — poligon mentah sering bergerigi/bersegitiga karena mask yang tergerus vegetasi atau bayangan. Modul ini mencoba beberapa kandidat bentuk (kotak via *rotating calipers*, poligon ortogonal "Manhattan" untuk L/T/U, kontur tersederhana), menilai masing-masing dengan **IoU piksel-akurat** terhadap inti bangunan plus uji kuadran (ada kuadran kosong = bukan kotak), lalu memilih yang terbaik. Hasilnya: atap berbentuk kotak selalu keluar sebagai kotak yang rapi — sudut yang terpotong dipulihkan mengikuti bangunan sebenarnya.

Hasil pengujian otomatis (scene sintetis: tanah bertekstur, rumput, pohon, jalan, bercak tanah): **12/12 atap terdeteksi, 0 deteksi palsu**; scene lahan kosong murni: **0 deteksi**; konsisten pada skala zoom 19/18/17. Uji AI Bentuk: kotak bersih → 4 sudut (IoU 0,91); bentuk L → poligon mengikuti L (IoU 0,72); kotak terpotong sudut → **dipulihkan menjadi kotak penuh** (bbox tepat sama dengan bangunan).

> Tips: hasil paling akurat diperoleh dengan 2–3 sampel per kelas **di area yang sama dengan target hitung**, lalu HITUNG. Bila ada area yang salah, tambahkan sampel di objek tersebut (mis. atap genteng merah yang terlewat → sampel Atap Terang di genteng itu) dan hitung ulang.

---

## ⚠️ Catatan Akurasi

- Deteksi citra adalah **estimasi berbasis citra**: bayangan bangunan yang panjang dan menempel, atap yang sangat menempel rapat, serta kualitas citra dapat menyebabkan hitungan kurang/lebih. Gunakan **sampel latihan**, *Sensitivitas*, dan *Luas minimum (m²)* untuk menyesuaikan, dan lakukan pemeriksaan visual pada hasil.
- Di permukaman sangat padat (ratusan bangunan dalam satu layar), nomor akan saling menumpuk — perbesar zoom atau hitung per bagian boundary.
- Mode **Data OSM (Overpass)** memberikan geometri resmi, namun kelengkapannya bergantung pada pemetaan di wilayah tersebut.
- Untuk pekerjaan resmi (perizinan, pajak & retribusi, sensus), selalu verifikasi hasil di lapangan.

## 🧰 Teknologi

- HTML + JavaScript murni dalam **satu file** (tanpa server, tanpa build)
- [Leaflet](https://leafletjs.com) 1.9 — peta & interaksi
- [JSZip](https://stuk.github.io/jszip/) — KMZ (baca & tulis)
- [SheetJS](https://sheetjs.com) — Excel .xlsx
- Basemap: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors · Citra: © Esri, Maxar, Earthstar Geographics

## 📁 Struktur Repo

```
├── Penghitung-Bangunan.html   ← aplikasi utama (klik dua kali untuk menjalankan)
├── Jalankan-Aplikasi.bat      ← pembuka mode jendela aplikasi (Edge)
├── contoh-boundary.kml        ← contoh boundary untuk dicoba
├── img/                       ← tangkapan layar untuk README
├── LICENSE
└── README.md
```

## 📄 Lisensi

[MIT](LICENSE) — bebas dipakai, dimodifikasi, dan didistribusikan. Peta & citra mengikuti ketentuan penyedianya masing-masing.

## 🗓️ Riwayat Versi

- **v1.3.3** — **Empat trik engineering Mapflow**: filter luas pada poligon FINAL (m² sadar-zoom, mesin klasik & AI) memangkas false positive; pembersihan mask AI (lubang interior diisi — satu poligon utuh per bangunan); ketegasan zoom (konfirmasi tegas di bawah z17 pada kedua mesin); **ambang adaptif per-scene** (ketegasan kontras mengikuti statistik luminansi citra — kunci atap gelap). Uji A/B: Kotagede z18 klasik **92→100**, Depok z17 **109→119**, AI Kotagede **843** (paritas dengan v1.3.2: 845, tanpa duplikat).
- **v1.3.2** — **Upgrade deteksi atap gelap**: kandidat gelap kini dihitung terhadap *bagian terang di sekitarnya* (integral image piksel terang) sehingga **interior atap gelap ikut menjadi kandidat, bukan hanya tepinya**; pelonggaran kontras & homogenitas khusus sisi gelap (dikelilingi bayangan); kandidat gelap otomatis saat pengguna hanya memberi sampel atap terang; **pemecah barisan rumah deret** (blob memanjang dipotong pada sendi antar rumah lalu tiap potongan diverifikasi ulang penuh); evaluasi bertingkat diperluas ke 6 level erosi. Uji lapangan: Kotagede z18 **12→92** bangunan (75 Gelap), Depok z17 **68→109** (102 Gelap), keyakinan median 84–92%, waktu <1 dtk.
- **v1.3.1** — Audit menyeluruh & stabilisasi: pembatas jumlah tile AI untuk area luas (maks 24 tile, resolusi menyesuaikan + notifikasi), tombol "pakai model bawaan lagi" setelah memuat model pribadi, perbaikan poligon persegi untuk model tanpa segmentasi; diverifikasi uji fungsional penuh (muat bersih tanpa error console, filter boundary 100%, KML valid, Excel OK, mesin klasik & AI & OBB).
- **v1.3.0** — Mode AI Jaringan Saraf: YOLOv8s-seg bangunan bawaan (INT8 11 MB, MIT) berjalan offline di browser via onnxruntime-web; tile adaptif + satelit Esri otomatis; gaya boundary Poligon atau Kotak Berorientasi (OBB, rotating calipers); dukungan model .onnx pengguna (detect/seg/OBB + rotated NMS) tersimpan di IndexedDB.
- **v1.2.1** — Layer utama OSM via CARTO (server OSMF menolak aplikasi dengan 403); probe otomatis: OSM resmi yang ditolak 403 langsung dialihkan ke CARTO + notifikasi; deteksi tile OSM 403 → fallback otomatis tile CARTO.
- **v1.2.0** — AI Bentuk Bangunan (boundary mengikuti bangunan: kaliper rect, poligon ortogonal L/T/U, pemulihan sudut terpotong, seleksi berbasis IoU+kuadran); semua pustaka disematkan inline (tidak bergantung CDN, aplikasi pasti terbuka); layer cadangan OSM CARTO + peringatan otomatis bila tile OSM gagal.
- **v1.1.0** — Mesin Deteksi v2 (gaya SCP QGIS): klasifikasi terbimbing berbasis sampel latihan (atap terang/gelap/bukan bangunan), verifikasi bentuk (PCA persegi-panjang, solidity, ExG vegetasi, kontras, homogenitas), pemecahan blob gabungan, parameter sadar-zoom; hasil kini menyertakan Jenis Atap & Keyakinan (%) di tooltip, Excel, dan KML/KMZ.
- **v1.0.0** — Rilis pertama: peta OSM + satelit, impor/ekspor KMZ-KML, boundary manual, deteksi citra terang/gelap dengan nomor, ekspor Excel/KML/KMZ, mode data OSM (Overpass), georeferensi citra 2 titik.


## Rilis ke GitHub

Repo sudah online di https://github.com/zacrie85/penghitung-bangunan (Pages: https://zacrie85.github.io/penghitung-bangunan/).
Untuk merilis versi baru (push + Release GitHub dengan aplikasi ±33 MB sebagai aset):
```
GH_TOKEN=github_pat_xxx bash scripts/publish_github.sh [nama-repo]
```

Token dibuat di GitHub → Settings → Developer settings → Fine-grained tokens
(Permissions: Contents read+write, Administration read+write). Alternatif:
`gh auth login` lalu `bash scripts/publish_github.sh`.
