/* common.js - pembantu bersama untuk halaman laptop dan laporan */
window.GP = (function () {
  "use strict";
  var GESTURE = { terbuka: "Telapak terbuka", kepalan: "Kepalan", tunjuk: "Menunjuk", damai: "Tanda damai", cubit: "Mencubit", jempol: "Jempol", lainnya: "Gestur lain" };
  var STATUS_ICON = { ideal: "check_circle", stiff: "open_in_full", jerky: "waves", unstable: "sensors_off", idle: "back_hand", ready: "play_circle", paused: "pause_circle" };
  var $ = function (id) { return document.getElementById(id); };
  function fmtTime(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), r = s % 60; return (m < 10 ? "0" : "") + m + ":" + (r < 10 ? "0" : "") + r; }
  function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function initTheme(btn) {
    var t = store("gp-theme"); if (t) document.documentElement.setAttribute("data-theme", t);
    if (!btn) return;
    btn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme");
      var dark = cur ? cur === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
      var next = dark ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next); store("gp-theme", next);
      window.dispatchEvent(new Event("gp-theme"));
    });
  }
  function fitCanvas(cv) {
    var r = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    var ctx = cv.getContext("2d"); ctx.setTransform(r, 0, 0, r, 0, 0); return ctx;
  }
  /* grafik garis sederhana. series: [{data:[..], color, max?}], opts: {min,max,band:[lo,hi],xLabels,yUnit} */
  function lineChart(cv, series, o) {
    o = o || {}; var ctx = fitCanvas(cv), W = cv.clientWidth, H = cv.clientHeight, pl = 34, pb = 18, pt = 8, pr = 8;
    ctx.clearRect(0, 0, W, H);
    var lo = o.min != null ? o.min : 0, hi = o.max != null ? o.max : 100;
    function Y(v) { return pt + (1 - (v - lo) / (hi - lo || 1)) * (H - pt - pb); }
    ctx.font = "11px " + css("--f-mono"); ctx.fillStyle = css("--ink-2"); ctx.textAlign = "right";
    [lo, (lo + hi) / 2, hi].forEach(function (v) {
      var y = Y(v); ctx.strokeStyle = css("--line"); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pl, y); ctx.lineTo(W - pr, y); ctx.stroke();
      ctx.fillText(String(Math.round(v * 10) / 10), pl - 4, y + 4);
    });
    if (o.band) { ctx.fillStyle = css("--band"); ctx.globalAlpha = .7; ctx.fillRect(pl, Y(o.band[1]), W - pl - pr, Y(o.band[0]) - Y(o.band[1])); ctx.globalAlpha = 1; }
    var n = Math.max.apply(null, series.map(function (s) { return s.data.length; }));
    series.forEach(function (s) {
      var d = s.data; if (!d.length) return;
      ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.beginPath();
      d.forEach(function (v, i) {
        var x = pl + (n > 1 ? i / (n - 1) : .5) * (W - pl - pr), y = Y(v == null ? lo : v);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.stroke();
      if (d.length < 40) { ctx.fillStyle = s.color; d.forEach(function (v, i) { var x = pl + (n > 1 ? i / (n - 1) : .5) * (W - pl - pr); ctx.beginPath(); ctx.arc(x, Y(v == null ? lo : v), 3, 0, 6.3); ctx.fill(); }); }
    });
    if (o.xLabels && o.xLabels.length) {
      ctx.fillStyle = css("--ink-2"); ctx.textAlign = "center";
      var step = Math.ceil(o.xLabels.length / 6);
      o.xLabels.forEach(function (t, i) { if (i % step === 0) ctx.fillText(t, pl + (o.xLabels.length > 1 ? i / (o.xLabels.length - 1) : .5) * (W - pl - pr), H - 4); });
    }
  }
  return { $: $, GESTURE: GESTURE, STATUS_ICON: STATUS_ICON, fmtTime: fmtTime, css: css, store: store, initTheme: initTheme, lineChart: lineChart };
})();
