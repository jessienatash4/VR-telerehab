"""
tracker.py - modul tracking tangan (dipakai oleh server.py)

HandTracker.step(frame, t) -> (payload dict, frame beranotasi)
Mode demo (demo=True) membuat tangan palsu yang membuka-menutup, jadi koneksi
laptop-HP bisa diuji tanpa webcam.
"""
import collections
import time

import cv2
import numpy as np

from gestures import classify as classify_gesture
from rom_norms import joint_flexion

TIPS = [4, 8, 12, 16, 20]
FINGERS = {
    "Jempol": (2, 3, 4),
    "Telunjuk": (5, 6, 7),
    "Tengah": (9, 10, 11),
    "Manis": (13, 14, 15),
    "Kelingking": (17, 18, 19),
}
CONN = [
    (0, 1), (1, 2), (2, 3), (3, 4),
    (0, 5), (5, 6), (6, 7), (7, 8),
    (5, 9), (9, 10), (10, 11), (11, 12),
    (9, 13), (13, 14), (14, 15), (15, 16),
    (13, 17), (17, 18), (18, 19), (19, 20),
    (0, 17),
]
WINDOW = 30
CLOSE_TH, OPEN_TH = 110.0, 150.0  # ambang repetisi buka-tutup (perlu dikalibrasi)


class OneEuro:
    def __init__(self, mincutoff=1.0, beta=8.0, dcutoff=1.0):
        self.mincutoff, self.beta, self.dcutoff = mincutoff, beta, dcutoff
        self.reset()

    def reset(self):
        self.x_prev = self.dx_prev = self.t_prev = None

    @staticmethod
    def _alpha(cutoff, dt):
        tau = 1.0 / (2 * np.pi * cutoff)
        return 1.0 / (1.0 + tau / dt)

    def __call__(self, x, t):
        if self.t_prev is None:
            self.x_prev, self.dx_prev, self.t_prev = x, np.zeros_like(x), t
            return x
        dt = max(t - self.t_prev, 1e-3)
        dx = (x - self.x_prev) / dt
        a_d = self._alpha(self.dcutoff, dt)
        dx_hat = a_d * dx + (1 - a_d) * self.dx_prev
        cutoff = self.mincutoff + self.beta * np.abs(dx_hat)
        a = self._alpha(cutoff, dt)
        x_hat = a * x + (1 - a) * self.x_prev
        self.x_prev, self.dx_prev, self.t_prev = x_hat, dx_hat, t
        return x_hat


def angle_deg(a, b, c):
    v1, v2 = a - b, c - b
    cos = np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-9)
    return float(np.degrees(np.arccos(np.clip(cos, -1, 1))))


def jitter_score(raw_hist, hs_hist):
    if len(raw_hist) < 5:
        return 0.0
    a = np.array(raw_hist)
    d2 = a[2:] - 2 * a[1:-1] + a[:-2]
    return float(np.linalg.norm(d2, axis=2).mean() / (np.mean(hs_hist) + 1e-9))


def jerk_score(tip_hist, hs_hist):
    if len(tip_hist) < 6:
        return 0.0
    a = np.array(tip_hist)
    d3 = np.diff(a, n=3, axis=0)
    return float(np.linalg.norm(d3, axis=2).mean() / (np.mean(hs_hist) + 1e-9))


# ---------------------------------------------------------------- demo hand
_DEMO_FINGERS = [
    # base (x, y), sudut dari atas (derajat), panjang 3 ruas, indeks landmark awal, arah tekuk
    ((0.43, 0.70), -55, [0.07, 0.05, 0.04], 1, +1),   # jempol
    ((0.44, 0.55), -6, [0.08, 0.045, 0.035], 5, +1),  # telunjuk
    ((0.50, 0.53), 0, [0.09, 0.05, 0.037], 9, +1),    # tengah
    ((0.56, 0.55), 6, [0.082, 0.047, 0.035], 13, -1),  # manis
    ((0.61, 0.60), 14, [0.065, 0.037, 0.03], 17, -1),  # kelingking
]


def demo_landmarks(t, rng, mode="ideal"):
    """Tangan sintetis: membuka-menutup tiap 4 detik, sedikit bergoyang, ada noise kecil.
    mode="patah": gerakan terputus-putus, rentang kecil, noise lebih besar (untuk demo)."""
    if mode == "patah":
        t = np.floor(t / 0.45) * 0.45          # posisi hanya berubah tiap 0.45 dtk
        c = 0.25 + 0.30 * (0.5 + 0.5 * np.sin(2 * np.pi * t / 4.0))
    else:
        c = 0.5 + 0.5 * np.sin(2 * np.pi * t / 4.0)
    sway = np.array([0.03 * np.sin(t * 0.7), 0.02 * np.sin(t * 0.5)])
    lm = np.zeros((21, 3))
    lm[0, :2] = (0.52, 0.82)
    for base, ang, lens, idx, sgn in _DEMO_FINGERS:
        p = np.array(base, float)
        theta = np.radians(ang)
        lm[idx, :2] = p
        bends = [30, 100, 60]
        for i, ln in enumerate(lens):
            theta += sgn * np.radians(bends[i]) * c
            p = p + ln * np.array([np.sin(theta), -np.cos(theta)])
            lm[idx + 1 + i, :2] = p
    lm[:, :2] += sway
    lm[:, :2] += rng.normal(0, 0.004 if mode == "patah" else 0.0015, (21, 2))
    return lm


# ------------------------------------------------------------------ tracker
class HandTracker:
    def __init__(self, demo=False):
        self.demo = demo
        self.hands = None
        if not demo:
            import mediapipe as mp  # impor di sini agar mode demo tidak butuh mediapipe

            self.hands = mp.solutions.hands.Hands(
                static_image_mode=False,
                max_num_hands=2,
                model_complexity=1,
                min_detection_confidence=0.6,
                min_tracking_confidence=0.6,
            )
        self.rng = np.random.default_rng(1)
        self.filters = {}
        self.histories = {}
        self.reps, self.state = 0, "open"
        self.fps, self.prev_t = 0.0, None
        self.demo_mode = "ideal"

    def reset_reps(self):
        self.reps, self.state = 0, "open"

    def _clear(self):
        for filt in self.filters.values():
            filt.reset()
        self.filters.clear()
        self.histories.clear()

    def _hand_payload(self, lm, label, score, w, h, t):
        filt = self.filters.setdefault(label, OneEuro())
        raw_hist = self.histories.setdefault(label + ":raw", collections.deque(maxlen=WINDOW))
        tip_hist = self.histories.setdefault(label + ":tip", collections.deque(maxlen=WINDOW))
        hs_hist = self.histories.setdefault(label + ":hs", collections.deque(maxlen=WINDOW))
        ang_hist = self.histories.setdefault(label + ":ang", collections.deque(maxlen=WINDOW * 3))

        sm = filt(lm, t)
        scale = np.array([w, h, w])
        raw_px, sm_px = lm * scale, sm * scale
        hs = float(np.linalg.norm(sm_px[0, :2] - sm_px[9, :2]))

        raw_hist.append(raw_px[:, :2])
        tip_hist.append(sm_px[TIPS, :2])
        hs_hist.append(hs)

        angles = [angle_deg(sm_px[a], sm_px[b], sm_px[c]) for (a, b, c) in FINGERS.values()]
        ang_hist.append(angles)

        mean_flex = float(np.mean(angles[1:]))
        gesture, pinch = classify_gesture(sm_px[:, :2])
        jit = jitter_score(raw_hist, hs_hist)
        jerk = jerk_score(tip_hist, hs_hist)
        rom = (np.max(ang_hist, axis=0) - np.min(ang_hist, axis=0)) if len(ang_hist) > 5 else np.zeros(5)

        return {
            "hand": label,
            "conf": round(score, 3),
            "gesture": gesture,
            "landmarks": np.round(sm, 4).tolist(),
            "metrics": {
                "jitter": round(jit, 5),
                "jerk": round(jerk, 5),
                "mean_flex": round(mean_flex, 1),
                "state": self.state,
                "reps": self.reps,
                "hand_size": round(hs, 1),
                "wrist_px": [round(float(sm_px[0, 0]), 1), round(float(sm_px[0, 1]), 1)],
                "index_tip": [round(float(sm[8, 0]), 4), round(float(sm[8, 1]), 4)],
                "pinch": round(pinch, 3),
                "angles": [round(a, 1) for a in angles],
                "joints": joint_flexion(sm_px),
                "rom": [round(float(r), 1) for r in rom],
            },
        }

    def step(self, frame, t):
        if self.prev_t is not None:
            self.fps = 0.9 * self.fps + 0.1 * (1.0 / max(t - self.prev_t, 1e-3))
        self.prev_t = t

        label, score, lm = "Right", 1.0, None
        if self.demo:
            h, w = 480, 640
            annotated = np.full((h, w, 3), (36, 27, 20), np.uint8)
            cv2.putText(annotated, "MODE DEMO (tanpa webcam)", (12, h - 14),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.6, (160, 200, 200), 1)
            lm = demo_landmarks(t, self.rng, self.demo_mode)
        else:
            annotated = cv2.flip(frame, 1)  # cermin agar natural
            h, w = annotated.shape[:2]
            res = self.hands.process(cv2.cvtColor(annotated, cv2.COLOR_BGR2RGB))
            if res.multi_hand_landmarks:
                detected = []
                for landmarks, handedness in zip(res.multi_hand_landmarks, res.multi_handedness):
                    lm = np.array([[p.x, p.y, p.z] for p in landmarks.landmark])
                    side = handedness.classification[0]
                    detected.append(self._hand_payload(lm, side.label, float(side.score), w, h, t))

                    sm_px = np.array(detected[-1]["landmarks"]) * np.array([w, h, w])
                    for a, b in CONN:
                        cv2.line(annotated, tuple(sm_px[a, :2].astype(int)), tuple(sm_px[b, :2].astype(int)), (120, 220, 90), 2)
                    for i, p in enumerate(sm_px):
                        cv2.circle(annotated, tuple(p[:2].astype(int)), 5 if i in TIPS else 3, (0, 190, 255), -1)

                if detected:
                    primary = detected[0]
                    mean_flex = primary["metrics"]["mean_flex"]
                    if self.state == "open" and mean_flex < CLOSE_TH:
                        self.state = "closed"
                    elif self.state == "closed" and mean_flex > OPEN_TH:
                        self.state = "open"
                        self.reps += 1

                    payload = dict(primary)
                    payload.update({
                        "tracking": True,
                        "t": round(t, 3),
                        "fps": round(self.fps, 1),
                        "aspect": round(w / h, 4),
                        "frame": [w, h],
                        "hands": detected,
                    })
                    return payload, annotated

        if lm is None:
            self._clear()
            cv2.putText(annotated, "Tangan tidak terdeteksi", (12, 30),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.8, (80, 80, 255), 2)
            return {"tracking": False, "fps": round(self.fps, 1), "aspect": w / h, "frame": [w, h], "hands": []}, annotated

        primary = self._hand_payload(lm, label, score, w, h, t)
        sm_px = np.array(primary["landmarks"]) * np.array([w, h, w])
        mean_flex = primary["metrics"]["mean_flex"]
        if self.state == "open" and mean_flex < CLOSE_TH:
            self.state = "closed"
        elif self.state == "closed" and mean_flex > OPEN_TH:
            self.state = "open"
            self.reps += 1

        for a, b in CONN:
            cv2.line(annotated, tuple(sm_px[a, :2].astype(int)), tuple(sm_px[b, :2].astype(int)), (120, 220, 90), 2)
        for i, p in enumerate(sm_px):
            cv2.circle(annotated, tuple(p[:2].astype(int)), 5 if i in TIPS else 3, (0, 190, 255), -1)

        payload = dict(primary)
        payload.update({
            "tracking": True,
            "t": round(t, 3),
            "fps": round(self.fps, 1),
            "aspect": round(w / h, 4),
            "frame": [w, h],
            "hands": [primary],
        })
        return payload, annotated
