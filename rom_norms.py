"""
rom_norms.py - batas sudut (ROM normatif dewasa) untuk target latihan.

Sumber tabel: Reese & Bandy 2002, AAOS 1965, AMA 1993. Semua rentang dimulai dari 0 derajat,
jadi yang disimpan hanya batas atas. Nilai berbentuk rentang ("35 sampai 40") disimpan sebagai
(bawah, atas); mode konservatif memakai batas bawah.

Yang bisa diukur webcam + MediaPipe Hands hanya sendi tangan (MCP/PIP/DIP jari, MCP/IP jempol).
Bahu, siku, lengan bawah, pergelangan, panggul, lutut, dan pergelangan kaki ada di tabel sebagai
rujukan tetapi tidak diukur oleh sistem ini.
"""
import numpy as np

SOURCES = ("reese_bandy_2002", "aaos_1965", "ama_1993")

# id, wilayah, sendi, gerakan, Reese&Bandy, AAOS, AMA  (None = tidak ada di tabel)
_ROWS = [
    ("shoulder.flexion", "Ekstremitas atas", "Bahu", "Fleksi", 165, 180, 180),
    ("shoulder.extension", "Ekstremitas atas", "Bahu", "Ekstensi", 60, 60, 50),
    ("shoulder.abduction", "Ekstremitas atas", "Bahu", "Abduksi", 165, 180, 180),
    ("shoulder.medial_rotation", "Ekstremitas atas", "Bahu", "Rotasi medial", 70, 70, 90),
    ("shoulder.lateral_rotation", "Ekstremitas atas", "Bahu", "Rotasi lateral", 90, 90, 90),
    ("elbow.flexion", "Ekstremitas atas", "Siku", "Fleksi", 140, 150, 140),
    ("elbow.extension", "Ekstremitas atas", "Siku", "Ekstensi", 0, 0, 0),
    ("forearm.pronation", "Ekstremitas atas", "Lengan bawah", "Pronasi", 80, 80, 80),
    ("forearm.supination", "Ekstremitas atas", "Lengan bawah", "Supinasi", 80, 80, 80),
    ("wrist.flexion", "Ekstremitas atas", "Pergelangan tangan", "Fleksi", 80, 80, 60),
    ("wrist.extension", "Ekstremitas atas", "Pergelangan tangan", "Ekstensi", 70, 70, 60),
    ("wrist.radial_deviation", "Ekstremitas atas", "Pergelangan tangan", "Deviasi radial", 20, 20, 20),
    ("wrist.ulnar_deviation", "Ekstremitas atas", "Pergelangan tangan", "Deviasi ulnar", 30, 30, 30),
    ("cmc1.flexion", "Ekstremitas atas", "CMC 1", "Fleksi", 15, 15, None),
    ("cmc1.extension", "Ekstremitas atas", "CMC 1", "Ekstensi", 20, 20, 50),
    ("cmc1.abduction", "Ekstremitas atas", "CMC 1", "Abduksi", 70, 70, None),
    ("mcp_thumb.flexion", "Ekstremitas atas", "MCP jempol", "Fleksi", 50, 50, 60),
    ("mcp_fingers.flexion", "Ekstremitas atas", "MCP jari", "Fleksi", 90, 90, 90),
    ("mcp_thumb.extension", "Ekstremitas atas", "MCP jempol", "Ekstensi", 0, 0, 0),
    ("mcp_fingers.extension", "Ekstremitas atas", "MCP jari", "Ekstensi", 20, 45, 20),
    ("ip_thumb.flexion", "Ekstremitas atas", "IP jempol", "Fleksi", 65, 80, 80),
    ("pip.flexion", "Ekstremitas atas", "PIP jari", "Fleksi", 100, 100, 100),
    ("dip.flexion", "Ekstremitas atas", "DIP jari", "Fleksi", 70, 90, 70),
    ("ip_thumb.extension", "Ekstremitas atas", "IP jempol", "Ekstensi", (10, 20), 20, 10),
    ("pip.extension", "Ekstremitas atas", "PIP jari", "Ekstensi", 0, 0, 0),
    ("dip.extension", "Ekstremitas atas", "DIP jari", "Ekstensi", 0, 0, 0),
    ("hip.flexion", "Ekstremitas bawah", "Panggul", "Fleksi", 120, 120, 100),
    ("hip.extension", "Ekstremitas bawah", "Panggul", "Ekstensi", 20, 30, 30),
    ("hip.abduction", "Ekstremitas bawah", "Panggul", "Abduksi", (40, 45), 45, 40),
    ("hip.adduction", "Ekstremitas bawah", "Panggul", "Adduksi", (25, 30), 30, 20),
    ("hip.medial_rotation", "Ekstremitas bawah", "Panggul", "Rotasi medial", (35, 40), 45, 50),
    ("hip.lateral_rotation", "Ekstremitas bawah", "Panggul", "Rotasi lateral", (35, 40), 45, 40),
    ("knee.flexion", "Ekstremitas bawah", "Lutut", "Fleksi", (140, 145), 135, 150),
    ("knee.extension", "Ekstremitas bawah", "Lutut", "Ekstensi", 0, 10, 0),
    ("ankle.dorsiflexion", "Ekstremitas bawah", "Pergelangan kaki", "Dorsofleksi", (15, 20), 20, 20),
    ("ankle.plantarflexion", "Ekstremitas bawah", "Pergelangan kaki", "Plantarfleksi", (40, 50), 50, 40),
    ("ankle.inversion", "Ekstremitas bawah", "Pergelangan kaki", "Inversi", (30, 35), 35, 30),
    ("ankle.eversion", "Ekstremitas bawah", "Pergelangan kaki", "Eversi", 20, 15, 20),
    ("mtp1.flexion", "Ekstremitas bawah", "MTP 1", "Fleksi", 20, 45, 30),
    ("mtp1.extension", "Ekstremitas bawah", "MTP 1", "Ekstensi", 80, 70, 50),
]

NORMS = {
    r[0]: {"region": r[1], "joint": r[2], "motion": r[3], **dict(zip(SOURCES, r[4:7]))}
    for r in _ROWS
}

# id norma yang bisa diukur sistem ini
MEASURABLE = ("mcp_fingers.flexion", "mcp_fingers.extension", "pip.flexion", "dip.flexion",
              "mcp_thumb.flexion", "ip_thumb.flexion")

# landmark (a, b, c): sudut di titik b. Fleksi = 180 - sudut.
JOINT_LANDMARKS = {
    "Jempol": {"mcp": (1, 2, 3), "ip": (2, 3, 4)},
    "Telunjuk": {"mcp": (0, 5, 6), "pip": (5, 6, 7), "dip": (6, 7, 8)},
    "Tengah": {"mcp": (0, 9, 10), "pip": (9, 10, 11), "dip": (10, 11, 12)},
    "Manis": {"mcp": (0, 13, 14), "pip": (13, 14, 15), "dip": (14, 15, 16)},
    "Kelingking": {"mcp": (0, 17, 18), "pip": (17, 18, 19), "dip": (18, 19, 20)},
}


def norm_id(finger, joint):
    """Nama jari + sendi -> id norma, mis. ('Telunjuk','pip') -> 'pip.flexion'."""
    if finger == "Jempol":
        return "mcp_thumb.flexion" if joint == "mcp" else "ip_thumb.flexion"
    return {"mcp": "mcp_fingers.flexion", "pip": "pip.flexion", "dip": "dip.flexion"}[joint]


def limit(nid, source="reese_bandy_2002", conservative=True):
    """Batas atas ROM (derajat) untuk satu id norma, atau None bila tabel kosong."""
    v = NORMS[nid][source]
    if v is None:
        return None
    if isinstance(v, tuple):
        return float(v[0] if conservative else v[1])
    return float(v)


def joint_flexion(px):
    """px: 21x3 koordinat piksel -> {jari: {sendi: derajat fleksi}}. Negatif = hiperekstensi."""
    out = {}
    for finger, joints in JOINT_LANDMARKS.items():
        out[finger] = {}
        for j, (a, b, c) in joints.items():
            v1, v2 = px[a] - px[b], px[c] - px[b]
            cos = np.dot(v1, v2) / (np.linalg.norm(v1) * np.linalg.norm(v2) + 1e-9)
            out[finger][j] = round(180.0 - float(np.degrees(np.arccos(np.clip(cos, -1, 1)))), 1)
    return out


def pip_target(source="reese_bandy_2002", fraction=0.85, conservative=True):
    """Target fleksi rata-rata PIP untuk latihan = batas normatif PIP x fraksi."""
    return limit("pip.flexion", source, conservative) * float(fraction)
