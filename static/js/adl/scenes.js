/* adl/scenes.js - tampilan 3D kelima aktivitas ADL. Logika ada di adl/logic.js; berkas ini hanya
   membangun objek Three.js dan menggerakkannya sesuai status logika.

   Setiap aktivitas didaftarkan ke VRWorld.register(nama, modul) dengan modul:
     build(ctx)        -> THREE.Group (dipanggil sekali)
     reset(ctx, g)     -> kembalikan ke awal (sesi baru)
     update(ctx, g, f, dt, d) -> tiap data tangan masuk (f = fitur tangan, lihat logic.js)
     tick(ctx, g, dt)  -> tiap frame layar (animasi)
   ctx berisi: mat(warna, opsi), label(lebar, tinggi), rep(info), P (21 titik tangan dunia), running() */
(function () {
  "use strict";
  if (!window.VRWorld || !window.ADL) return;
  var L = ADL.logic, V3 = THREE.Vector3;
  var C = { wood: 0xb98a5a, woodDark: 0x6e4a2c, white: 0xf3f4f6, metal: 0xc8ced6, teal: 0x3cc8c0, amber: 0xf0b34a, red: 0xef6b5e, blue: 0x4a86ff, pink: 0xf4a6b8, gold: 0xe8b84a };

  function box(w, h, d, m) { return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); }
  function cyl(rt, rb, h, m, seg) { return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 24), m); }
  function hintText(ctx, g, r) { if (r && r.hint !== g.userData.lastHint) { g.userData.lastHint = r.hint; g.userData.label.set(r.hint); } }
  function handleEvents(ctx, g, r, onEv) {
    (r.events || []).forEach(function (e) {
      if (e.type === "rep") { ctx.rep(e); g.userData.label.flash("Berhasil!", "#137333"); }
      else if (e.type === "spill" || e.type === "miss") g.userData.label.flash(e.type === "spill" ? "Tumpah" : "Meleset", "#9A5B00");
      if (onEv) onEv(e);
    });
  }
  // petunjuk langkah: di bawah objek dan di depan semua benda, agar tidak bertabrakan dengan HUD atas di mode VR
  function addLabel(ctx, g) {
    var lb = ctx.label(0.42, 0.05); lb.mesh.position.set(0, -0.19, 0.08);
    lb.mesh.material.depthTest = false; lb.mesh.renderOrder = 5; g.add(lb.mesh); g.userData.label = lb;
  }

  // ------------------------------------------------------------------ 1. pintu
  VRWorld.register("pintu", {
    build: function (ctx) {
      var g = new THREE.Group(), o = L.DEFAULTS.pintu;
      var frame = ctx.mat(C.woodDark), doorM = ctx.mat(C.wood, { r: 0.6 });
      g.add(box(0.03, 0.62, 0.04, frame).translateX(o.hinge.x + 0.03).translateY(0.0));
      g.add(box(0.03, 0.62, 0.04, frame).translateX(o.hinge.x - o.radius - 0.08).translateY(0.0));
      g.add(box(o.radius + 0.14, 0.03, 0.04, frame).translateX(o.hinge.x - o.radius / 2 - 0.025).translateY(0.31));
      var pivot = new THREE.Group(); pivot.position.set(o.hinge.x, 0, -0.02); g.add(pivot);
      var door = box(o.radius + 0.09, 0.6, 0.025, doorM); door.position.set(-(o.radius + 0.09) / 2, 0, 0); pivot.add(door);
      for (var i = 0; i < 2; i++) { var pn = box(o.radius - 0.02, 0.22, 0.006, ctx.mat(0x9c7148)); pn.position.set(-(o.radius + 0.09) / 2, 0.13 - i * 0.26, 0.015); pivot.add(pn); }
      var lever = new THREE.Group(); lever.position.set(-o.radius, 0, 0.03); pivot.add(lever);
      lever.add(cyl(0.012, 0.012, 0.02, ctx.mat(C.metal, { m: 0.8, r: 0.3 })).rotateX(Math.PI / 2));
      var bar = box(0.08, 0.012, 0.014, ctx.mat(C.metal, { m: 0.8, r: 0.3 })); bar.position.set(0.04, 0, 0.014); lever.add(bar);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.003, 8, 32), new THREE.MeshBasicMaterial({ color: C.teal, transparent: true, opacity: 0.8 }));
      ring.position.copy(lever.position); pivot.add(ring);
      g.userData = { pivot: pivot, lever: lever, ring: ring, s: L.pintu.create() };
      addLabel(ctx, g);
      return g;
    },
    reset: function (ctx, g) { g.userData.s = L.pintu.create(); },
    update: function (ctx, g, f) {
      var u = g.userData, r = L.pintu.step(u.s, f);
      handleEvents(ctx, g, r); hintText(ctx, g, r);
    },
    tick: function (ctx, g) {
      var u = g.userData, s = u.s;
      u.pivot.rotation.y += (-s.angle * Math.PI / 180 - u.pivot.rotation.y) * 0.3;
      u.lever.rotation.z += (-s.lever * Math.PI / 180 - u.lever.rotation.z) * 0.3;
      u.ring.material.color.setHex(s.held ? (s.unlocked ? C.teal : C.amber) : 0xffffff);
      u.ring.visible = !s.held || !s.unlocked;
    }
  });

  // ------------------------------------------------------------------ 2. sendok
  VRWorld.register("sendok", {
    build: function (ctx) {
      var g = new THREE.Group(), o = L.DEFAULTS.sendok;
      var table = box(0.9, 0.02, 0.3, ctx.mat(0xd9c3a5)); table.position.set(0, -0.23, -0.04); g.add(table);
      var bowl = new THREE.Mesh(new THREE.SphereGeometry(o.bowlR, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), ctx.mat(C.white, { r: 0.35 }));
      bowl.material.side = THREE.DoubleSide; bowl.position.set(o.bowl.x, o.bowl.y - 0.005, 0); g.add(bowl);
      var soup = cyl(o.bowlR * 0.9, o.bowlR * 0.9, 0.004, ctx.mat(0xf2c14e, { r: 0.4 }), 28); soup.position.set(o.bowl.x, o.bowl.y - 0.012, 0); g.add(soup);
      var target = new THREE.Mesh(new THREE.TorusGeometry(o.mouthR, 0.004, 8, 40), new THREE.MeshBasicMaterial({ color: C.teal }));
      target.position.set(o.mouth.x, o.mouth.y, 0); g.add(target);
      var tl = ctx.label(0.14, 0.035); tl.set("Mulut", "#0F3D6E"); tl.mesh.position.set(o.mouth.x, o.mouth.y + o.mouthR + 0.025, 0); g.add(tl.mesh);
      var spoon = new THREE.Group();
      var handle = box(0.008, 0.13, 0.004, ctx.mat(C.metal, { m: 0.8, r: 0.25 })); handle.position.y = -0.065; spoon.add(handle);
      var head = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 10), ctx.mat(C.metal, { m: 0.8, r: 0.25 })); head.scale.set(1, 1.35, 0.35); head.position.y = 0.012; spoon.add(head);
      var food = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), ctx.mat(0xf2c14e)); food.scale.set(1, 1, 0.6); food.position.set(0, 0.012, 0.006); spoon.add(food);
      g.add(spoon);
      var drops = [];
      for (var i = 0; i < 6; i++) { var dr = new THREE.Mesh(new THREE.SphereGeometry(0.005, 8, 6), ctx.mat(0xf2c14e)); dr.visible = false; dr.userData.v = new V3(); g.add(dr); drops.push(dr); }
      g.userData = { spoon: spoon, food: food, target: target, drops: drops, s: L.sendok.create() };
      addLabel(ctx, g);
      return g;
    },
    reset: function (ctx, g) { g.userData.s = L.sendok.create(); },
    update: function (ctx, g, f, dt, d) {
      var u = g.userData, P = ctx.P;
      u.spoon.visible = !!f.tracking;
      if (f.tracking) {
        var dir = new V3().subVectors(P[8], P[5]).normalize();
        u.spoon.position.set(f.tip.x, f.tip.y, P[8].z + 0.01);
        u.spoon.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir);
      }
      var r = L.sendok.step(u.s, f);
      handleEvents(ctx, g, r, function (e) {
        if (e.type === "spill") u.drops.forEach(function (dr) { dr.visible = true; dr.position.copy(u.spoon.position); dr.userData.v.set((Math.random() - 0.5) * 0.3, 0.1, (Math.random() - 0.5) * 0.1); });
      });
      u.food.visible = u.s.loaded;
      u.target.material.color.setHex(u.s.loaded ? C.amber : C.teal);
      hintText(ctx, g, r);
    },
    tick: function (ctx, g, dt) {
      g.userData.drops.forEach(function (dr) {
        if (!dr.visible) return;
        dr.userData.v.y -= 1.2 * dt; dr.position.addScaledVector(dr.userData.v, dt);
        if (dr.position.y < -0.215) dr.visible = false;
      });
      g.userData.target.rotation.z += dt * 0.8;
    }
  });

  // ------------------------------------------------------------------ 3. tombol mesin cuci
  VRWorld.register("mesincuci", {
    build: function (ctx) {
      var g = new THREE.Group(), o = L.DEFAULTS.mesincuci;
      var body = box(0.56, 0.56, 0.06, ctx.mat(C.white, { r: 0.4 })); body.position.set(0, -0.08, -0.05); g.add(body);
      var panel = box(0.56, 0.16, 0.065, ctx.mat(0xdfe5ea, { r: 0.4 })); panel.position.set(0, 0.0, -0.045); g.add(panel);
      var door = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.018, 12, 48), ctx.mat(0x9aa4ae, { m: 0.6, r: 0.3 })); door.position.set(0, -0.23, -0.01); g.add(door);
      var glass = new THREE.Mesh(new THREE.CircleGeometry(0.11, 40), new THREE.MeshStandardMaterial({ color: 0x7fb3d5, transparent: true, opacity: 0.6, roughness: 0.1 })); glass.position.set(0, -0.23, -0.012); g.add(glass);
      var marks = [];
      o.programs.forEach(function (deg) {
        var a = deg * Math.PI / 180, m = new THREE.Mesh(new THREE.CircleGeometry(0.009, 16), new THREE.MeshBasicMaterial({ color: 0x94a3b8 }));
        m.position.set(o.knob.x + Math.sin(a) * 0.072, o.knob.y + Math.cos(a) * 0.072, -0.01); g.add(m); marks.push({ deg: deg, mesh: m });
      });
      var knob = new THREE.Group(); knob.position.set(o.knob.x, o.knob.y, -0.005); g.add(knob);
      knob.add(cyl(0.05, 0.052, 0.03, ctx.mat(0x334155, { r: 0.5 }), 40).rotateX(Math.PI / 2));
      var grip = box(0.02, 0.085, 0.022, ctx.mat(0x475569, { r: 0.5 })); grip.position.z = 0.02; knob.add(grip);
      var pointer = box(0.006, 0.026, 0.004, new THREE.MeshBasicMaterial({ color: C.amber })); pointer.position.set(0, 0.03, 0.032); knob.add(pointer);
      var ring = new THREE.Mesh(new THREE.RingGeometry(0.056, 0.062, 48, 1, 0, Math.PI * 2), new THREE.MeshBasicMaterial({ color: C.teal, transparent: true, opacity: 0.7 })); ring.position.set(o.knob.x, o.knob.y, -0.008); g.add(ring);
      g.userData = { knob: knob, marks: marks, ring: ring, s: L.mesincuci.create() };
      addLabel(ctx, g);
      return g;
    },
    reset: function (ctx, g) { g.userData.s = L.mesincuci.create(); },
    update: function (ctx, g, f, dt) {
      var u = g.userData, r = L.mesincuci.step(u.s, f, dt);
      handleEvents(ctx, g, r); hintText(ctx, g, r);
    },
    tick: function (ctx, g, dt) {
      var u = g.userData, s = u.s;
      u.knob.rotation.z += (-s.angle * Math.PI / 180 - u.knob.rotation.z) * 0.35;
      u.marks.forEach(function (m) { m.mesh.material.color.setHex(m.deg === s.target ? (s.hold > 0 ? C.teal : C.amber) : 0x94a3b8); m.mesh.scale.setScalar(m.deg === s.target ? 1.5 + Math.sin(ctx.time() * 6) * 0.15 : 1); });
      u.ring.material.color.setHex(s.held ? C.teal : 0xffffff);
    }
  });

  // ------------------------------------------------------------------ 4. celengan
  VRWorld.register("celengan", {
    build: function (ctx) {
      var g = new THREE.Group(), o = L.DEFAULTS.celengan;
      var table = box(0.9, 0.02, 0.3, ctx.mat(0x8fb1a9)); table.position.set(0, -0.23, -0.04); g.add(table);
      var tray = cyl(0.07, 0.075, 0.012, ctx.mat(0x5b6470), 32); tray.position.set(o.tray.x, -0.214, 0); g.add(tray);
      var coinM = ctx.mat(C.gold, { m: 0.7, r: 0.3 }), pile = [];
      for (var i = 0; i < 7; i++) { var c = cyl(0.017, 0.017, 0.004, coinM, 24); c.position.set(o.tray.x + Math.cos(i * 2.4) * 0.035 * (i ? 1 : 0), -0.204 + (i % 2) * 0.004, Math.sin(i * 2.4) * 0.03 * (i ? 1 : 0)); g.add(c); pile.push(c); }
      var pig = new THREE.Group(); pig.position.set(o.slot.x, -0.12, -0.01); g.add(pig);
      var pinkM = ctx.mat(C.pink, { r: 0.45 });
      var torso = new THREE.Mesh(new THREE.SphereGeometry(0.09, 32, 20), pinkM); torso.scale.set(1.25, 1, 0.95); pig.add(torso);
      var snout = cyl(0.03, 0.03, 0.03, pinkM, 20); snout.rotation.z = Math.PI / 2; snout.position.set(-0.115, -0.005, 0.0); pig.add(snout);
      [-1, 1].forEach(function (sd) { var ear = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.04, 12), pinkM); ear.position.set(-0.06, 0.08, sd * 0.035); pig.add(ear); });
      [[-0.06, -0.04], [0.06, -0.04], [-0.06, 0.04], [0.06, 0.04]].forEach(function (p) { var leg = cyl(0.015, 0.015, 0.03, pinkM, 12); leg.position.set(p[0], -0.09, p[1]); pig.add(leg); });
      var slot = box(o.slotHalfW * 2, 0.006, 0.012, ctx.mat(0x3b2430)); slot.position.set(0, 0.09, 0); pig.add(slot);
      var zone = new THREE.Mesh(new THREE.PlaneGeometry(o.slotHalfW * 2, o.slotH), new THREE.MeshBasicMaterial({ color: C.teal, transparent: true, opacity: 0.18, depthWrite: false }));
      zone.position.set(o.slot.x, o.slot.y + o.slotH / 2, 0.02); g.add(zone);
      var held = cyl(0.017, 0.017, 0.004, coinM, 24); held.rotation.x = Math.PI / 2; held.visible = false; g.add(held);
      var fall = cyl(0.017, 0.017, 0.004, coinM, 24); fall.rotation.x = Math.PI / 2; fall.visible = false; fall.userData = { v: 0, into: false }; g.add(fall);
      g.userData = { pig: pig, zone: zone, held: held, fall: fall, pile: pile, saved: 0, s: L.celengan.create() };
      addLabel(ctx, g);
      return g;
    },
    reset: function (ctx, g) { g.userData.s = L.celengan.create(); g.userData.saved = 0; },
    update: function (ctx, g, f) {
      var u = g.userData, r = L.celengan.step(u.s, f);
      handleEvents(ctx, g, r, function (e) {
        if (e.type === "rep" || e.type === "miss") { u.fall.visible = true; u.fall.position.set(e.at.x, e.at.y, 0); u.fall.userData = { v: 0, into: e.type === "rep" }; }
        if (e.type === "rep") u.saved++;
      });
      u.held.visible = u.s.held;
      if (u.s.held && u.s.coin) u.held.position.set(u.s.coin.x, u.s.coin.y, ctx.P[8].z);
      u.zone.material.opacity = u.s.held && L.celengan.inSlot(u.s, u.s.coin || f.pinchPt) ? 0.45 : 0.18;
      hintText(ctx, g, r);
    },
    tick: function (ctx, g, dt) {
      var u = g.userData, fl = u.fall;
      if (fl.visible) {
        fl.userData.v -= 1.4 * dt; fl.position.y += fl.userData.v * dt;
        if (fl.userData.into && fl.position.y < -0.06) { fl.visible = false; u.pig.scale.setScalar(1.06); }
        if (!fl.userData.into && fl.position.y < -0.2) fl.visible = false;
      }
      u.pig.scale.lerp(new V3(1, 1, 1), 0.1);
    }
  });

  // ------------------------------------------------------------------ 5. lanyard / meronce tali
  VRWorld.register("lanyard", {
    build: function (ctx) {
      var g = new THREE.Group();
      var board = box(0.56, 0.24, 0.015, ctx.mat(0xe7d7b8, { r: 0.7 })); board.position.set(0.025, 0.0, -0.03); g.add(board);
      var holesG = new THREE.Group(); g.add(holesG);
      var aglet = cyl(0.006, 0.006, 0.03, ctx.mat(C.blue, { r: 0.4 }), 12); aglet.rotation.z = Math.PI / 2; g.add(aglet);
      var cordM = ctx.mat(C.red, { r: 0.6 });
      g.userData = { holesG: holesG, aglet: aglet, cordM: cordM, cord: null, key: "", s: L.lanyard.create(), pi: -1 };
      addLabel(ctx, g);
      return g;
    },
    reset: function (ctx, g) { g.userData.s = L.lanyard.create(); g.userData.pi = -1; },
    buildHoles: function (ctx, g) {
      var u = g.userData; while (u.holesG.children.length) u.holesG.remove(u.holesG.children[0]);
      L.lanyard.holes(u.s).forEach(function (h, i) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.004, 8, 28), ctx.mat(0x8a8f98, { m: 0.7, r: 0.3 }));
        ring.position.set(h.x, h.y, -0.018); u.holesG.add(ring);
        var hole = new THREE.Mesh(new THREE.CircleGeometry(0.013, 20), new THREE.MeshBasicMaterial({ color: 0x3a2a1a })); hole.position.set(h.x, h.y, -0.021); u.holesG.add(hole);
      });
      u.pi = u.s.pi;
    },
    update: function (ctx, g, f) {
      var u = g.userData;
      if (u.pi !== u.s.pi) this.buildHoles(ctx, g);
      var r = L.lanyard.step(u.s, f);
      handleEvents(ctx, g, r);
      if (u.pi !== u.s.pi) this.buildHoles(ctx, g);
      hintText(ctx, g, r);
    },
    tick: function (ctx, g) {
      var u = g.userData, s = u.s;
      if (u.pi !== s.pi) this.buildHoles(ctx, g);
      u.holesG.children.forEach(function (m, k) { if (k % 2 === 0) m.material.color.setHex(k / 2 < s.done ? C.teal : (k / 2 === s.done ? C.amber : 0x8a8f98)); });
      u.aglet.position.set(s.tip.x, s.tip.y, 0.0);
      var pts = s.path.concat([s.tip]), key = pts.map(function (p) { return p.x.toFixed(3) + "," + p.y.toFixed(3); }).join(";");
      if (key === u.key) return; u.key = key;
      if (u.cord) { g.remove(u.cord); u.cord.geometry.dispose(); }
      var v = pts.map(function (p, i) { return new V3(p.x, p.y, (i > 0 && i < pts.length - 1) ? -0.02 : 0.0); });
      if (v.length < 2) v.push(v[0].clone().add(new V3(0.001, 0, 0)));
      u.cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v, false, "centripetal"), Math.max(8, v.length * 12), 0.004, 6), u.cordM);
      g.add(u.cord);
    }
  });
})();
