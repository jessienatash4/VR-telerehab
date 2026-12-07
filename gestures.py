"""
gestures.py - pengenal gestur tangan berbasis aturan (tanpa model tambahan).

Masukan : koordinat 21 landmark dalam PIKSEL (x, y) agar jarak tidak terdistorsi aspek layar.
Keluaran: (nama_gestur, rasio_cubit)

Nama gestur: terbuka, kepalan, tunjuk, damai, cubit, jempol, lainnya.
rasio_cubit = jarak ujung jempol-telunjuk dibagi ukuran tangan (pergelangan ke pangkal jari tengah).

Catatan: ambang di sini angka awal. Tangan pasien yang kaku bisa menghasilkan "lainnya";
repo hand-gesture-recognition-using-mediapipe (MLP) bisa dipakai nanti bila perlu pengenal yang dilatih.
"""
import numpy as np

PINCH_TH = 0.28      # rasio cubit di bawah ini dianggap mencubit
EXTEND_K = 1.08      # ujung jari harus lebih jauh dari sendi PIP sebesar faktor ini
GESTURE_ID = ["terbuka", "kepalan", "tunjuk", "damai", "cubit", "jempol", "lainnya"]


def _d(a, b):
    return float(np.linalg.norm(a - b))


def finger_states(px):
    """[telunjuk, tengah, manis, kelingking] -> True bila lurus; plus jempol."""
    wrist = px[0]
    ext = [_d(px[tip], wrist) > _d(px[pip], wrist) * EXTEND_K
           for tip, pip in ((8, 6), (12, 10), (16, 14), (20, 18))]
    hs = _d(px[0], px[9]) + 1e-9
    thumb = _d(px[4], px[17]) > _d(px[3], px[17]) * 1.05 and _d(px[4], px[5]) > 0.45 * hs
    return ext, bool(thumb)


def pinch_ratio(px):
    return _d(px[4], px[8]) / (_d(px[0], px[9]) + 1e-9)


def classify(px):
    px = np.asarray(px, float)[:, :2]
    ext, thumb = finger_states(px)
    pinch = pinch_ratio(px)
    n = sum(ext)
    if pinch < PINCH_TH:
        name = "cubit"
    elif n == 4:
        name = "terbuka"
    elif n == 0:
        hs = _d(px[0], px[9])
        name = "jempol" if thumb and px[4][1] < px[3][1] - 0.2 * hs else "kepalan"
    elif ext == [True, False, False, False]:
        name = "tunjuk"
    elif ext == [True, True, False, False]:
        name = "damai"
    else:
        name = "lainnya"
    return name, float(pinch)
