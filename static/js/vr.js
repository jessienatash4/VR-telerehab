/* vr.js - dunia 3D di HP: tangan virtual, 4 aktivitas, mode stereo untuk holder cardboard.
   Pemetaan landmark -> dunia:  x=(lx-0.5)*SCALE*aspek, y=-(ly-0.5)*SCALE, z=-lz*SCALE*aspek
   Kamera berada di z=0.52 menghadap titik asal. Memerlukan three.min.js (r149, global THREE). */
window.VRWorld = (function () {
  "use strict";
  var TIPS = { 4: 1, 8: 1, 12: 1, 16: 1, 20: 1 };
  var TIP_COLOR = [0xf0b34a, 0x3cc8c0, 0x7cc4ff, 0xc89bff, 0xff8fa3];
  var opt = { scale: 0.5, eye: 0.02, lens: false, k1: 0.22, k2: 0.06 };
  var BASE = new THREE.Vector3(0, 0, 0.52);

  var renderer, scene, camera, rt, postScene, postCam, postMat;
  var hand, hand2, P = [], P2 = [];
  var vr = false, asp = 1.78, sid = null, act = null, last = null, info = null, hudKey = "";
  var hud = { mesh: null, cv: null, ctx: null, tex: null };
  var props = {}, tmp = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  var gyro = { on: false, got: false, yawOff: 0, dev: new THREE.Quaternion() }, drag = { yaw: 0, pitch: 0, down: false, x: 0, y: 0 };
  var headQ = new THREE.Quaternion(), tgtQ = new THREE.Quaternion(), size = new THREE.Vector2(), clockT = 0;
  var STATUS_BG = { ideal: "#137333", stiff: "#9A5B00", jerky: "#9A5B00", unstable: "#BA1A1A", idle: "#1E293B", ready: "#0F3D6E", paused: "#0F3D6E" };
  var paintColor = new THREE.Color(0xef5b62);
  var modelLoader = null;
  // aktivitas tambahan (static/js/adl/*) yang didaftarkan lewat VRWorld.register()
  var mods = {}, modCtx = null, sender = null, taskN = 0, feat = { roll: 0, rawRoll: null, pinch: false }, lastUpd = 0;

  function mapPt(p, out) { out.set((p[0] - 0.5) * opt.scale * asp, -(p[1] - 0.5) * opt.scale, -p[2] * opt.scale * asp); return out; }

  // ------------------------------------------------------------------ init
  function init(canvas) {
    try { renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true }); } catch (e) { return false; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdce8ef);
    scene.fog = null;
    camera = new THREE.PerspectiveCamera(60, 1, 0.01, 50);
    camera.position.copy(BASE);
    scene.add(camera);
    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    var sun = new THREE.DirectionalLight(0xffffff, 0.9); sun.position.set(0.3, 0.6, 0.8); scene.add(sun);
    buildHand(); buildProps(); buildMods(); buildHud(); buildPost(); loadModels();
    resize();
    window.addEventListener("resize", resize);
    canvas.addEventListener("pointerdown", function (e) { drag.down = true; drag.x = e.clientX; drag.y = e.clientY; });
    window.addEventListener("pointerup", function () { drag.down = false; });
    window.addEventListener("pointermove", function (e) {
      if (!drag.down || gyro.on) return;
      drag.yaw = clamp(drag.yaw - (e.clientX - drag.x) * 0.004, -0.7, 0.7);
      drag.pitch = clamp(drag.pitch - (e.clientY - drag.y) * 0.004, -0.5, 0.5);
      drag.x = e.clientX; drag.y = e.clientY;
    });
    var prev = performance.now();
    (function loop(now) { requestAnimationFrame(loop); var dt = Math.min((now - prev) / 1000, 0.1); prev = now; clockT += dt; tick(dt); render(); })(prev);
    return true;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function normalizeModel(root, targetSize) {
    var box = new THREE.Box3().setFromObject(root);
    var size = box.getSize(new THREE.Vector3());
    var largest = Math.max(size.x, size.y, size.z) || 1;
    root.scale.multiplyScalar(targetSize / largest);
    box.setFromObject(root);
    var center = box.getCenter(new THREE.Vector3());
    root.position.sub(center);
  }

  function loadModels() {
    if (!THREE.GLTFLoader) return;
    modelLoader = new THREE.GLTFLoader();
    modelLoader.load("/static/models/View.glb", function (gltf) {
      var room = gltf.scene;
      var sky = null;
      room.updateMatrixWorld(true);
      room.traverse(function (child) {
        if (child.isMesh && child.name.indexOf("Sphere002") === 0) sky = child;
      });
      if (sky && sky.parent) sky.parent.remove(sky);
      var bounds = new THREE.Box3().setFromObject(room);
      var center = bounds.getCenter(new THREE.Vector3());
      var roomScale = 0.2;
      room.scale.setScalar(roomScale);
      room.position.set(
        -center.x * roomScale,
        -0.75 - bounds.min.y * roomScale,
        -center.z * roomScale
      );
      room.traverse(function (child) {
        if (!child.isMesh || !child.material) return;
        child.frustumCulled = false;
        var materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach(function (material) {
          material.side = THREE.DoubleSide;
        });
      });
      scene.add(room);
    }, undefined, function (error) { console.error("View.glb failed:", error); });
    modelLoader.load("/static/models/Easel.glb", function (gltf) {
      var easel = gltf.scene;
      normalizeModel(easel, 1.2);
      easel.position.set(0, -0.48, -0.45);
      easel.traverse(function (child) {
        if (child.isMesh) child.castShadow = false;
      });
      props.melukis.add(easel);
    }, undefined, function (error) { console.error("Easel.glb failed:", error); });
    modelLoader.load("/static/models/hand.glb", function (gltf) {
      gltf.scene.updateMatrixWorld(true);
      var source = null;
      gltf.scene.traverse(function (child) {
        if (!source && child.isMesh) source = child;
      });
      if (!source) {
        console.error("hand.glb contains no hand mesh.");
        return;
      }
      var geometry = source.geometry.clone().applyMatrix4(source.matrixWorld);
      geometry.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      var bounds = new THREE.Box3().setFromBufferAttribute(geometry.attributes.position);
      var length = bounds.max.z - bounds.min.z;
      var center = bounds.getCenter(new THREE.Vector3());
      geometry.translate(-center.x, -center.y, -bounds.min.z);
      var material = source.material.clone();
      material.side = THREE.DoubleSide;
      var model = new THREE.Mesh(geometry, material);
      hand.add(model);
      hand.userData.model = model;
      var model2 = model.clone(true);
      hand2.add(model2);
      hand2.userData.model = model2;
      hand.userData.modelLength = hand2.userData.modelLength = length;
    });
  }

  function buildHand() {
    hand = new THREE.Group(); hand.visible = false; scene.add(hand);
    hand2 = new THREE.Group(); hand2.visible = false; scene.add(hand2);
    for (var i = 0; i < 21; i++) {
      P.push(new THREE.Vector3());
      P2.push(new THREE.Vector3());
    }
  }
  function updateHand(lm, second) {
    var ps = second ? P2 : P;
    for (var i = 0; i < 21; i++) mapPt(lm[i], ps[i]);
    var modelGroup = second ? hand2 : hand;
    var model = modelGroup.userData.model;
    if (!model) return;
    var forward = ps[12].clone().sub(ps[0]);
    var width = ps[5].clone().sub(ps[17]);
    if (forward.lengthSq() < 1e-8 || width.lengthSq() < 1e-8) return;
    var handLength = forward.length();
    forward.normalize();
    width.addScaledVector(forward, -width.dot(forward)).normalize();
    var normal = new THREE.Vector3().crossVectors(forward, width).normalize();
    width.crossVectors(normal, forward).normalize();
    var basis = new THREE.Matrix4().makeBasis(width, normal, forward);
    modelGroup.position.copy(ps[0]);
    model.quaternion.setFromRotationMatrix(basis);
    var modelScale = handLength / (modelGroup.userData.modelLength || 1);
    model.scale.setScalar(modelScale);
  }

  // ------------------------------------------------------------ aktivitas
  function mat(c, o) { o = o || {}; return new THREE.MeshStandardMaterial({ color: c, roughness: o.r == null ? 0.7 : o.r, metalness: o.m || 0, emissive: o.e || 0x000000 }); }

  function landscapeTexture() {
    var c = document.createElement("canvas"); c.width = 512; c.height = 384; var g = c.getContext("2d");
    var sky = g.createLinearGradient(0, 0, 0, 384); sky.addColorStop(0, "#cfe8ff"); sky.addColorStop(1, "#fff4dc"); g.fillStyle = sky; g.fillRect(0, 0, 512, 384);
    g.fillStyle = "#ffe29a"; g.beginPath(); g.arc(400, 90, 34, 0, 6.3); g.fill();
    g.fillStyle = "#b9d7b0"; g.beginPath(); g.moveTo(0, 300); g.quadraticCurveTo(130, 210, 260, 290); g.quadraticCurveTo(380, 230, 512, 300); g.lineTo(512, 384); g.lineTo(0, 384); g.fill();
    g.fillStyle = "#8fbf8a"; g.beginPath(); g.moveTo(0, 340); g.quadraticCurveTo(200, 290, 512, 345); g.lineTo(512, 384); g.lineTo(0, 384); g.fill();
    var t = new THREE.CanvasTexture(c); return t;
  }

  function buildProps() {
    // --- melukis
    var p = new THREE.Group(); props.melukis = p; scene.add(p);
    var paintTexture = landscapeTexture();
    var canvasMat = new THREE.MeshBasicMaterial({ map: paintTexture });
    p.userData.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), canvasMat); p.userData.plane.position.set(0, 0.075, -0.012); p.userData.plane.renderOrder = -1; p.add(p.userData.plane);
    p.userData.paintTexture = paintTexture;
    p.userData.paintCanvas = paintTexture.image;
    p.userData.paintCtx = p.userData.paintCanvas.getContext("2d");
    p.userData.lastPaint = null;
    p.userData.guideKey = ""; p.userData.guide = null;
    var N = 900, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.setDrawRange(0, 0);
    p.userData.trail = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.011, vertexColors: true, sizeAttenuation: true }));
    p.userData.trail.frustumCulled = false; p.userData.n = 0; p.add(p.userData.trail);
    var brush = new THREE.Group();
    var handle = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0055, 0.16, 10), mat(0x8a5a2b)); handle.position.y = -0.09; brush.add(handle);
    var tip = new THREE.Mesh(new THREE.ConeGeometry(0.0075, 0.03, 10), mat(0xef5b62)); tip.position.y = 0.012; brush.add(tip);
    p.userData.brush = brush; p.userData.brushTip = tip; p.add(brush);

    // --- memasak
    var c = new THREE.Group(); props.memasak = c; scene.add(c);
    var board = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 0.24), mat(0xc79a62)); board.position.set(0, -0.2, 0); c.add(board);
    c.userData.slices = [];
    for (var i = 0; i < 15; i++) {
      var r = 0.03 - i * 0.0012, s = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.92, r, 0.02, 20), mat(0xea7a1a, { r: 0.5 }));
      s.rotation.z = Math.PI / 2; s.userData.home = new THREE.Vector3(-0.27 + i * 0.0385, -0.19 + r, 0); s.position.copy(s.userData.home); c.add(s); c.userData.slices.push(s);
    }
    var knife = new THREE.Group();
    var blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.026, 0.004), mat(0xcfd6dd, { m: 0.8, r: 0.25 })); blade.position.x = 0.055; knife.add(blade);
    var kh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.014, 0.012), mat(0x2b2f36)); kh.position.x = -0.025; knife.add(kh);
    c.userData.knife = knife; c.add(knife);

    // --- gitar
    var g = new THREE.Group(); props.gitar = g; scene.add(g);
    var neck = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.72, 0.02), mat(0x4a2c17)); neck.position.set(0, 0.02, -0.03); g.add(neck);
    var fb = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.72, 0.006), mat(0x2a190d, { r: 0.5 })); fb.position.set(0, 0.02, -0.018); g.add(fb);
    for (var f = 0; f < 9; f++) { var fr = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.004, 0.006), mat(0xcfd6dd, { m: 0.8, r: 0.3 })); fr.position.set(0, -0.3 + f * 0.08, -0.013); g.add(fr); }
    g.userData.strings = [];
    for (var s2 = 0; s2 < 6; s2++) {
      var x = -0.16 + s2 * 0.064, st = new THREE.Mesh(new THREE.CylinderGeometry(0.0013 + (5 - s2) * 0.0002, 0.0013 + (5 - s2) * 0.0002, 0.72, 6), mat(0xe8dca8, { m: 0.6, r: 0.3 }));
      st.position.set(x, 0.02, -0.01); g.add(st); g.userData.strings.push(x);
    }
    g.userData.glow = [];
    for (var t2 = 0; t2 < 5; t2++) { var gl = new THREE.Mesh(new THREE.SphereGeometry(0.012, 14, 14), new THREE.MeshBasicMaterial({ color: TIP_COLOR[t2], transparent: true, opacity: 0.85 })); gl.visible = false; g.add(gl); g.userData.glow.push(gl); }

    // --- balok
    var b = new THREE.Group(); props.balok = b; scene.add(b);
    var table = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.26), mat(0x334155)); table.position.set(0, -0.21, 0); b.add(table);
    b.userData.blocks = []; b.userData.held = null; b.userData.pinched = false;
    var colors = [0xef6b5e, 0xf0b34a, 0x3cc8c0, 0x6aa9ff, 0xb68cff];
    for (var k = 0; k < 5; k++) {
      var bl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), mat(colors[k], { r: 0.45 })); bl.userData = { vy: 0, home: new THREE.Vector3(-0.17 + k * 0.085, -0.175, 0) };
      bl.position.copy(bl.userData.home); b.add(bl); b.userData.blocks.push(bl);
    }
    Object.keys(props).forEach(function (k2) { props[k2].visible = false; });
  }

  // ------------------------------------------------- aktivitas modul (ADL)
  function makeLabel(w, h) {
    var cv = document.createElement("canvas"); cv.width = 1024; cv.height = Math.round(1024 * h / w);
    var g = cv.getContext("2d"), tex = new THREE.CanvasTexture(cv), text = "", flashUntil = 0;
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    function draw(t, bg) {
      g.clearRect(0, 0, cv.width, cv.height); if (!t) { tex.needsUpdate = true; return; }
      g.fillStyle = bg || "rgba(15,61,110,0.88)"; g.beginPath(); (g.roundRect ? g.roundRect(0, 0, cv.width, cv.height, cv.height / 3) : g.rect(0, 0, cv.width, cv.height)); g.fill();
      var fs = Math.round(cv.height * 0.5); g.font = "700 " + fs + "px Mulish, system-ui, sans-serif";
      while (g.measureText(t).width > cv.width - 40 && fs > 12) { fs -= 2; g.font = "700 " + fs + "px Mulish, system-ui, sans-serif"; }
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, cv.width / 2, cv.height / 2 + 2); tex.needsUpdate = true;
    }
    return {
      mesh: mesh,
      set: function (t, bg) { text = t; if (clockT > flashUntil) draw(t, bg); },
      flash: function (t, bg) { flashUntil = clockT + 1.0; draw(t, bg); setTimeout(function () { if (clockT >= flashUntil - 0.05) draw(text); }, 1050); }
    };
  }
  function buildMods() {
    modCtx = {
      mat: mat, label: makeLabel, P: P, time: function () { return clockT; },
      running: function () { return !!(last && last.session && last.session.state === "running"); },
      // satu tugas selesai: hitung hanya saat sesi berjalan, kirim angka kumulatif agar idempoten
      rep: function () {
        if (!modCtx.running() || !sender) return;
        taskN++; sender({ cmd: "task_rep", sid: sid, n: taskN });
      }
    };
    Object.keys(mods).forEach(buildMod);
  }
  function buildMod(name) {
    var m = mods[name]; if (m.group || !modCtx) return;
    m.group = m.build(modCtx); m.group.visible = false; scene.add(m.group); props[name] = m.group;
  }
  function register(name, m) { mods[name] = m; if (scene) { buildMod(name); if (act === name) showActivity(name); } }
  function unwrapDeg(prev, cur) { var d = cur - prev; while (d > 180) d -= 360; while (d < -180) d += 360; return d; }
  function features(d) {
    if (!d.tracking) { feat.rawRoll = null; feat.pinch = false; return { tracking: false, palm: { x: 0, y: 0 }, pinchPt: { x: 0, y: 0 }, tip: { x: 0, y: 0 }, grip: false, pinch: false, roll: feat.roll }; }
    var m = d.metrics || {}, palm = { x: 0, y: 0 };
    [0, 5, 9, 13, 17].forEach(function (i) { palm.x += P[i].x / 5; palm.y += P[i].y / 5; });
    var raw = Math.atan2(P[9].y - P[0].y, P[9].x - P[0].x) * 180 / Math.PI;
    if (feat.rawRoll == null) feat.roll = raw; else feat.roll += unwrapDeg(feat.rawRoll, raw);
    feat.rawRoll = raw;
    var ratio = m.pinch == null ? 1 : m.pinch;
    feat.pinch = feat.pinch ? ratio < 0.5 : ratio < 0.3;
    return {
      tracking: true, palm: palm, roll: feat.roll, pinch: feat.pinch,
      pinchPt: { x: (P[4].x + P[8].x) / 2, y: (P[4].y + P[8].y) / 2 }, tip: { x: P[8].x, y: P[8].y },
      grip: m.state === "closed" || d.gesture === "kepalan"
    };
  }

  function showActivity(a) {
    act = a;
    Object.keys(props).forEach(function (k) { props[k].visible = k === a; });
  }
  function resetActivity() {
    var p = props.melukis; p.userData.n = 0; p.userData.trail.geometry.setDrawRange(0, 0);
    props.memasak.userData.slices.forEach(function (s) { s.position.copy(s.userData.home); s.rotation.set(0, 0, Math.PI / 2); });
    props.balok.userData.blocks.forEach(function (bl) { bl.position.copy(bl.userData.home); bl.userData.vy = 0; });
    props.balok.userData.held = null; props.balok.userData.pinched = false;
    taskN = 0;
    Object.keys(mods).forEach(function (k) { if (mods[k].group && mods[k].reset) mods[k].reset(modCtx, mods[k].group); });
  }

  var C_GOOD = new THREE.Color(0x3cc8c0), C_WARN = new THREE.Color(0xf0b34a), C_BAD = new THREE.Color(0xef6b5e);
  function updateMelukis(d) {
    var p = props.melukis, u = p.userData;
    u.brushTip.material.color.copy(paintColor);
    u.plane.scale.set(opt.scale * 0.46, opt.scale * 0.58, 1);
    var key = d.guide ? d.guide[0].join(",") + "|" + d.guide[8].join(",") + "|" + asp.toFixed(2) + "|" + opt.scale : "";
    if (key !== u.guideKey) {
      u.guideKey = key;
      if (u.guide) { p.remove(u.guide); u.guide.geometry.dispose(); u.guide = null; }
      if (d.guide) {
        var pts = d.guide.map(function (q) { return new THREE.Vector3((q[0] - 0.5) * opt.scale * asp, -(q[1] - 0.5) * opt.scale, 0.001); });
        u.guide = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.0032, 6), new THREE.MeshBasicMaterial({ color: 0x0284c7 }));
        p.add(u.guide);
      }
    }
    if (!d.tracking) { u.brush.visible = false; u.lastPaint = null; return; }
    u.brush.visible = true;
    var tip = P[8], dir = tmp.subVectors(P[8], P[7]).normalize();
    u.brush.position.copy(tip); u.brush.quaternion.setFromUnitVectors(UP, dir);
    var running = d.session && d.session.state === "running";
    if (running) {
      var n = u.n, pos = u.trail.geometry.attributes.position, col = u.trail.geometry.attributes.color;
      var x = tip.x, y = tip.y;
      if (n === 0 || Math.hypot(x - pos.array[(n - 1) * 3], y - pos.array[(n - 1) * 3 + 1]) > 0.004) {
        if (n >= 900) { n = 0; }
        var c = paintColor;
        pos.setXYZ(n, x, y, 0.003); col.setXYZ(n, c.r, c.g, c.b); u.n = n + 1;
        pos.needsUpdate = true; col.needsUpdate = true; u.trail.geometry.setDrawRange(0, u.n);
        var canvas = u.paintCanvas, ctx = u.paintCtx;
        var px = (x / u.plane.scale.x + 0.5) * canvas.width;
        var py = (0.5 - (y - u.plane.position.y) / u.plane.scale.y) * canvas.height;
        ctx.strokeStyle = "#" + paintColor.getHexString();
        ctx.fillStyle = ctx.strokeStyle;
        ctx.lineWidth = Math.max(3, 0.012 / u.plane.scale.x * canvas.width);
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        if (u.lastPaint) {
          ctx.beginPath(); ctx.moveTo(u.lastPaint.x, u.lastPaint.y); ctx.lineTo(px, py); ctx.stroke();
        } else {
          ctx.beginPath(); ctx.arc(px, py, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill();
        }
        u.lastPaint = { x: px, y: py };
        u.paintTexture.needsUpdate = true;
      }
    } else { u.lastPaint = null; }
  }

  function updateMemasak(d) {
    var c = props.memasak.userData, reps = d.session ? d.session.reps : 0;
    c.slices.forEach(function (s, i) {
      var cut = i < reps, target = s.userData.home.clone(); if (cut) { target.z += 0.07; target.y += 0.0; target.x += (i % 2 ? 0.01 : -0.01); }
      s.position.lerp(target, 0.2); s.rotation.y += ((cut ? 0.5 : 0) - s.rotation.y) * 0.2;
    });
    var k = c.knife; k.visible = !!d.tracking;
    if (d.tracking) {
      var closed = d.metrics.state === "closed" || d.gesture === "kepalan";
      k.position.set(P[8].x + 0.02, P[8].y + (closed ? 0.0 : 0.05), P[8].z);
      k.rotation.set(0, 0, closed ? -1.15 : -0.7);
    }
  }

  function updateGitar(d) {
    var g = props.gitar.userData;
    g.glow.forEach(function (gl) { gl.visible = false; });
    if (!d.tracking) return;
    var tips = [4, 8, 12, 16, 20], ext = (d.metrics.angles || []);
    for (var i = 0; i < 5; i++) {
      var tp = P[tips[i]];
      if (Math.abs(tp.x) > 0.21 || tp.y < -0.33 || tp.y > 0.37) continue;
      if (ext[i] != null && ext[i] < 100) continue; // jari terlalu menekuk: tidak menekan senar
      var best = g.strings[0], bd = 9; g.strings.forEach(function (x) { var dd = Math.abs(x - tp.x); if (dd < bd) { bd = dd; best = x; } });
      var fret = Math.round((tp.y + 0.26) / 0.08), fy = -0.26 + fret * 0.08;
      g.glow[i].position.set(best, fy, 0.0); g.glow[i].visible = true;
    }
  }

  function updateBalok(d, dt) {
    var u = props.balok.userData, bl = u.blocks, size = 0.05, top = -0.2;
    var pinchPt = null, pinching = false;
    if (d.tracking) {
      pinchPt = new THREE.Vector3().addVectors(P[4], P[8]).multiplyScalar(0.5);
      var ratio = d.metrics.pinch;
      if (u.pinched) pinching = ratio < 0.5; else pinching = ratio < 0.3;
    }
    if (pinching && !u.pinched) {
      var best = null, bd = 0.08;
      bl.forEach(function (b) { var dd = Math.hypot(b.position.x - pinchPt.x, b.position.y - pinchPt.y); if (dd < bd) { bd = dd; best = b; } });
      u.held = best;
    }
    if (!pinching) u.held = null;
    u.pinched = pinching;
    if (u.held && pinchPt) { u.held.position.set(pinchPt.x, pinchPt.y, 0); u.held.userData.vy = 0; }
    bl.forEach(function (b) {
      if (b === u.held) return;
      b.userData.vy -= 1.6 * dt; b.position.y += b.userData.vy * dt;
      var floor = top + size / 2 + 0.0;
      bl.forEach(function (o) { if (o !== b && o !== u.held && Math.abs(o.position.x - b.position.x) < size * 0.9 && o.position.y < b.position.y - 0.001) floor = Math.max(floor, o.position.y + size); });
      if (b.position.y <= floor) { b.position.y = floor; b.userData.vy = 0; }
      b.position.z += (0 - b.position.z) * 0.2;
    });
  }

  // ------------------------------------------------------------------ HUD 3D
  function buildHud() {
    hud.cv = document.createElement("canvas"); hud.cv.width = 640; hud.cv.height = 280; hud.ctx = hud.cv.getContext("2d");
    hud.tex = new THREE.CanvasTexture(hud.cv);
    hud.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.175), new THREE.MeshBasicMaterial({ map: hud.tex, transparent: true, depthTest: false }));
    hud.mesh.position.set(0, 0.17, -0.55); hud.mesh.renderOrder = 10; hud.mesh.visible = false; camera.add(hud.mesh);
  }
  function fmt(s) { s = Math.round(s); var m = Math.floor(s / 60), r = s % 60; return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r; }
  function drawHud() {
    if (!info) return;
    var key = [info.status, info.title, info.sub, info.reps, info.target, Math.round(info.elapsed || 0), info.state, info.message].join("|");
    if (key === hudKey) return; hudKey = key;
    var g = hud.ctx, W = 640, H = 280;
    g.clearRect(0, 0, W, H);
    g.fillStyle = STATUS_BG[info.status] || "#1E293B"; g.globalAlpha = 0.9;
    g.beginPath(); (g.roundRect ? g.roundRect(0, 0, W, H, 36) : g.rect(0, 0, W, H)); g.fill(); g.globalAlpha = 1;
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    var title = info.message || info.title || "", fs = 44; g.font = "800 " + fs + "px Mulish, system-ui, sans-serif";
    while (g.measureText(title).width > W - 50 && fs > 24) { fs -= 2; g.font = "800 " + fs + "px Mulish, system-ui, sans-serif"; }
    g.fillText(title, W / 2, 78);
    g.font = "500 26px 'Instrument Sans', system-ui, sans-serif"; g.globalAlpha = 0.92;
    var sub = info.message ? "" : (info.sub || ""); g.fillText(sub.length > 52 ? sub.slice(0, 50) + "…" : sub, W / 2, 140); g.globalAlpha = 1;
    g.font = "600 32px 'Source Code Pro', monospace";
    if (info.target) g.fillText("Rep " + info.reps + "/" + info.target + "   " + fmt(info.elapsed || 0), W / 2, 214);
    hud.tex.needsUpdate = true;
  }

  // ------------------------------------------------------------- post (lensa)
  function buildPost() {
    rt = new THREE.WebGLRenderTarget(2, 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    postScene = new THREE.Scene(); postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    postMat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: rt.texture }, k1: { value: opt.k1 }, k2: { value: opt.k2 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }",
      fragmentShader: "uniform sampler2D tex; uniform float k1; uniform float k2; varying vec2 vUv;" +
        "void main(){ vec2 p=(vUv-0.5)*2.0; float r2=dot(p,p); vec2 q=p*(1.0+k1*r2+k2*r2*r2); vec2 uv=q*0.5+0.5;" +
        "if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0){ gl_FragColor=vec4(0.0,0.0,0.0,1.0); } else { gl_FragColor=texture2D(tex,uv); } }",
      depthTest: false, depthWrite: false
    });
    postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
  }

  // -------------------------------------------------------------- render
  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    var db = renderer.getDrawingBufferSize(size);
    rt.setSize(Math.max(2, Math.floor(db.x / 2)), Math.max(2, db.y));
  }

  function headTarget() {
    if (gyro.on && gyro.got) {
      var yaw = new THREE.Quaternion().setFromAxisAngle(UP, gyro.yawOff);
      return tgtQ.copy(yaw).multiply(gyro.dev);
    }
    return tgtQ.setFromEuler(new THREE.Euler(drag.pitch, drag.yaw, 0, "YXZ"));
  }

  function tick(dt) {
    headQ.slerp(headTarget(), gyro.on ? 0.4 : 0.25);
    if (last && act === "balok" && props.balok.visible) updateBalok(last, dt);
    if (mods[act] && mods[act].group && mods[act].tick) mods[act].tick(modCtx, mods[act].group, dt);
    if (info && vr) drawHud();
  }

  function renderEye(x, w, h, offset) {
    camera.quaternion.copy(headQ);
    var right = tmp.set(1, 0, 0).applyQuaternion(headQ);
    camera.position.copy(BASE).addScaledVector(right, offset);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (opt.lens) {
      renderer.setRenderTarget(rt); renderer.setScissorTest(false); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null);
      postMat.uniforms.k1.value = opt.k1; postMat.uniforms.k2.value = opt.k2;
      renderer.setViewport(x, 0, w, h); renderer.setScissor(x, 0, w, h); renderer.setScissorTest(true);
      renderer.render(postScene, postCam);
    } else {
      renderer.setViewport(x, 0, w, h); renderer.setScissor(x, 0, w, h); renderer.setScissorTest(true);
      renderer.render(scene, camera);
    }
  }

  function render() {
    renderer.getSize(size);
    var w = size.x, h = size.y;
    hud.mesh.visible = vr;
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h); renderer.clear();
    if (!vr) {
      camera.quaternion.copy(headQ); camera.position.copy(BASE);
      camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setScissorTest(false);
      renderer.render(scene, camera);
    } else {
      renderEye(0, w / 2, h, -opt.eye);
      renderEye(w / 2, w / 2, h, opt.eye);
    }
  }

  // --------------------------------------------------------------- publik
  function update(d) {
    last = d;
    var s = d.session || {};
    if (s.sid !== sid) { sid = s.sid; resetActivity(); }
    if (s.activity && s.activity !== act) showActivity(s.activity);
    asp = d.aspect || 1.78;
    var ev = d.eval || {};
    info = { status: ev.status || "idle", title: ev.title, sub: ev.sub, reps: s.reps || 0, target: s.target_rep, elapsed: s.elapsed || 0, state: s.state,
      message: d.tracking ? "" : "Tangan belum terdeteksi" };
    if (d.tracking) {
      var detectedHands = d.hands && d.hands.length ? d.hands : [d];
      hand.visible = detectedHands.length > 0;
      hand2.visible = detectedHands.length > 1;
      if (detectedHands[0]) updateHand(detectedHands[0].landmarks, false);
      if (detectedHands[1]) updateHand(detectedHands[1].landmarks, true);
      if (act === "melukis") updateMelukis(d); else if (act === "memasak") updateMemasak(d); else if (act === "gitar") updateGitar(d);
    } else {
      hand.visible = false;
      hand2.visible = false;
      if (act === "melukis") updateMelukis(d); else if (act === "memasak") updateMemasak(d); else if (act === "gitar") updateGitar(d);
    }
    if (mods[act] && mods[act].group) {
      var now = performance.now(), dt = lastUpd ? Math.min((now - lastUpd) / 1000, 0.2) : 0; lastUpd = now;
      mods[act].update(modCtx, mods[act].group, features(d), dt, d);
    }
  }

  function onOri(e) {
    if (e.alpha == null || e.beta == null) return;
    var orient = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180, d2r = Math.PI / 180;
    var eu = new THREE.Euler(e.beta * d2r, e.alpha * d2r, -e.gamma * d2r, "YXZ"), q = new THREE.Quaternion().setFromEuler(eu);
    q.multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -orient));
    gyro.dev.copy(q);
    if (!gyro.got) { gyro.got = true; recenter(); }
  }
  function recenter() {
    if (!gyro.got) { drag.yaw = 0; drag.pitch = 0; return; }
    var e = new THREE.Euler().setFromQuaternion(gyro.dev, "YXZ"); gyro.yawOff = -e.y;
  }
  function enableGyro() {
    return new Promise(function (res) {
      if (!window.isSecureContext) { res("insecure"); return; }
      if (!("DeviceOrientationEvent" in window)) { res("unsupported"); return; }
      function go() { window.addEventListener("deviceorientation", onOri, true); gyro.on = true; res("ok"); }
      if (typeof DeviceOrientationEvent.requestPermission === "function") {
        DeviceOrientationEvent.requestPermission().then(function (s) { if (s === "granted") go(); else res("denied"); }).catch(function () { res("denied"); });
      } else go();
    });
  }
  function disableGyro() { window.removeEventListener("deviceorientation", onOri, true); gyro.on = false; gyro.got = false; }

  return {
    init: init,
    update: update,
    register: register,
    setSender: function (fn) { sender = fn; },
    setPaintColor: function (color) { paintColor.set(color); },
    setVR: function (on) { vr = !!on; hudKey = ""; },
    isVR: function () { return vr; },
    enableGyro: enableGyro, disableGyro: disableGyro, recenter: recenter,
    gyroActive: function () { return gyro.on && gyro.got; },
    setOptions: function (o) { for (var k in o) if (k in opt) opt[k] = o[k]; if (postMat) { postMat.uniforms.k1.value = opt.k1; postMat.uniforms.k2.value = opt.k2; } },
    getOptions: function () { return JSON.parse(JSON.stringify(opt)); }
  };
})();
