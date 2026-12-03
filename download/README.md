# 🏠 Penghitung Bangunan Otomatis

Aplikasi desktop ringan (berbasis HTML, tanpa instalasi) untuk **menghitung jumlah bangunan secara otomatis** dari citra udara — peta OpenStreetMap, peta satelit Esri World Imagery, foto udara/drone, maupun tangkapan layar Google Earth Pro. Bangunan hanya dihitung **di dalam boundary** yang Anda tentukan (impor KMZ/KML atau gambar manual), setiap bangunan diberi **nomor**, dan seluruh hasil dapat diekspor ke **Excel (.xlsx)**, **KML**, dan **KMZ**.

![Deteksi bangunan pada citra satelit](img/deteksi-satelit.png)

---

## ✨ Fitur

| Fitur | Keterangan |
|---|---|
| 🗺️ Peta dasar | OpenStreetMap (bangunan tampak jelas) dan Satelit Esri World Imagery, bisa diganti kapan saja |
| 📦 Impor boundary KMZ/KML | Membaca KMZ (zip berisi KML) dan KML dari Google Earth / Google My Maps / ArcGIS. Koordinat WGS84 dipetakan persis ke peta |
| ✏️ Boundary manual | Klik titik demi titik langsung di peta (Undo / Selesai / Batal tersedia) |
| 🧮 Hitung otomatis | Deteksi citra berbasis Computer Vision — mengenali atap **terang maupun gelap**, hanya dihitung di dalam boundary |
| 🔢 Nomor per bangunan | Setiap bangunan terdeteksi mendapat badge nomor di atasnya; nomor dipakai juga di hasil ekspor |
| ⚙️ Parameter | Sensitivitas deteksi, luas minimum & maksimum (m²) — memakai skala zoom (m/piksel) sehingga ukuran bangunan dihitung dalam meter sungguhan |
| 📷 Citra sendiri | Impor foto udara / tangkapan Google Earth, lalu georeferensi cepat dengan 2 titik koordinat |
| 🌐 Data OSM resmi | Mode alternatif: ambil poligon bangunan resmi OpenStreetMap (Overpass API) di dalam boundary — bukan tebakan, tapi data asli |
| 💾 Ekspor | Excel (.xlsx) berisi No, nama, Latitude, Longitude, Luas (m²), Panjang, Lebar, Keliling, Sumber, Zoom, Waktu + sheet Ringkasan; KML & KMZ berisi poligon tiap bangunan + boundary; CSV sebagai cadangan |

![Tampilan ponsel](img/tampilan-hp.png)

---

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
4. **Klik 🧮 HITUNG BANGUNAN** — aplikasi mengambil citra peta yang tampil, menganalisis objek berbentuk bangunan (atap terang & gelap), dan menampilkan poligon cyan + nomor untuk tiap bangunan **di dalam boundary**.
5. **Periksa & rapikan** — naikkan/turunkan *Sensitivitas*, ubah *Luas minimum/maksimum (m²)*, lalu hitung ulang bila perlu. Arahkan kursor ke poligon untuk melihat luas dan dimensinya.
6. **Ekspor** — 📗 Excel (.xlsx), 📄 KML, 🗺️ KMZ (poligon bangunan + boundary, koordinat sesuai peta), dan 📦 Boundary (KML).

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

## ⚠️ Catatan Akurasi

- Deteksi citra adalah **estimasi berbasis citra**: pepohonan lebat, bayangan panjang, atap yang menempel, dan kualitas citra dapat menyebabkan hitungan kurang/lebih. Gunakan *Sensitivitas* dan *Luas minimum (m²)* untuk menyesuaikan, dan lakukan pemeriksaan visual pada hasil.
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
