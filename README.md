# 🏙️ Penghitung Bangunan v2.1

Aplikasi untuk menghitung bangunan dari **peta OpenStreetMap / satelit langsung di aplikasi**, **foto udara**, atau **tangkapan layar Google Earth** — lengkap dengan **batas area (boundary) KML/KMZ & gambar manual**, **deteksi otomatis bernomor**, dan **ekspor Excel / PDF / KML / KMZ / CSV / PNG**.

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
| 🤖 Deteksi otomatis | Ambang Otsu (atap terang/gelap) + morfologi + connected-components; **angka tampil di atas tiap bangunan terdeteksi**; klik kotak untuk mengabaikan yang salah |
| 🌍 Kalibrasi geo | 2 titik lat/lon → luas m² akurat + koordinat tiap bangunan |
| 📏 Kalibrasi jarak | Skala m/px dari jarak yang diketahui (scale bar) |
| 🔢 Kisi (grid) | Jumlah bangunan per sel untuk hitung sistematis |
| 🎨 Penyesuaian | Kecerahan / kontras / saturasi; zoom-pan penuh (roda, cubitan, Spasi+geser) |
| 📤 **Ekspor semua data** | **Excel (XLSX)** 2 sheet · **PDF** (ringkasan + peta beranotasi + tabel) · **KMZ/KML** (batas + bangunan + GroundOverlay peta, langsung terbuka di Google Earth) · CSV · PNG beranotasi |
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

## 📖 Alur Kerja Singkat

1. **Mode Peta** (butuh internet) — pilih **OSM** (jalan & bangunan) atau **Satelit**, cari lokasi, perbesar ke level maksimal, lalu **📷 Ambil sebagai gambar kerja**. Geo terkalibrasi otomatis!
2. **Muat gambar** (alternatif) — screenshot Google Earth (Ctrl+V) / foto udara / tombol *Contoh*.
3. **Batas area** — impor KML/KMZ atau gambar manual; centang *"hitung hanya yang di dalam batas"*.
4. **Hitung** — pin manual dan/atau *Jalankan deteksi*; periksa angka di atas tiap bangunan, klik kotak yang salah untuk mengabaikan.
5. **Kalibrasi geo** (opsional untuk gambar non-peta) — klik 2 titik yang lat/lon-nya diketahui → luas m² + koordinat.
6. **Ekspor** — Excel, PDF, KMZ/KML, CSV, PNG.

---

## 🧭 Impor Boundary dari Google Earth

1. Di Google Earth (Pro/Web), buat polygon area.
2. Klik kanan → **Save Place As…** → simpan sebagai **KML** atau **KMZ**.
3. Di aplikasi: **Impor KML/KMZ** → pilih berkasnya.
4. Lakukan **Kalibrasi geo** agar batas tampil di atas gambar dan ikut diekspor kembali ke koordinat aslinya.

---

## ⚙️ Teknis

- **Deteksi**: grayscale → ambang Otsu (± sensitivitas) → dilasi+erosi → connected components (8-arah) → filter luas/rasio isi. Heuristik — cocok untuk atap dengan kontras jelas; untuk ketelitian tinggi gunakan hitung manual.
- **Peta**: ubin Web Mercator 256 px dari `tile.openstreetmap.org` (OSM) dan `server.arcgisonline.com` (Esri World Imagery), dimuat dengan `crossOrigin=anonymous` agar tangkapan peta bisa diekspor. Atribusi sumber selalu tampil di pojok.
- **XLSX/PDF/KMZ ditulis murni dengan JavaScript** (ZIP metode *store*, Office Open XML inline-string, PDF 1.4 Helvetica, KML 2.2 + GroundOverlay).
- **Impor KMZ**: pembaca ZIP sendiri; entri *deflate* didekompresi memakai `DecompressionStream('deflate-raw')` (Edge/Chrome 103+).
- Koordinat KML ekspor presisi ~1 cm pada skala screenshot (derajat desimal 7 angka).

## ⚠️ Catatan

- Hasil deteksi otomatis adalah **estimasi kandidat** — selalu periksa dan koreksi dengan mengklik kotak yang salah.
- Mode Peta memakai layanan publik (OSM/Esri/Nominatim) — gunakan secukupnya; deteksi/hitung/ekspor tetap berjalan offline.
- Untuk penghitungan resmi, perbesar peta ke zoom 18–19 sebelum mengambil gambar agar atap terlihat jelas.

---

## 📜 Versi

**v2.1** — 🗺️ Mode Peta: OpenStreetMap (peta jalan & bangunan) + satelit Esri World Imagery, pencarian lokasi, **ambil gambar kerja dari peta dengan kalibrasi geo otomatis**.
**v2.0** — batas area KML/KMZ + gambar manual, angka di atas tiap bangunan terdeteksi, ekspor Excel/PDF/KML/KMZ/CSV/PNG, installer Windows, ikon aplikasi.
**v1.0** — hitung manual + deteksi otomatis dasar.
