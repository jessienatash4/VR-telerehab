/* Tes logika aktivitas ADL tanpa browser:  node tests/adl_logic.test.js
   Setiap tes memainkan rangkaian gerakan tangan buatan lalu memeriksa repetisi yang terhitung. */
"use strict";
var assert = require("assert");
var L = require("../static/js/adl/logic.js");

function hand(o) {
  var f = { tracking: true, palm: { x: 0, y: 0 }, pinchPt: { x: 0, y: 0 }, tip: { x: 0, y: 0 }, grip: false, pinch: false, roll: 90 };
  for (var k in o) f[k] = o[k];
  return f;
}
function run(mod, s, frames, dt) {
  var ev = [];
  frames.forEach(function (f) { ev = ev.concat(mod.step(s, f, dt || 1 / 30).events); });
  return ev;
}
function count(ev, type) { return ev.filter(function (e) { return e.type === type; }).length; }
function lerp(a, b, n) { var out = []; for (var i = 0; i <= n; i++) out.push(a + (b - a) * i / n); return out; }
var tests = [];
function test(name, fn) { tests.push([name, fn]); }

// ---- pintu
test("pintu: genggam, putar, tarik, tutup = 1 rep", function () {
  var m = L.pintu, s = m.create(), h = m.handle(s), fr = [];
  fr.push(hand({ palm: { x: h.x, y: h.y }, grip: true, roll: 90 }));
  lerp(90, 60, 10).forEach(function (r) { fr.push(hand({ palm: { x: h.x, y: h.y }, grip: true, roll: r })); });   // tekan gagang 30 derajat
  lerp(h.x, 0.2, 20).forEach(function (x) { fr.push(hand({ palm: { x: x, y: 0 }, grip: true, roll: 60 })); });       // tarik ke engsel
  lerp(0.2, h.x, 20).forEach(function (x) { fr.push(hand({ palm: { x: x, y: 0 }, grip: true, roll: 60 })); });       // tutup
  var ev = run(m, s, fr);
  assert.strictEqual(count(ev, "rep"), 1);
});
test("pintu: tanpa memutar pergelangan pintu tetap terkunci", function () {
  var m = L.pintu, s = m.create(), h = m.handle(s), fr = [];
  lerp(h.x, 0.2, 20).forEach(function (x) { fr.push(hand({ palm: { x: x, y: 0 }, grip: true, roll: 90 })); });
  run(m, s, fr);
  assert.strictEqual(s.angle, 0);
});
test("pintu: tangan terbuka (tidak menggenggam) tidak bisa memegang gagang", function () {
  var m = L.pintu, s = m.create(), h = m.handle(s);
  run(m, s, [hand({ palm: { x: h.x, y: h.y }, grip: false })]);
  assert.strictEqual(s.held, false);
});

// ---- sendok
test("sendok: menyendok lalu ke mulut dengan sendok datar = 1 rep", function () {
  var m = L.sendok, s = m.create(), o = s.o, fr = [];
  fr.push(hand({ tip: o.bowl, pinch: true, roll: 80 }));
  lerp(0, 1, 15).forEach(function (t) { fr.push(hand({ tip: { x: o.bowl.x + (o.mouth.x - o.bowl.x) * t, y: o.bowl.y + (o.mouth.y - o.bowl.y) * t }, pinch: true, roll: 80 + 10 * t })); });
  var ev = run(m, s, fr);
  assert.strictEqual(count(ev, "rep"), 1);
  assert.strictEqual(count(ev, "spill"), 0);
});
test("sendok: sendok dimiringkan di perjalanan = tumpah, tidak ada rep", function () {
  var m = L.sendok, s = m.create(), o = s.o, fr = [];
  fr.push(hand({ tip: o.bowl, pinch: true, roll: 80 }));
  lerp(0, 1, 15).forEach(function (t) { fr.push(hand({ tip: { x: o.bowl.x + (o.mouth.x - o.bowl.x) * t, y: o.bowl.y + (o.mouth.y - o.bowl.y) * t }, pinch: true, roll: 80 + 60 * t })); });
  var ev = run(m, s, fr);
  assert.strictEqual(count(ev, "rep"), 0);
  assert.strictEqual(count(ev, "spill"), 1);
});

// ---- mesin cuci
test("mesincuci: putar ke target lalu tahan = 1 rep dan target baru", function () {
  var m = L.mesincuci, s = m.create({}, function () { return 0.99; }), o = s.o, fr = [];  // target = 150
  assert.strictEqual(s.target, 150);
  fr.push(hand({ pinchPt: o.knob, pinch: true, roll: 0 }));
  lerp(0, -150, 30).forEach(function (r) { fr.push(hand({ pinchPt: o.knob, pinch: true, roll: r })); });
  for (var i = 0; i < 25; i++) fr.push(hand({ pinchPt: o.knob, pinch: true, roll: -150 }));
  s.rnd = function () { return 0.0; };
  var ev = run(m, s, fr);
  assert.strictEqual(count(ev, "rep"), 1);
  assert.notStrictEqual(s.target, 150);
});
test("mesincuci: berhenti di luar toleransi tidak dihitung", function () {
  var m = L.mesincuci, s = m.create({}, function () { return 0.99; }), o = s.o, fr = [];
  fr.push(hand({ pinchPt: o.knob, pinch: true, roll: 0 }));
  for (var i = 0; i < 60; i++) fr.push(hand({ pinchPt: o.knob, pinch: true, roll: -120 }));
  assert.strictEqual(count(run(m, s, fr), "rep"), 0);
});

// ---- celengan
test("celengan: ambil koin, lepas di lubang = 1 rep; lepas di luar = meleset", function () {
  var m = L.celengan, s = m.create(), o = s.o;
  var ev = run(m, s, [hand({ pinchPt: o.tray, pinch: true }), hand({ pinchPt: { x: o.slot.x, y: o.slot.y + 0.02 }, pinch: true }), hand({ pinchPt: { x: o.slot.x, y: o.slot.y + 0.02 }, pinch: false })]);
  assert.strictEqual(count(ev, "rep"), 1);
  ev = run(m, s, [hand({ pinchPt: o.tray, pinch: true }), hand({ pinchPt: { x: 0, y: 0 }, pinch: false })]);
  assert.strictEqual(count(ev, "miss"), 1);
});

// ---- lanyard
test("lanyard: lewati semua lubang berurutan = 1 rep dan pola berganti", function () {
  var m = L.lanyard, s = m.create(), fr = [hand({ pinchPt: s.o.start, pinch: true })];
  m.holes(s).forEach(function (h) { fr.push(hand({ pinchPt: h, pinch: true })); });
  var ev = run(m, s, fr);
  assert.strictEqual(count(ev, "rep"), 1);
  assert.strictEqual(s.pi, 1);
});
test("lanyard: lubang yang dilompati tidak dihitung", function () {
  var m = L.lanyard, s = m.create(), hs = m.holes(s);
  run(m, s, [hand({ pinchPt: s.o.start, pinch: true }), hand({ pinchPt: hs[2], pinch: true })]);
  assert.strictEqual(s.done, 0);
});

var fail = 0;
tests.forEach(function (t) { try { t[1](); console.log("ok   " + t[0]); } catch (e) { fail++; console.log("GAGAL " + t[0] + "\n      " + e.message); } });
console.log(tests.length - fail + "/" + tests.length + " tes lulus");
process.exit(fail ? 1 : 0);
