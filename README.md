# 🏙️ Penghitung Bangunan v2.3

Aplikasi untuk menghitung bangunan dari **peta OpenStreetMap / satelit langsung di aplikasi**, **foto udara**, atau **tangkapan layar Google Earth** — lengkap dengan **batas area (boundary) KML/KMZ & gambar manual**, **deteksi otomatis bernomor** (Kotak sederhana + **ekstensi AI titik→bentuk atap, ala eCognition/OBIA**), **Mode Alur Kerja ala Roboflow** (Input → deteksi_ai → definisi_properti + visualisasi → tampilan_teks → Keluaran), dan **ekspor Excel / PDF / KML / KMZ / CSV / PNG**.

Dibuat sebagai **satu berkas HTML tanpa dependensi** (tanpa server, tanpa instalasi library) — semua pengolahan (deteksi, penulis XLSX/PDF/ZIP, pembaca KMZ) berjalan lokal di browser. Fitur deteksi/hitung/ekspor **100% offline**; hanya **Mode Peta** yang perlu internet (mengambil ubin peta).

---

## ✨ Fitur

| Fitur | Keterangan |
|---|---|
| 🗺️ **Peta OpenStreetMap** | Peta jalan + **bangunan** OSM langsung di aplikasi — geser, zoom roda/dua jari/tombol ± |
| 🛰️ **Peta Satelit** | Imaji satelit **Esri World Imagery** (Maxar) hingga zoom 19 — atap bangunan terlihat jelas |
| 🔎 Cari lokasi | Ketik nama tempat/alamat → langsung lompat ke lokasi (Nominatim) |
| 📷 **Ambil sebagai gambar kerja** | Tampilan peta (OSM/satelit) jadi gambar kerja sekali klik — **geo TERKALIBRASI otomatis** (luas m² akurat, langsung bisa ekspor KMZ/KML) |
| 🖼️ Sumber gambar lain | Unggah JPG/PNG, drag-drop, tempel **Ctrl+V** (screenshot Google Earth), atau gambar contoh bawaan |
| 🔵 **Batas area (boundary)** | **Impor KML/KMZ** (polygon hasil *Save Place As* Google Earth) atau **gambar poligon manual** (klik titik demi titik, Enter untuk menutup). Hanya bangunan **di dalam batas** yang dihitung; yang di luar ditandai abu-abu |
| 📍 Hitung manual | Pin per kategori (Rumah / Gedung / Lainnya), klik kanan hapus, Ctrl+Z urungkan |
| 🤖 Deteksi otomatis | **2 metode**: *Kotak sederhana* (ambang Otsu + morfologi + connected-components) dan **AI titik→bentuk atap (OBIA)** — titik benih di pucuk atap (prinsip deteksi pucuk sawit di eCognition) → region growing → **persegi mengikuti arah atap** + titik AI. **Angka tampil di atas tiap bangunan**; klik kotak untuk mengabaikan yang salah |
| 🌍 Kalibrasi geo | 2 titik lat/lon → luas m² akurat + koordinat tiap bangunan |
| 📏 Kalibrasi jarak | Skala m/px dari jarak yang diketahui (scale bar) |
| 🔢 Kisi (grid) | Jumlah bangunan per sel untuk hitung sistematis |
| 🎨 Penyesuaian | Kecerahan / kontras / saturasi; zoom-pan penuh (roda, cubitan, Spasi+geser) |
| 📤 **Ekspor semua data** | **Excel (XLSX)** 2 sheet · **PDF** (ringkasan + peta beranotasi + tabel) · **KMZ/KML** (batas + bangunan + GroundOverlay peta, langsung terbuka di Google Earth) · CSV · PNG beranotasi |
| 🔄 **Mode Alur Kerja (ala Roboflow)** | Alur langkah demi langkah seperti Workflow Roboflow: **Input (gambar) → deteksi_ai → definis_properti + visualisasi_kotak_pembatas → tampilan_teks → Keluaran**. Tiap node menyala saat selesai; keluaran: **output_image** (kotak cyan + label *"Bangunan terdeteksi: N"*), **jumlah_bangunan**, **prediksi** (JSON), **kesalahan_deteksi** — plus unduh Excel/PDF/KMZ |
| 🪟 Installer Windows | `Install.bat` membuat ikon di Desktop & Start Menu, membuka aplikasi dalam jendela tersendiri (Edge/Chrome app mode) |

---

## 🪟 Install di PC Windows

1. Unduh **`PenghitungBangunan-Windows.zip`** (dari [Releases](../../releases) atau folder repo ini).
2. Ekstrak seluruh isinya ke satu folder.
3. Klik dua kali **`Install.bat`** → ikon **"Penghitung Bangunan"** muncul di Desktop & Start Menu.
4. Buka dari ikon tersebut — aplikasi berjalan dalam jendela tersendiri, tanpa internet.

Uninstall: klik dua kali **`Hapus-Instalasi.bat`**.

> Tanpa install pun aplikasi bisa langsung dipakai: buka saja `PenghitungBangunan.html` di browser mana pun (Edge/Chrome/Firefox).

---

## 🚀 Pakai Tanpa Install (online)

Buka langsung: **https://zacrie85.github.io/penghitung-bangunan/** — atau unduh `PenghitungBangunan.html` dan klik dua kali.

---

## 🔄 Mode Alur Kerja (seperti di Roboflow)

Pernah membuat alur *Workflow* di app.roboflow.com — **Input → open_ai → definisi properti + visualisasi kotak pembatas → tampilan teks → Keluaran**? Aplikasi ini punya **Mode Alur Kerja** yang meniru pola tersebut, tetapi **100% offline tanpa API key / kredit**:

1. Buka tab **🔄 Mode Alur Kerja**.
2. Di node **Input**, tekan **📁 Unggah gambar** (atau **🧪 Gambar contoh**).
3. Atur node **deteksi_ai** (model *AI titik → bentuk atap* atau *Kotak sederhana*, mode atap, luas minimum).
4. Tekan **▶️ Jalankan Alur Kerja** — node berjalan berurutan dengan titik status (kuning = sedang proses, hijau = selesai):
   - **definis_properti** → merangkum `jumlah_bangunan`, deteksi otomatis, pin manual, status batas, luas total m².
   - **visualisasi_kotak_pembatas** → menggambar **kotak cyan bernomor** di tiap bangunan.
   - **tampilan_teks** → menampilkan label **"Bangunan terdeteksi: N"** di pojok kiri atas gambar.
5. Di node **Keluaran** ambil hasilnya: **output_image** (PNG), **jumlah_bangunan**, **prediksi** (JSON berisi kotak, luas m², koordinat), **kesalahan_deteksi**, serta Excel / PDF / KMZ.

---



## 📖 Alur Kerja Singkat

1. **Mode Peta** (butuh internet) — pilih **OSM** (jalan & bangunan) atau **Satelit**, cari lokasi, perbesar ke level maksimal, lalu **📷 Ambil sebagai gambar kerja**. Geo terkalibrasi otomatis!
2. **Muat gambar** (alternatif) — screenshot Google Earth (Ctrl+V) / foto udara / tombol *Contoh*.
3. **Batas area** — impor KML/KMZ atau gambar manual; centang *"hitung hanya yang di dalam batas"*.
4. **Hitung** — pin manual dan/atau *Jalankan deteksi* (pilih **Metode deteksi**: Kotak sederhana atau AI titik→bentuk atap); periksa angka di atas tiap bangunan, klik kotak yang salah untuk mengabaikan.
5. **Kalibrasi geo** (opsional untuk gambar non-peta) — klik 2 titik yang lat/lon-nya diketahui → luas m² + koordinat.
6. **Ekspor** — Excel, PDF, KMZ/KML, CSV, PNG.

---

## 🧭 Impor Boundary dari Google Earth

1. Di Google Earth (Pro/Web), buat polygon area.
2. Klik kanan → **Save Place As…** → simpan sebagai **KML** atau **KMZ**.
3. Di aplikasi: **Impor KML/KMZ** → pilih berkasnya. Batas **langsung terbaca** dan tampil sebagai **garis kuning (pratinjau)** di tengah gambar.
4. Lakukan **Kalibrasi geo** agar batas diproyeksikan **tepat di posisinya** (garis jadi biru) dan ikut diekspor kembali ke koordinat aslinya. (Jika gambar berasal dari *Ambil sebagai gambar kerja*, proyeksi terjadi otomatis.)

---

## ⚙️ Teknis

- **Deteksi**: grayscale → ambang Otsu (± sensitivitas) → dilasi+erosi. *Kotak sederhana*: connected components (8-arah) → filter luas/rasio isi. *AI titik→bentuk atap (OBIA)*: distance transform → **titik benih = puncak lokal** (ala deteksi pucuk sawit di eCognition) → **region growing** homogen per benih → **PCA** arah utama segmen → persegi mengikuti orientasi atap. Heuristik — cocok untuk atap dengan kontras jelas; untuk ketelitian tinggi gunakan hitung manual.
- **Peta**: ubin Web Mercator 256 px dari `tile.openstreetmap.org` (OSM) dan `server.arcgisonline.com` (Esri World Imagery), dimuat dengan `crossOrigin=anonymous` agar tangkapan peta bisa diekspor. Atribusi sumber selalu tampil di pojok.
- **XLSX/PDF/KMZ ditulis murni dengan JavaScript** (ZIP metode *store*, Office Open XML inline-string, PDF 1.4 Helvetica, KML 2.2 + GroundOverlay).
- **Impor KMZ**: pembaca ZIP sendiri; entri *deflate* didekompresi memakai `DecompressionStream('deflate-raw')`, **dengan fallback pembaca DEFLATE mandiri** sehingga tetap jalan di browser lama mana pun.
- **Tata letak**: panel kartu tanpa scroll ganda & header non-sticky agar menu **tidak saling menutupi** di layar sempit/sentuh; atribusi peta diangkat di atas bilah zoom agar tidak bertumpuk.
- Koordinat KML ekspor presisi ~1 cm pada skala screenshot (derajat desimal 7 angka).

## ⚠️ Catatan

- Hasil deteksi otomatis adalah **estimasi kandidat** — selalu periksa dan koreksi dengan mengklik kotak yang salah.
- Mode Peta memakai layanan publik (OSM/Esri/Nominatim) — gunakan secukupnya; deteksi/hitung/ekspor tetap berjalan offline.
- Untuk penghitungan resmi, perbesar peta ke zoom 18–19 sebelum mengambil gambar agar atap terlihat jelas.

---

## 📜 Versi

**v2.3** — 🔄 **Mode Alur Kerja ala Roboflow**: alur node langkah demi langkah **Input → deteksi_ai → definis_properti + visualisasi_kotak_pembatas → tampilan_teks → Keluaran** dengan titik status animasi · keluaran khas Roboflow: **output_image** (kotak cyan bernomor + label *"Bangunan terdeteksi: N"*), **jumlah_bangunan**, **prediksi** (JSON: kotak, luas m², koordinat, status batas), **kesalahan_deteksi** · unduh langsung PNG / JSON / Excel / PDF / KMZ dari node Keluaran — semua tetap 100% offline.
**v2.2** — 🧠 **Ekstensi AI titik→bentuk atap (OBIA ala eCognition)**: titik benih di pucuk atap → persegi mengikuti arah atap, nomor tetap di tiap bangunan · 🐛 **KMZ/KML kini langsung terbaca & tampil (pratinjau kuning)** sebelum kalibrasi geo, pembaca KMZ kompatibel browser lama (DEFLATE mandiri) · 🐛 tombol overlay peta/zoom tidak lagi "mati" karena pointer capture · 🧹 tata letak panel dirapikan (tidak ada menu tumpang tindih di layar sempit) · kartu **"Cara cepat (3 langkah)"**.
**v2.1** — 🗺️ Mode Peta: OpenStreetMap (peta jalan & bangunan) + satelit Esri World Imagery, pencarian lokasi, **ambil gambar kerja dari peta dengan kalibrasi geo otomatis**.
**v2.0** — batas area KML/KMZ + gambar manual, angka di atas tiap bangunan terdeteksi, ekspor Excel/PDF/KML/KMZ/CSV/PNG, installer Windows, ikon aplikasi.
**v1.0** — hitung manual + deteksi otomatis dasar.
