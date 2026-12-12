# GerakPulih — Konsep Kode

Peta kode untuk direview dan diperbarui. Baca ini dulu sebelum membuka berkas satu per satu.
Spesifikasi produk dan riwayat keputusan ada di `docs/Telerehabilitation_Project_Handoff.md`.

Terakhir diperbarui: 12 Desember 2026 (cabang `raihan/fitur-adl`).

---

## 1. Gambaran besar

```
 Webcam laptop
      │  frame 1280x720
      ▼
 tracker.py ── MediaPipe 21 titik + filter One-Euro + metrik (jitter, jerk, sudut, ROM, cubit, buka/tutup)
      │  payload per frame (dict)
      ▼
 session.py ── status sesi (siap → berjalan → jeda → selesai), waktu, repetisi
      │  memanggil
      ▼
 evaluator.py ── penilaian (fleksibilitas, kelancaran, kecepatan, akurasi) + teks umpan balik
      │  pesan "frame" JSON
      ▼
 server.py ── Starlette: WebSocket /ws (cadangan SSE /events), POST /cmd, API laporan
      │                         ▲
      │ ~30 pesan/dtk            │ perintah (mulai, jeda, pilih aktivitas, task_rep, ...)
      ▼                         │
 ┌───────────────┬──────────────┴───────┬──────────────────┐
 │ Laptop        │ HP (layar VR)         │ Laporan          │
 │ index.html    │ phone.html            │ report.html      │
 │ laptop.js     │ phone.js + vr.js      │ report.js        │
 │ (kendali sesi)│ + adl/logic.js        │ (grafik, CSV,    │
 │               │ + adl/scenes.js       │  cetak PDF)      │
 └───────────────┴──────────────────────┴──────────────────┘
                         │ sesi selesai
                         ▼
               reporting.py → data/sessions.jsonl + data/sessions/<id>.csv
```

Prinsip pembagian kerja:
- **Laptop (Python)** melihat tangan dan menilai. Semua angka klinis dihitung di sini.
- **HP (browser)** hanya menggambar dunia 3D dan menjalankan logika tugas (pintu terbuka, koin masuk).
  Saat tugas selesai, HP mengirim `task_rep` ke laptop.
- **Laporan** membaca berkas di `data/`. Tidak ada database.

## 2. Peta berkas

| Berkas | Tugas | Baris ± |
|---|---|---|
| `server.py` | Server web, thread kamera, siaran pesan ke semua klien, rute API | 430 |
| `tracker.py` | MediaPipe, penghalus, metrik per frame, penghitung buka-tutup, tangan demo | 280 |
| `gestures.py` | Gestur berbasis aturan: terbuka, kepalan, tunjuk, damai, cubit, jempol | 56 |
| `session.py` | Mesin status sesi, waktu, repetisi (tangan atau tugas), perekam | 178 |
| `evaluator.py` | **Daftar aktivitas** (`ACTIVITIES`), teks umpan balik (`FEEDBACK`), penilaian langsung | 320 |
| `rom_norms.py` | Tabel ROM normatif (Reese & Bandy, AAOS, AMA) | 110 |
| `reporting.py` | Simpan sesi, rekomendasi otomatis, CSV | 196 |
| `config.json` | Target dan ambang yang bisa diubah tanpa menyentuh kode | — |
| `static/js/vr.js` | Dunia 3D HP: tangan virtual, 4 aktivitas lama, HUD, stereo, giroskop, **registri modul** | 558 |
| `static/js/adl/logic.js` | **Logika 5 aktivitas ADL** (tanpa grafis, bisa dites di Node) | 205 |
| `static/js/adl/scenes.js` | **Tampilan 3D 5 aktivitas ADL** | 240 |
| `static/js/phone.js` | Tombol HP, koneksi, umpan balik di layar | 100 |
| `static/js/laptop.js` | Panel laptop: pilih aktivitas, mulai/jeda, grafik langsung | 180 |
| `tests/adl_logic.test.js` | Tes logika ADL (`node tests/adl_logic.test.js`) | 107 |

## 3. Format pesan

**Server → klien** (`type: "frame"`, sekitar 30 kali per detik):

```json
{
  "type": "frame", "tracking": true, "aspect": 1.78, "frame": [1280, 720],
  "landmarks": [[x, y, z], "... 21 titik, 0-1"],
  "gesture": "cubit",
  "metrics": {"jitter": 0.01, "jerk": 0.04, "mean_flex": 142, "state": "open",
              "pinch": 0.22, "angles": ["5 jari"], "rom": ["5 jari"], "index_tip": [x, y]},
  "hands": ["data per tangan, maks 2"],
  "eval": {"status": "ideal|stiff|jerky|unstable|idle|ready|paused", "title": "...", "sub": "...",
           "flex_pct": 92, "smooth_pct": 88, "speed_cms": 6.1, "accuracy": null},
  "session": {"sid": 4, "state": "running", "activity": "pintu", "reps": 3, "target_rep": 10,
              "elapsed": 41.2, "duration": 600}
}
```

**Klien → server** (`cmd`): `set_activity`, `start`, `pause`, `resume`, `stop`, `set_tolerance`,
`set_patient`, `recalibrate`, `reset_reps`, `raw_start`, `raw_stop`, `demo_mode`, `dismiss`, dan baru:

```json
{"cmd": "task_rep", "sid": 4, "n": 3}
```

`n` adalah jumlah kumulatif tugas selesai di sesi `sid`. Server memakai `max(lama, n)`, jadi pesan yang
terkirim dua kali atau dari sesi lama tidak menambah hitungan.

## 4. Koordinat dunia 3D

`vr.js` memetakan landmark webcam (0-1) ke dunia:

```
x = (lx - 0.5) * scale * aspek      kiri-kanan, sekitar -0.45 .. 0.45
y = -(ly - 0.5) * scale             bawah-atas, sekitar -0.25 .. 0.25
z = -lz * scale * aspek             kedalaman (perkiraan kasar dari MediaPipe)
```

Kamera di `z = 0.52` menghadap titik asal. `scale` default 0.5, bisa diubah di HP (Atur → Ukuran dunia).
Benda aktivitas diletakkan di bidang `z ≈ 0` supaya tangan bisa menyentuhnya. **Kedalaman (z) tidak dipakai
untuk logika** karena perkiraan z dari webcam tidak bisa diandalkan.

## 5. Dua jenis aktivitas

| | Aktivitas lama (melukis, memasak, gitar, balok) | Aktivitas ADL (pintu, sendok, mesin cuci, celengan, lanyard) |
|---|---|---|
| Kode 3D | langsung di `vr.js` (`buildProps`, `updateX`) | modul terpisah `adl/scenes.js` lewat `VRWorld.register` |
| Logika tugas | bercampur dengan grafis | `adl/logic.js`, murni, ada tes |
| Repetisi | buka-tutup tangan (tracker) | tugas selesai (`task_rep` dari HP) |
| Penanda di `evaluator.py` | — | `"rep_sumber": "tugas"` |

Aktivitas lama sengaja tidak diubah agar tidak bentrok dengan pekerjaan tim.

## 6. Aktivitas ADL (fitur baru)

Fitur tangan yang dipakai semua tugas dihitung sekali per frame di `vr.js → features()`:

| Fitur | Asal | Arti |
|---|---|---|
| `palm` | rata-rata titik 0, 5, 9, 13, 17 | posisi telapak |
| `pinchPt` | tengah titik 4 dan 8 | titik cubitan |
| `tip` | titik 8 | ujung telunjuk |
| `grip` | `metrics.state == "closed"` atau gestur kepalan | menggenggam |
| `pinch` | `metrics.pinch` < 0.30 (lepas bila > 0.50) | mencubit, dengan histeresis |
| `roll` | sudut vektor titik 0 → 9 di bidang layar, di-unwrap | putaran tangan (proksi pronasi/supinasi + deviasi) |

| Aktivitas | Urutan tugas (1 repetisi) | Melatih | Ambang utama (`logic.js → DEFAULTS`) |
|---|---|---|---|
| **Buka tutup pintu** | genggam gagang → putar pergelangan ≥ 25° (gagang tertekan) → geser tangan ke arah engsel sampai pintu ≥ 60° → kembalikan sampai ≤ 6° | genggaman, rotasi pergelangan, jangkauan | `unlockDeg`, `openDeg`, `closeDeg`, `grabDist` |
| **Makan dengan sendok** | pegang sendok (cubit/genggam) → ujung sendok masuk mangkuk → bawa ke target mulut tanpa miring > 35° | genggaman tripod, kontrol kemiringan, tangan ke mulut | `spillDeg`, `bowlR`, `mouthR` |
| **Putar tombol mesin cuci** | cubit tombol → putar pergelangan sampai penanda program yang menyala (±12°) → tahan 0,6 dtk | cubitan, rotasi terkontrol, berhenti tepat | `tolDeg`, `holdSec`, `gain` |
| **Menabung di celengan** | cubit koin di nampan → bawa ke lubang → lepas cubitan di zona lubang | cubitan halus, posisi, pelepasan terkontrol | `slotHalfW`, `slotH`, `pickDist` |
| **Memasukkan tali lanyard** | cubit ujung tali → lewati 6 lubang berurutan (lubang yang menyala) | cubitan bertahan, presisi lintasan | `holeR`, `patterns` |

Kejadian lain yang sudah dicatat oleh logika tetapi **belum dikirim ke laporan**: `spill` (sendok tumpah),
`miss` (koin meleset), `stage` (langkah tercapai). Lihat bagian 9.

## 7. Cara menambah aktivitas baru

1. **Logika** di `static/js/adl/logic.js`: tambah objek `{ create(opsi), step(s, f, dt) }` yang mengembalikan
   `{ events: [{type:"rep"}], hint: "teks" }`. Tambahkan ambangnya ke `DEFAULTS`.
2. **Tes** di `tests/adl_logic.test.js`: satu urutan gerakan yang benar (harus `rep`) dan satu yang salah.
3. **Tampilan** di `static/js/adl/scenes.js`: `VRWorld.register("nama", { build, reset, update, tick })`.
4. **Daftar** di `evaluator.py`: entri baru di `ACTIVITIES` (dengan `"rep_sumber": "tugas"`) dan `FEEDBACK`.
   Tombol di laptop muncul sendiri dari `/api/activities`. Ikon memakai nama Material Symbols.
5. Naikkan nomor `?v=` di `phone.html` agar HP tidak memakai berkas lama dari cache.

## 8. Menjalankan dan menguji

```bash
pip install -r requirements.txt
python server.py --demo           # tangan palsu, tanpa webcam
node tests/adl_logic.test.js      # tes logika ADL (butuh Node.js)
```

Tangan demo hanya membuka-menutup, jadi untuk mencoba tugas ADL secara utuh pakai webcam sungguhan.
Pengujian yang sudah dilakukan di cabang ini: 10/10 tes logika lulus, kelima adegan dirender di Chrome
headless dengan tangan demo, dan hitungan `task_rep` (termasuk pesan ganda dan sesi lama) dites di `session.py`.
**Belum diuji dengan webcam dan HP sungguhan.**

## 9. Catatan dan pekerjaan berikutnya

- [ ] Uji dengan webcam: cek apakah `roll` cukup stabil untuk pintu dan mesin cuci, atur `gain` dan ambang.
- [ ] Kalibrasi ambang ADL bersama fisioterapis (semua angka di `DEFAULTS` masih tebakan awal).
- [ ] Kirim `spill`, `miss`, dan waktu per tugas ke laptop supaya masuk laporan (mis. "akurasi tugas").
- [ ] Tingkat kesulitan adaptif: perkecil `tolDeg`/`slotHalfW`/`holeR` bila 3 tugas berturut-turut berhasil.
- [ ] Ganti benda primitif dengan model `.glb` (pintu, sendok, mesin cuci, celengan) bila sudah ada aset berlisensi.
- [ ] Bug lama (bukan dari cabang ini): HUD menampilkan `Rep 170/15` sebelum sesi dimulai karena
      hitungan buka-tutup tracker baru di-reset saat **Mulai latihan**. Untuk ADL sudah aman (hitungan tugas 0
      sampai sesi berjalan).
- [ ] `requirements.txt` belum memuat `websockets`; tanpa paket itu server otomatis jatuh ke SSE (tetap jalan).

## 10. Alur kerja Git

Kerjakan fitur di cabang sendiri, jangan langsung di `main`:

```bash
git checkout main && git pull
git checkout -b raihan/fitur-adl       # cabang pribadi
# ... ubah kode, commit ...
git push -u origin raihan/fitur-adl
```

Bila siap digabung, buka Pull Request `raihan/fitur-adl → main` di GitHub supaya tim bisa mereview.
