/* adl/logic.js - logika 5 aktivitas sehari-hari (ADL) tanpa grafis, agar mudah dibaca dan dites.

   Setiap aktivitas = mesin status kecil:
       var s = ADL.logic.pintu.create(opsi);
       var out = ADL.logic.pintu.step(s, f, dt);   // dipanggil tiap frame
       out.events -> daftar kejadian, mis. [{type:"rep"}, {type:"spill"}]
       out.hint   -> teks petunjuk untuk pasien (ditampilkan di VR)

   f = fitur tangan per frame (dihitung di vr.js dari 21 landmark, satuan = koordinat dunia 3D):
       tracking  bool     tangan terdeteksi
       palm      {x,y}    pusat telapak
       pinchPt   {x,y}    titik tengah ujung jempol-telunjuk
       tip       {x,y}    ujung telunjuk
       grip      bool     tangan menggenggam (status "closed" dari tracker)
       pinch     bool     jempol-telunjuk mencubit (dengan histeresis)
       roll      derajat  sudut tangan di bidang layar (pergelangan -> pangkal jari tengah), sudah di-unwrap

   Semua ambang ada di DEFAULTS dan bisa ditimpa lewat opsi create(). Angka masih tebakan awal,
   kalibrasi bersama fisioterapis sebelum dipakai menilai pasien. */
(function (root) {
  "use strict";

  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function out(hint) { return { events: [], hint: hint || "" }; }

  var DEFAULTS = {
    pintu: {
      hinge: { x: 0.24, y: 0.0 },   // engsel pintu (sisi kanan)
      radius: 0.34,                 // jarak engsel ke gagang
      grabDist: 0.09,               // seberapa dekat telapak ke gagang untuk bisa menggenggam
      unlockDeg: 25,                // putaran pergelangan untuk menekan gagang
      openDeg: 60,                  // sudut pintu dianggap terbuka
      closeDeg: 6                   // sudut pintu dianggap tertutup kembali
    },
    sendok: {
      bowl: { x: -0.17, y: -0.15 }, bowlR: 0.07,
      mouth: { x: 0.12, y: 0.16 }, mouthR: 0.06,
      spillDeg: 35                  // kemiringan sendok (relatif saat menyendok) yang membuat makanan tumpah
    },
    mesincuci: {
      knob: { x: 0.0, y: 0.0 }, grabDist: 0.08,
      programs: [-150, -90, -30, 30, 90, 150],   // posisi program pada tombol (derajat)
      tolDeg: 12, holdSec: 0.6, maxDeg: 165, gain: 1.0
    },
    celengan: {
      tray: { x: -0.2, y: -0.16 }, pickDist: 0.06,
      slot: { x: 0.17, y: -0.02 }, slotHalfW: 0.035, slotH: 0.05
    },
    lanyard: {
      knot: { x: -0.235, y: 0.09 },  // ujung tali yang terikat di papan
      start: { x: -0.22, y: -0.08 }, pickDist: 0.05, holeR: 0.028,
      patterns: [
        [[-0.15, 0.06], [-0.08, -0.06], [-0.01, 0.06], [0.06, -0.06], [0.13, 0.06], [0.2, -0.06]],
        [[-0.15, -0.06], [-0.08, 0.06], [-0.01, -0.06], [0.06, 0.06], [0.13, -0.06], [0.2, 0.06]],
        [[-0.15, 0.0], [-0.05, 0.08], [0.05, 0.0], [-0.05, -0.08], [0.12, -0.05], [0.2, 0.05]]
      ]
    }
  };
  function opts(name, o) { var d = JSON.parse(JSON.stringify(DEFAULTS[name])); for (var k in (o || {})) d[k] = o[k]; return d; }

  // ------------------------------------------------------------------ 1. buka-tutup pintu
  // Genggam gagang -> putar pergelangan (tekan gagang) -> geser tangan ke arah engsel (pintu terbuka >= openDeg)
  // -> kembalikan (pintu tertutup) = 1 repetisi. Melatih genggaman, pronasi/supinasi, dan jangkauan.
  var pintu = {
    create: function (o) { return { o: opts("pintu", o), angle: 0, held: false, roll0: 0, lever: 0, unlocked: false, opened: false }; },
    handle: function (s) {
      var a = s.angle * Math.PI / 180;
      return { x: s.o.hinge.x - s.o.radius * Math.cos(a), y: s.o.hinge.y, z: s.o.radius * Math.sin(a) };
    },
    step: function (s, f) {
      var o = s.o, r = out();
      if (!f.tracking || !f.grip) {
        if (s.held && s.angle < o.closeDeg) { s.angle = 0; s.unlocked = false; }
        s.held = false; s.lever *= 0.8;
      } else if (!s.held && dist(f.palm, pintu.handle(s)) < o.grabDist) {
        s.held = true; s.roll0 = f.roll;
      }
      if (s.held) {
        s.lever = clamp(Math.abs(f.roll - s.roll0), 0, 45);
        if (s.lever >= o.unlockDeg) s.unlocked = true;
        if (s.unlocked) {
          var c = clamp((o.hinge.x - f.palm.x) / o.radius, 0, 1);
          s.angle = clamp(Math.acos(c) * 180 / Math.PI, 0, 90);
        }
      }
      if (s.angle >= o.openDeg && !s.opened) { s.opened = true; r.events.push({ type: "stage", name: "terbuka" }); }
      if (s.opened && s.angle <= o.closeDeg) {
        s.opened = false; s.unlocked = false; s.angle = 0;
        r.events.push({ type: "rep" });
      }
      if (!s.held) r.hint = s.opened ? "Genggam gagang lagi lalu tutup pintunya" : "Genggam gagang pintu";
      else if (!s.unlocked) r.hint = "Putar pergelangan untuk menekan gagang";
      else if (!s.opened) r.hint = "Tarik pintu: geser tangan ke arah engsel";
      else r.hint = "Bagus. Sekarang tutup pintunya kembali";
      return r;
    }
  };

  // ------------------------------------------------------------------ 2. makan dengan sendok
  // Pegang sendok (cubit/genggam) -> celupkan ke mangkuk -> bawa ke mulut tanpa memiringkan sendok = 1 repetisi.
  // Melatih genggaman tripod, kontrol kemiringan, dan gerak tangan ke mulut.
  var sendok = {
    create: function (o) { return { o: opts("sendok", o), loaded: false, rollLoad: 0, spills: 0, tilt: 0 }; },
    step: function (s, f) {
      var o = s.o, r = out(), holding = f.tracking && (f.pinch || f.grip);
      if (!holding) {
        if (s.loaded) { s.loaded = false; s.spills++; r.events.push({ type: "spill", why: "lepas" }); }
        r.hint = "Pegang sendok dengan jempol dan telunjuk";
        return r;
      }
      var tipNear = dist(f.tip, o.bowl) < o.bowlR;
      if (!s.loaded && tipNear) { s.loaded = true; s.rollLoad = f.roll; r.events.push({ type: "stage", name: "menyendok" }); }
      if (s.loaded) {
        s.tilt = Math.abs(f.roll - s.rollLoad);
        if (s.tilt > o.spillDeg) { s.loaded = false; s.spills++; r.events.push({ type: "spill", why: "miring" }); r.hint = "Tumpah. Jaga sendok tetap datar"; return r; }
        if (dist(f.tip, o.mouth) < o.mouthR) { s.loaded = false; r.events.push({ type: "rep" }); }
      } else s.tilt = 0;
      r.hint = s.loaded ? "Bawa sendok ke mulut, jaga tetap datar" : "Celupkan sendok ke mangkuk";
      return r;
    }
  };

  // ------------------------------------------------------------------ 3. memutar tombol mesin cuci
  // Cubit tombol -> putar pergelangan sampai penanda program yang menyala -> tahan sebentar = 1 repetisi.
  // Melatih cubitan, rotasi pergelangan terkontrol, dan ketepatan berhenti di target.
  var mesincuci = {
    create: function (o, rnd) {
      var s = { o: opts("mesincuci", o), angle: 0, held: false, roll0: 0, angle0: 0, hold: 0, target: 0, rnd: rnd || Math.random };
      s.target = mesincuci.pick(s);
      return s;
    },
    pick: function (s) {
      var p = s.o.programs, cur = s.target, i, n = 0;
      do { i = Math.floor(s.rnd() * p.length); n++; } while (p[i] === cur && n < 20);
      return p[i];
    },
    step: function (s, f, dt) {
      var o = s.o, r = out();
      var hold = f.tracking && (f.pinch || f.grip);
      if (!hold) s.held = false;
      else if (!s.held && dist(f.pinchPt, o.knob) < o.grabDist) { s.held = true; s.roll0 = f.roll; s.angle0 = s.angle; }
      if (s.held) s.angle = clamp(s.angle0 - (f.roll - s.roll0) * o.gain, -o.maxDeg, o.maxDeg);
      if (Math.abs(s.angle - s.target) <= o.tolDeg) {
        s.hold += dt || 0;
        if (s.hold >= o.holdSec) { s.hold = 0; r.events.push({ type: "rep", program: s.target }); s.target = mesincuci.pick(s); }
      } else s.hold = 0;
      r.hint = !s.held ? "Cubit tombol mesin cuci" : (s.hold > 0 ? "Tahan..." : "Putar pergelangan ke program yang menyala");
      return r;
    }
  };

  // ------------------------------------------------------------------ 4. memasukkan koin ke celengan
  // Cubit koin di nampan -> bawa ke lubang celengan -> lepas cubitan tepat di atas lubang = 1 repetisi.
  // Melatih cubitan halus, ketepatan posisi, dan pelepasan terkontrol.
  var celengan = {
    create: function (o) { return { o: opts("celengan", o), held: false, coin: null, misses: 0 }; },
    inSlot: function (s, p) { var o = s.o; return Math.abs(p.x - o.slot.x) <= o.slotHalfW && p.y >= o.slot.y - 0.01 && p.y <= o.slot.y + o.slotH; },
    step: function (s, f) {
      var o = s.o, r = out();
      var pinching = f.tracking && f.pinch;
      if (!s.held && pinching && dist(f.pinchPt, o.tray) < o.pickDist) { s.held = true; r.events.push({ type: "stage", name: "ambil" }); }
      if (s.held) {
        s.coin = { x: f.pinchPt.x, y: f.pinchPt.y };
        if (!pinching) {
          s.held = false;
          if (celengan.inSlot(s, s.coin)) r.events.push({ type: "rep", at: s.coin });
          else { s.misses++; r.events.push({ type: "miss", at: s.coin }); }
          s.coin = null;
        }
      }
      r.hint = s.held ? (celengan.inSlot(s, s.coin || f.pinchPt) ? "Lepaskan koin sekarang" : "Bawa koin ke lubang celengan") : "Cubit satu koin di nampan";
      return r;
    }
  };

  // ------------------------------------------------------------------ 5. memasukkan tali lanyard ke lubang
  // Cubit ujung tali -> lewatkan ke lubang berurutan (yang menyala) -> semua lubang terlewati = 1 repetisi.
  // Melatih cubitan bertahan lama, presisi lintasan, dan koordinasi mata-tangan.
  var lanyard = {
    create: function (o) { var s = { o: opts("lanyard", o), pi: 0, done: 0, held: false, tip: null, path: [] }; lanyard.reset(s); return s; },
    holes: function (s) { return s.o.patterns[s.pi % s.o.patterns.length].map(function (h) { return { x: h[0], y: h[1] }; }); },
    reset: function (s) { s.done = 0; s.held = false; s.tip = { x: s.o.start.x, y: s.o.start.y }; s.path = [{ x: s.o.knot.x, y: s.o.knot.y }]; },
    step: function (s, f) {
      var o = s.o, r = out(), holes = lanyard.holes(s);
      var pinching = f.tracking && f.pinch;
      if (!s.held && pinching && dist(f.pinchPt, s.tip) < o.pickDist) s.held = true;
      if (s.held && !pinching) s.held = false;
      if (s.held) {
        s.tip = { x: f.pinchPt.x, y: f.pinchPt.y };
        var h = holes[s.done];
        if (h && dist(s.tip, h) < o.holeR) {
          s.done++; s.path.push({ x: h.x, y: h.y }); r.events.push({ type: "stage", name: "lubang", i: s.done });
          if (s.done >= holes.length) { r.events.push({ type: "rep" }); s.pi++; lanyard.reset(s); }
        }
      }
      r.hint = s.held ? "Masukkan tali ke lubang yang menyala (" + s.done + "/" + holes.length + ")" : "Cubit ujung tali";
      return r;
    }
  };

  var api = { DEFAULTS: DEFAULTS, pintu: pintu, sendok: sendok, mesincuci: mesincuci, celengan: celengan, lanyard: lanyard, dist: dist };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.ADL = root.ADL || {}; root.ADL.logic = api;
})(typeof window !== "undefined" ? window : globalThis);
