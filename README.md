# GerakPulih - Telerehabilitasi tangan pasca stroke

Webcam laptop membaca tangan (MediaPipe), laptop menilai gerakan, HP menampilkan tangan virtual 3D dan aktivitas VR (mode stereo untuk holder cardboard), perawat/fisioterapis mendapat laporan.

## Pasang dan jalankan (VS Code)
Butuh **Python 3.10 - 3.12** (MediaPipe 0.10.21 tidak mendukung 3.13 ke atas).

    python -m venv .venv
    .venv\Scripts\activate          (Windows)   |   source .venv/bin/activate   (Mac/Linux)
    pip install -r requirements.txt
    python server.py --demo         # tes tanpa webcam (tangan palsu)
    python server.py                # webcam laptop    (--cam 1 untuk webcam lain)
    python server.py --https        # wajib bila ingin giroskop HP (lihat bawah)

Atau klik dua kali `jalankan.bat` (Windows) / `./jalankan.sh`. Di VS Code: menu Run and Debug sudah berisi 3 konfigurasi.

## Alamat
| Perangkat | Alamat |
|---|---|
| Laptop | http://localhost:8000/ |
| HP | alamat `/phone` yang dicetak server (satu Wi-Fi dengan laptop) |
| Laporan | http://localhost:8000/report |

Jika HP tidak bisa membuka: izinkan firewall (jaringan pribadi); Wi-Fi kampus sering memblokir antar perangkat, pakai hotspot HP atau Mobile Hotspot laptop.

## Giroskop dan HTTPS
Chrome/Safari hanya mengaktifkan sensor gerak di HTTPS. Jalankan `python server.py --https`, buka alamat HP yang tercetak, pilih Lanjutkan pada peringatan sertifikat (sertifikat dibuat otomatis di `data/cert`). Tanpa HTTPS, mode VR tetap jalan: geser jari untuk melihat sekeliling.

## Alur pemakaian
1. Laptop: isi kode pasien, pilih aktivitas, atur "Target fleksibilitas", tekan **Mulai latihan**.
2. HP: buka `/phone`, pasang di holder, ketuk **Mode VR** (ketuk dua kali untuk keluar). Atur jarak mata dan koreksi lensa lewat tombol Atur.
3. Selesai: ringkasan + rekomendasi otomatis muncul; data tersimpan di `data/sessions*`. Buka **Laporan** untuk grafik, ekspor CSV, cetak/simpan PDF.

## Aktivitas VR
- Melukis: ikuti garis biru dengan ujung telunjuk (skor akurasi garis).
- Memasak: setiap repetisi buka-tutup memotong satu irisan wortel.
- Gitar: ujung jari menyala di senar/fret yang ditekan (rentang regangan jari).
- Balok: cubit jempol-telunjuk untuk mengambil balok, lepas untuk meletakkan/menumpuk.

## Batas sudut (ROM normatif)
`rom_norms.py` berisi tabel ROM dewasa (Reese & Bandy 2002, AAOS 1965, AMA 1993). Target fleksi latihan = batas PIP x `target_fraction`. Atur di `config.json` bagian `"rom"`: `source` (`reese_bandy_2002` / `aaos_1965` / `ama_1993`), `target_fraction` (0-1), `conservative` (rentang "35 sampai 40" memakai batas bawah). Isi `calibration.target_flexion_deg` bila fisioterapis ingin angka manual (menimpa tabel). Sesi menyimpan `rom_sendi` (puncak vs batas normatif per sendi). Hanya sendi tangan yang terukur webcam; bahu, siku, pergelangan, dan tungkai ada di tabel sebagai rujukan saja.

## Kalibrasi (WAJIB sebelum dipakai menilai pasien)
Semua ambang adalah angka awal. Di halaman laptop, kartu "Rekam data baseline": rekam 3-5x tiap jenis (sehat-buka-tutup, sehat-diam, sim-patah), lalu `python tools/analyze_baseline.py`. Salin saran ke `config.json` (jitter/jerk) dan `CLOSE_TH`/`OPEN_TH` di `tracker.py`. Target klinis harus dikonfirmasi fisioterapis.

## Berkas
server.py (server+API) · session.py (mesin sesi) · tracker.py (MediaPipe, metrik) · gestures.py (gestur) · evaluator.py (penilaian) · rom_norms.py (batas sudut) · reporting.py (simpan/laporan/rekomendasi) · config.json · static/ (index=laptop, phone, report, js/vr.js adegan 3D) · tools/analyze_baseline.py

## Keamanan dan etika
Alat bantu latihan, bukan alat diagnosis. Uji ke relawan sehat dulu; pasien sungguhan butuh persetujuan etik dan pendampingan tenaga medis. Data sesi = data kesehatan, tersimpan lokal di `data/`. Sesi VR singkat, sambil duduk.

## Terapi cermin virtual (adjunct)
Aktivitas kelima. Sisi sehat dipilih di kartu "Terapi cermin" (sebelum sesi) dan menjadi sumber gerak; avatar sisi terdampak digambar di HP/VR sebagai bayangan cermin terhadap garis tengah (`mirror.midline_x`). Tugas bergantian tiap `reps_per_task` repetisi: buka-tutup tangan, angkat-turunkan lengan, sentuh titik, putar kenop. Poin diberikan per repetisi sesuai tempo (lambat/bebas); bintang bila sisi terdampak yang asli (jika terlihat webcam) mulai ikut bergerak, bonus bila latensinya membaik. Metrik disimpan di `mirror` pada data sesi: poin, bintang, latensi onset median, simetri, kesempatan vs ikut bergerak.

Catatan penting:
- Hanya sisi sehat yang andal. Sisi terdampak tidak dipaksa dan tidak dinilai benar/salah; bila tidak terlihat, tidak ada ukuran dari sisi itu.
- Cek label kiri-kanan: angkat tangan kanan dan lihat chip "Tangan" di laptop. Bila terbalik, set `mirror.swap_handedness` ke `true` di `config.json`.
- Kenop diukur dari rotasi garis buku jari di gambar, jadi paling akurat bila lengan bawah mengarah ke kamera. Semua ambang gerak (`move_thr`, `quiet_thr`, dsb.) di `mirror.py` adalah angka awal yang perlu dikalibrasi.
- Bila avatar terlihat seperti tangan sisi yang sama (bukan bayangan), ubah `flipAvatar` ke `true` di `static/js/vr.js`.
- Skrining neglect/gangguan visuospasial oleh terapis sebelum mulai; hentikan bila pusing, mual, atau bingung.
