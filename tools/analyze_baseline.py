"""
analyze_baseline.py - menghitung saran ambang dari rekaman baseline di data/raw/*.csv

Cara pakai:
    1. Di halaman laptop, bagian "Rekam data baseline", rekam 3-5 kali per jenis:
       sehat-buka-tutup, sehat-diam, sim-patah (dan sim-kaku bila perlu).
    2. Jalankan:  python tools/analyze_baseline.py
    3. Salin angka yang masuk akal ke config.json (jitter_warn, jitter_bad, jerk_bad)
       dan ke CLOSE_TH / OPEN_TH di tracker.py.

PENTING: ini saran statistik dari tangan relawan, BUKAN nilai klinis. Konfirmasi ke fisioterapis.
"""
import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
OUT = Path(__file__).resolve().parent.parent / "data" / "config.suggested.json"


def load(path):
    with open(path, newline="", encoding="utf-8") as f:
        rd = csv.DictReader(f)
        cols = {k: [] for k in ("jitter", "jerk", "mean_flex")}
        for row in rd:
            for k in cols:
                cols[k].append(float(row[k]))
    return {k: np.array(v) for k, v in cols.items()}


def pct(a, q):
    return float(np.percentile(a, q)) if len(a) else float("nan")


def main():
    files = sorted(RAW.glob("*.csv"))
    if not files:
        print("Belum ada rekaman di", RAW)
        sys.exit(1)
    groups = defaultdict(lambda: {"jitter": [], "jerk": [], "mean_flex": []})
    for p in files:
        label = p.stem.rsplit("_", 1)[0]
        d = load(p)
        if len(d["jitter"]) < 30:
            print(f"lewati {p.name}: kurang dari 30 frame")
            continue
        # buang 1 detik pertama (jendela metrik belum terisi)
        for k in d:
            groups[label][k].append(d[k][30:])
    stats = {}
    print(f"{'jenis':22s} {'n frame':>8s} | jitter p50  p95  p99 | jerk p50  p95  p99 | flex p5  p95")
    for label, g in sorted(groups.items()):
        j, k, f = (np.concatenate(g[x]) for x in ("jitter", "jerk", "mean_flex"))
        stats[label] = {"jitter": j, "jerk": k, "flex": f}
        print(f"{label:22s} {len(j):8d} | {pct(j,50):.4f} {pct(j,95):.4f} {pct(j,99):.4f} | "
              f"{pct(k,50):.4f} {pct(k,95):.4f} {pct(k,99):.4f} | {pct(f,5):6.1f} {pct(f,95):6.1f}")

    sug = {"catatan": "Saran statistik dari rekaman relawan. Bukan nilai klinis."}
    healthy = [stats[l] for l in stats if l.startswith("sehat")]
    if healthy:
        hj = np.concatenate([h["jitter"] for h in healthy])
        hk = np.concatenate([h["jerk"] for h in healthy])
        sug["calibration"] = {"jitter_warn": round(pct(hj, 95), 4), "jitter_bad": round(pct(hj, 99) * 1.25, 4)}
        patah = stats.get("sim-patah")
        if patah is not None:
            lo, hi = pct(hk, 95), pct(patah["jerk"], 50)
            if hi > lo:
                sug["calibration"]["jerk_bad"] = round((lo + hi) / 2, 4)
            else:
                print("PERINGATAN: jerk simulasi patah-patah tidak lebih besar dari tangan sehat; rekam ulang dengan gerakan lebih terputus.")
        else:
            print("Catatan: belum ada rekaman 'sim-patah', jerk_bad belum bisa disarankan.")
    bt = stats.get("sehat-buka-tutup")
    if bt is not None:
        lo, hi = pct(bt["flex"], 5), pct(bt["flex"], 95)
        sug["tracker_py"] = {"CLOSE_TH": round(lo + 0.30 * (hi - lo), 1), "OPEN_TH": round(lo + 0.70 * (hi - lo), 1),
                             "rentang_sudut_rata2": [round(lo, 1), round(hi, 1)]}
    print("\nSaran:\n" + json.dumps(sug, indent=2, ensure_ascii=False))
    OUT.write_text(json.dumps(sug, indent=2, ensure_ascii=False), encoding="utf-8")
    print("\nTersimpan di", OUT)


if __name__ == "__main__":
    main()
