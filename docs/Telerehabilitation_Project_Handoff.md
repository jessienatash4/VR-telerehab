# Telerehabilitation System — Dokumen Serah-Terima Proyek

**Tagline:** Train. Practice. Recover from Home.
**Terakhir diperbarui:** 7 Desember 2026
**Tujuan dokumen:** dipakai untuk melanjutkan proyek di chat baru tanpa kehilangan konteks. Bagian 1 = spesifikasi alat/sistem. Bagian 2 = urutan progres dengan penanda **[selesai]**.

**Legenda status (Bagian 2):**
- `[selesai]` = sudah lengkap dan terverifikasi
- `[sedang]` = sudah dikerjakan sebagian
- `[belum]` = belum dimulai
- `[dibatalkan]` = diputuskan tidak dipakai

> Cara update: setelah satu butir benar-benar beres, ganti `[belum]` / `[sedang]` menjadi `[selesai]`. Tahap hanya boleh diberi `[selesai]` bila semua butir di dalamnya `[selesai]`.

---

# BAGIAN 1 — SPESIFIKASI ALAT DAN SISTEM

## 1.1 Ringkasan

Sistem telerehabilitasi untuk **pasien pasca stroke** yang melakukan latihan di rumah ("PR" setelah rehab di klinik). Pasien berlatih gerakan tangan dengan bantuan computer vision dan lingkungan VR. Sistem menilai kualitas gerakan (getar, patah-patah, rentang gerak), menyesuaikan latihan, dan menghasilkan laporan untuk tenaga medis (perawat/fisioterapis).

**Inti ide:** sebelum pasien memakai benda asli (misalnya pisau saat memasak), ia berlatih dulu di dunia virtual untuk melatih fleksibilitas dan ketepatan posisi gerakan, dengan umpan balik "tepat dan benar".

## 1.2 Skenario penggunaan

1. Setelah sesi rehab di klinik, pasien mendapat latihan rumah.
2. Di rumah, pasien duduk di depan laptop (webcam) dan memakai HP yang dipasang di holder VR (tipe cardboard) sebagai layar.
3. Webcam laptop membaca tangan pasien secara langsung (tanpa sarung tangan).
4. Titik-titik tangan dikirim ke HP, lalu ditampilkan sebagai tangan virtual 3D dalam aktivitas (melukis, memasak, gitar, menyusun balok, dll).
5. Sistem menilai gerakan dan menyesuaikan tingkat kesulitan.
6. Ringkasan progres dikirim ke perawat/fisioterapis.

## 1.3 Keputusan desain penting

| Keputusan | Status | Alasan |
|---|---|---|
| Tidak memakai sarung tangan bermarker warna | **Final** | Deteksi tangan langsung dengan MediaPipe, lebih sederhana dan lebih nyaman bagi pasien |
| Tracking dikerjakan lokal di laptop (Python) | Final untuk prototipe | Performa lebih stabil daripada di browser HP |
| HP berperan sebagai layar VR (stereo), bukan pemroses CV | Rencana | Hemat beban HP, latensi lebih terkontrol |
| Aktivitas pertama = melukis | Rencana | Fisika paling sederhana (kanvas datar, lintasan garis) |
| Standar gerakan dari rekaman template, bukan video YouTube mentah | Rencana | Bisa dibandingkan secara numerik; video YouTube hanya panduan visual |

Catatan: sketsa awal (poster/infografis) masih menampilkan Smart Glove dengan titik pelacak berwarna. Bagian itu **dibatalkan**; komponen lain sketsa (VR, computer vision, evaluasi, laporan) tetap berlaku.

## 1.3b Arsitektur sistem (target)

```
[Webcam laptop] -> [Python: MediaPipe + filter + metrik]
                         |
                         | WebSocket (JSON, ~30 Hz) via Wi-Fi yang sama
                         v
              [Browser di HP: Three.js, mode stereo VR]
                         |
        tangan virtual 3D + aktivitas (lukis/masak/gitar/blok)
                         |
              [Evaluasi + adaptasi tingkat kesulitan]
                         |
              [Laporan: dashboard perawat, ekspor CSV/PDF]
```

## 1.4 Spesifikasi hardware

Isi kolom "Punyaku" agar chat berikutnya tahu batasan perangkat.

| Komponen | Kebutuhan minimum (rekomendasi) | Punyaku |
|---|---|---|
| Laptop | CPU 4 core ke atas, RAM 8 GB, Python 3.9-3.12, tanpa GPU pun cukup untuk MediaPipe | [ISI: merek/tipe/CPU/RAM/OS] |
| Webcam | 720p, 30 FPS, fokus tetap atau autofokus baik | [ISI: bawaan/eksternal, tipe] |
| HP (layar VR) | Browser modern (Chrome/Safari), giroskop aktif, layar minimal ~5,5 inci | [ISI: tipe HP/OS/browser] |
| Holder VR | Tipe cardboard/headset HP (dua lensa), menyesuaikan ukuran HP | [ISI: tipe holder] |
| Jaringan | Laptop dan HP di Wi-Fi yang sama, idealnya 5 GHz, latensi lokal < 100 ms | [ISI: Wi-Fi/hotspot] |
| Pencahayaan | Terang, merata, latar polos di belakang tangan | [ISI: kondisi ruang uji] |
| Jarak tangan ke kamera | Sekitar 40-70 cm, telapak menghadap kamera | [ISI: hasil uji] |

## 1.5 Spesifikasi software/stack

| Lapisan | Teknologi | Status |
|---|---|---|
| Hand tracking | Python, MediaPipe Hands (`mediapipe==0.10.21`), OpenCV, NumPy | Ada (kode tertulis) |
| Server data | FastAPI atau Flask + WebSocket (disarankan FastAPI + `websockets`) | Rencana |
| Tampilan VR | HTML + Three.js, stereo effect / WebXR, DeviceOrientation (giroskop HP) | Rencana |
| Model tangan 3D | Tangan skeleton (bola + garis) dulu, lalu model rigged format `.glb` | Rencana |
| Aset aktivitas | Model 3D gratis berlisensi CC (kuas, kanvas, gitar, pisau, bahan masak, balok) | Rencana |
| Penyimpanan sesi | CSV dulu; database ringan (SQLite) bila perlu | Sebagian (CSV) |
| Dashboard perawat | Halaman web + grafik, ekspor CSV/PDF | Rencana |
| Opsional (gestur) | Repo `hand-gesture-recognition-using-mediapipe` (Apache 2.0), TensorFlow Lite | Dimiliki, belum dipakai |

## 1.6 Spesifikasi modul tracking (sudah ditulis)

**File utama:** `hand_tracker_barehand.py`

**Parameter MediaPipe:** `max_num_hands=1`, `model_complexity=1`, `min_detection_confidence=0.6`, `min_tracking_confidence=0.6`, resolusi kamera 1280x720. Frame di-flip (mirror) agar natural; label tangan dari MediaPipe sudah sesuai tampilan cermin.

**Output per frame:** 21 landmark (x, y, z) ternormalisasi, dihaluskan One-Euro filter (`mincutoff=1.0`, `beta=8.0`, `dcutoff=1.0`).

**Indeks landmark:** 0 = pergelangan; jempol 1-4; telunjuk 5-8; tengah 9-12; manis 13-16; kelingking 17-20. Ujung jari = `[4, 8, 12, 16, 20]`.

**Sendi untuk sudut fleksi (MCP, PIP, DIP/TIP):**
Jempol (2,3,4), Telunjuk (5,6,7), Tengah (9,10,11), Manis (13,14,15), Kelingking (17,18,19). Sudut dihitung di titik tengah; 180 derajat = lurus.

**Ukuran tangan (normalisasi):** jarak landmark 0 ke 9 dalam piksel.

**Metrik stabilitas (jendela `WINDOW=30` frame, sekitar 1 detik pada 30 FPS):**
- **Jitter** = rata-rata norma turunan kedua posisi mentah dibagi ukuran tangan. Tinggi = titik bergetar.
- **Jerk** = rata-rata norma turunan ketiga posisi ujung jari (setelah smoothing) dibagi ukuran tangan. Tinggi = gerakan patah-patah.
- **ROM** = sudut maksimum dikurangi sudut minimum tiap jari dalam jendela 3x`WINDOW` frame. Kecil = rentang gerak kurang.

**Penghitung repetisi buka-tutup:** rata-rata sudut 4 jari (tanpa jempol). Dianggap "closed" bila < `CLOSE_TH=110`, kembali "open" bila > `OPEN_TH=150` (hysteresis). Satu repetisi dihitung saat transisi closed ke open. **Ambang ini masih tebakan awal dan harus dikalibrasi.**

**Ambang klinis jitter/jerk:** belum ada. Harus ditentukan dari rekaman baseline (tangan sehat vs gerakan yang disimulasikan patah-patah). Angka saat ini hanya angka relatif, bukan nilai klinis.

**Kontrol:** `s` mulai/stop rekam CSV, `c` reset repetisi, `q` keluar.

**Skema CSV (satu baris per frame):**
`t`, `lm0_x, lm0_y, lm0_z, ... lm20_x, lm20_y, lm20_z` (63 kolom), `jitter`, `jerk`, `mean_flex`, `reps`, `ang_Jempol, ang_Telunjuk, ang_Tengah, ang_Manis, ang_Kelingking`, `rom_Jempol, rom_Telunjuk, rom_Tengah, rom_Manis, rom_Kelingking`.

**Batasan yang diketahui:**
- Tangan kaku/mengepal (umum pada pasien stroke) dapat menurunkan akurasi landmark.
- Jari yang saling menutup saat menggenggam menggeser titik.
- Nilai z hanya perkiraan relatif, bukan jarak nyata.
- Cahaya buruk atau latar ramai menurunkan akurasi.

## 1.7 Spesifikasi modul web/VR (rencana)

**Protokol pesan WebSocket (usulan):**
```json
{
  "t": 1733456789.123,
  "hand": "Right",
  "conf": 0.97,
  "landmarks": [[x, y, z], ... 21 titik ...],
  "metrics": {"jitter": 0.0123, "jerk": 0.0456, "mean_flex": 142.3,
              "reps": 5, "angles": [..5..], "rom": [..5..]}
}
```
- Laju kirim target: sekitar 30 Hz.
- Target latensi ujung-ke-ujung: di bawah 100 ms (di atas itu VR terasa tidak nyaman).
- Sisi HP: render stereo dua mata, orientasi kepala dari giroskop, pemetaan koordinat webcam ke ruang 3D virtual (perlu kalibrasi skala dan posisi).
- Tahap tampilan tangan: (1) titik + garis, (2) model tangan `.glb` yang digerakkan dari landmark.

## 1.8 Aktivitas VR

| Aktivitas | Melatih | Prioritas | Catatan |
|---|---|---|---|
| Melukis | Kontrol gerak dan presisi (genggam kuas, lintasan garis) | 1 (pertama) | Kanvas datar, skor ketepatan lintasan dan kehalusan |
| Menyusun balok | Genggam-lepas, koordinasi tangan-mata | 2 | Fisika sederhana, mudah dideteksi |
| Memasak | Gerakan fungsional sehari-hari (memotong, memegang) | 3 | Pisau virtual dulu sebelum benda asli; butuh deteksi kontak |
| Gitar | Koordinasi dan fleksibilitas jari | 4 | Butuh pemetaan posisi jari ke senar/fret |
| Aktivitas lain (menulis, dll) | Variasi | 5 | Setelah pola kerja terbukti |

## 1.9 Evaluasi dan adaptasi latihan (aturan awal)

- ROM di bawah ambang: ulangi latihan dengan target gerak lebih kecil dan bertahap.
- Jerk tinggi (patah-patah): turunkan kecepatan tugas, beri umpan balik gerakan halus.
- Jitter tinggi: periksa kualitas tracking dulu (cahaya, jarak) sebelum menilai pasien.
- Hasil baik berturut-turut: naikkan kompleksitas aktivitas.
- Umpan balik ke pasien: "gerakan tepat dan benar", "rentang gerak kurang", "kecepatan rendah", "gerakan patah-patah" (sesuai sketsa).

## 1.10 Laporan untuk tenaga medis

- Grafik progres per sesi: fleksibilitas (ROM), akurasi, jitter/jerk.
- Ringkasan: total sesi, durasi rata-rata, peningkatan, jumlah repetisi.
- Rekomendasi otomatis (misalnya lanjut ke aktivitas lebih kompleks).
- Tombol kirim/ekspor laporan ke perawat (CSV/PDF dulu).

## 1.11 Standar gerakan dan konten tutorial

- Standar = template koordinat dari rekaman gerakan yang benar (sendiri atau fisioterapis), dibandingkan dengan gerakan pasien.
- Video YouTube dipakai sebagai panduan visual (embed), bukan sebagai standar numerik. Periksa lisensi, dan lebih baik minta video dari fisioterapis mitra.
- Nilai ROM normal dan target klinis harus berasal dari literatur dan dikonfirmasi tenaga medis.

## 1.12 Etika dan keselamatan

- Prototipe diuji pada relawan sehat dulu. Uji pada pasien sungguhan memerlukan persetujuan etik dan pendampingan tenaga medis.
- Sistem ini alat bantu latihan dan pemantauan, bukan alat diagnosis.
- Data sesi (video/koordinat) bersifat data kesehatan: simpan lokal, minta persetujuan pengguna.
- Sesi VR sebaiknya singkat dan duduk, untuk mengurangi risiko mual dan jatuh.

## 1.13 Keputusan yang masih terbuka

1. Arsitektur final: laptop ke HP (rencana prototipe) atau semuanya di browser HP (MediaPipe web).
2. Spesifikasi perangkat pasti (isi tabel 1.4).
3. Target akhir: demo lomba/laporan atau uji coba nyata.
4. Sumber standar gerakan: rekaman sendiri atau dari fisioterapis mitra.
5. Gerakan latihan dasar yang dipilih (usulan: buka-tutup tangan, pinch jempol-telunjuk, fleksi-ekstensi pergelangan).

## 1.14 Inventaris berkas

| Berkas | Fungsi | Status |
|---|---|---|
| `hand_tracker_barehand.py` | Tracker tangan kosong + metrik + CSV (versi yang dipakai) | Aktif |
| `hand_tracker.py` | Versi dengan marker warna sarung tangan | Dibatalkan (arsip) |
| `Handtracker2.py` | Contoh minimal MediaPipe milikmu | Referensi |
| `GerakPulih_Final.zip` (folder `telerehab/`: `server.py`, `session.py`, `tracker.py`, `gestures.py`, `evaluator.py`, `reporting.py`, `config.json`, `static/index.html`, `phone.html`, `report.html`, `static/js/*`, `tools/analyze_baseline.py`) | Paket lengkap: server, sesi, penilaian, gestur, 4 aktivitas VR, laporan | Aktif; lolos tes mode demo di sandbox, belum diuji dengan webcam/HP sendiri |
| Repo `hand-gesture-recognition-using-mediapipe` (app.py, notebook, model .tflite/.hdf5, keypoint.csv) | Pengenal gestur dan pipeline pelatihan MLP | Dimiliki, belum dipakai |
| Poster/infografis Telerehabilitation System (2 versi) | Sketsa konsep | Referensi (bagian glove dibatalkan) |

---

# BAGIAN 2 — URUTAN PROGRES

**Perkiraan posisi saat ini:** sekitar 25-30% menuju prototipe demo. Tracking sudah tertulis tetapi belum diverifikasi di laptop.

## Tahap 0 — Konsep dan sketsa — **[selesai]**
- [selesai] Sketsa sistem (poster/infografis) dan alur: webcam, tracking, VR, evaluasi, laporan
- [selesai] Tentukan fungsi utama: latihan di rumah pasca stroke
- [selesai] Putuskan tidak memakai sarung tangan (tracking tangan kosong)
- [selesai] Daftar aktivitas target: melukis, memasak, gitar, menyusun balok

## Tahap 1 — Validasi tracking lokal — **[sedang]**
- [selesai] Tulis script tracking: 21 landmark, smoothing, jitter, jerk, sudut jari, ROM, repetisi, rekam CSV (`hand_tracker_barehand.py`)
- [selesai] Tulis versi marker sarung tangan (`hand_tracker.py`), kini diarsipkan
- [belum] Install dependensi dan jalankan script di laptop sendiri tanpa error
- [belum] Isi tabel spesifikasi hardware (bagian 1.4)
- [belum] Cek stabilitas visual: titik tidak melompat saat tangan diam
- [belum] Rekam baseline tangan sehat (3-5 rekaman per gerakan)
- [belum] Rekam simulasi gerakan patah-patah dan gerakan kaku sebagai pembanding
- [belum] Kalibrasi ambang `CLOSE_TH`, `OPEN_TH`, serta batas jitter dan jerk dari data rekaman
- [belum] Tetapkan 3 gerakan latihan dasar
- [belum] Uji di berbagai kondisi cahaya dan jarak, catat batas kerja

## Tahap 2 — Jembatan data laptop ke HP — **[sedang]**
- [selesai] Putuskan arsitektur final: laptop memproses CV, HP hanya menampilkan (satu server melayani dua halaman)
- [sedang] Server WebSocket FastAPI mengirim JSON per frame (`telerehab/server.py` + `tracker.py` tertulis; lolos tes mode demo di sandbox: sekitar 27 pesan/dtk; belum diuji dengan webcam di laptop sendiri)
- [sedang] Halaman HP menampilkan tangan 3D real-time (`static/phone.html`; belum diuji di HP sungguhan)
- [sedang] Halaman laptop: video tracking, jitter, jerk, sudut jari, repetisi (`static/laptop.html`; belum diuji di browser laptop sendiri)
- [belum] Uji koneksi laptop-HP di jaringan yang sama (mulai dengan `python server.py --demo`)
- [belum] Ukur latensi; target di bawah 100 ms
- [sedang] Tangani putus-sambung dan tangan hilang dari frame (auto-reconnect dan pesan status sudah ada; belum diuji lapangan)

## Tahap 3 — Tangan virtual 3D dan mode VR — **[belum]**
- [sedang] Setup Three.js: skeleton tangan (bola + tulang silinder) dari 21 landmark (sudah ada di `phone.html`, belum diuji; kalibrasi pemetaan ruang masih kasar)
- [belum] Kalibrasi pemetaan koordinat webcam ke ruang 3D (skala, posisi, sumbu)
- [sedang] Mode stereo dua mata untuk holder VR HP (tombol Mode VR split sudah ada; tanpa koreksi distorsi lensa)
- [belum] Orientasi kepala dari giroskop HP
- [belum] Ganti skeleton dengan model tangan rigged `.glb`
- [belum] Demo inti: tangan asli bergerak, tangan virtual di HP ikut bergerak

## Tahap 4 — Aktivitas pertama: melukis — **[belum]**
- [belum] Siapkan aset 3D: kanvas, kuas, palet (lisensi CC)
- [belum] Deteksi genggam (pinch/grip) untuk memegang kuas
- [belum] Gambar goresan dari posisi ujung kuas di kanvas
- [belum] Skor: ketepatan lintasan, kehalusan, waktu
- [belum] Umpan balik visual "gerakan tepat dan benar"

## Tahap 5 — Standar gerakan dan konten tutorial — **[belum]**
- [belum] Tentukan sumber standar (rekaman sendiri atau fisioterapis)
- [belum] Rekam dan simpan template koordinat gerakan yang benar
- [belum] Buat perbandingan gerakan pasien vs template (jarak/similaritas)
- [belum] Kumpulkan referensi literatur untuk ROM dan target klinis
- [belum] Embed video tutorial pendukung dan cek lisensinya
- [belum] Validasi standar bersama tenaga medis

## Tahap 6 — Evaluasi, adaptasi, laporan — **[belum]**
- [belum] Aturan adaptasi sederhana (bagian 1.9)
- [belum] Penyimpanan sesi (CSV/SQLite)
- [belum] Dashboard perawat: grafik progres per sesi
- [belum] Ekspor laporan (CSV/PDF) dan tombol kirim ke perawat
- [belum] Rekomendasi otomatis di laporan

## Tahap 7 — Aktivitas tambahan dan uji pengguna — **[belum]**
- [belum] Aktivitas menyusun balok
- [belum] Aktivitas memasak (pisau virtual sebelum benda asli)
- [belum] Aktivitas gitar
- [belum] Polesan antarmuka dan petunjuk penggunaan untuk pasien
- [belum] Uji dengan relawan sehat
- [belum] Uji dengan fisioterapis; perizinan etik bila melibatkan pasien
- [belum] Opsional: latih pengenal gestur (repo hand-gesture-recognition) untuk mengenali gerakan latihan

---

# LOG PEMBARUAN (snapshot terkunci)

| Tanggal | Perubahan | Status setelahnya |
|---|---|---|
| 6 Des 2026 | Konsep final tanpa sarung tangan; `hand_tracker_barehand.py` ditulis; roadmap 8 tahap disusun; dokumen ini dibuat | Tahap 0 `[selesai]`, Tahap 1 `[sedang]`, Tahap 2-7 `[belum]` |
| 6 Des 2026 (Tahap 2) | Dibuat paket `Telerehab_Stage2.zip`: server FastAPI + WebSocket + stream MJPEG, halaman laptop, halaman HP (Three.js lokal, mode VR split), mode `--demo`. Tes sandbox lolos (halaman, video, WebSocket sekitar 27 pesan/dtk, reset repetisi) | Tahap 2 `[sedang]`; beberapa butir Tahap 3 `[sedang]` |
| 7 Des 2026 | Paket final: sesi latihan (mulai/jeda/selesai), evaluator terhubung, gestur berbasis aturan, 4 aktivitas VR (melukis, memasak, gitar, balok), stereo + koreksi lensa + giroskop (butuh HTTPS), laporan + ekspor CSV/cetak, rekam baseline + `analyze_baseline.py`, transport WebSocket dengan cadangan SSE. Tes sandbox lolos (mode demo, Chromium headless). Belum ada uji webcam/HP nyata | Tahap 2 dan 3: butir kode `[sedang]` (menunggu uji perangkat); Tahap 4-7 sebagian kode ada tetapi belum diverifikasi |
| 6 Des 2026 (penutupan sesi) | Tidak ada hasil uji baru dari laptop, jadi tidak ada butir yang berubah status | Sama seperti baris di atas |

**Snapshot saat sesi ditutup:**
- Yang sudah ada: kode tracking (landmark, smoothing, jitter, jerk, sudut jari, ROM, repetisi, CSV), spesifikasi lengkap, roadmap.
- Yang belum terbukti: script belum dikonfirmasi jalan di laptop, ambang belum dikalibrasi, tabel hardware (1.4) belum diisi.
- Butir berikutnya persis: pasang dependensi (Python 3.9-3.12), jalankan `python server.py --demo`, buka `/phone` di HP, konfirmasi tangan 3D muncul; lalu jalankan dengan webcam. Kemudian rekam baseline dan kalibrasi ambang.

Setiap kali selesai satu butir, tambahkan satu baris baru di tabel log ini lalu ubah `[belum]` menjadi `[selesai]` di Bagian 2.

---

# LANGKAH PALING DEKAT (kerjakan ini dulu)

1. Jalankan `hand_tracker_barehand.py` dan pastikan jalan tanpa error.
2. Isi tabel hardware (bagian 1.4).
3. Rekam baseline tangan sehat dan simulasi patah-patah.
4. Beri tahu hasilnya, lalu lanjut ke Tahap 2 (server WebSocket + halaman Three.js di HP).

---

# PROMPT UNTUK MELANJUTKAN DI CHAT BARU

Salin teks berikut dan lampirkan file ini serta `hand_tracker_barehand.py`:

> Aku melanjutkan proyek Telerehabilitation System untuk pasien pasca stroke (tracking tangan kosong dengan MediaPipe, HP sebagai layar VR, aktivitas lukis/masak/gitar, laporan ke perawat). Dokumen terlampir berisi spesifikasi dan progres. Status terakhir: Tahap 1 `[sedang]`. Tolong baca dokumen dulu, lalu bantu aku mengerjakan butir `[belum]` berikutnya sesuai urutan, dan jangan lompat tahap. Berikut hasil terbaru dariku: [tulis hasil uji/error di sini].
