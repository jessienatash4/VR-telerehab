(function () {
  "use strict";
  var $ = GP.$, ALL = [], ACT = {};
  GP.initTheme($("theme"));
  $("print").addEventListener("click", function () { window.print(); });

  function opt(sel, items, allLabel) {
    var cur = sel.value; sel.innerHTML = "";
    [["", allLabel]].concat(items).forEach(function (p) { var o = document.createElement("option"); o.value = p[0]; o.textContent = p[1]; sel.appendChild(o); });
    sel.value = cur;
  }
  function avg(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
  function f1(v) { return v == null ? "-" : (Math.round(v * 10) / 10).toString(); }
  function tile(k, v, u) { return '<div class="tile"><div class="k">' + k + '</div><div><span class="v">' + v + '</span><span class="u">' + (u || "") + "</span></div></div>"; }

  function filtered() {
    var p = $("fPat").value, a = $("fAct").value;
    return ALL.filter(function (s) { return (!p || s.pasien === p) && (!a || s.aktivitas === a); });
  }

  function render() {
    var L = filtered();
    $("empty").style.display = ALL.length ? "none" : "block";
    var tb = $("tbl").querySelector("tbody"); tb.innerHTML = "";
    L.slice().reverse().forEach(function (s) {
      var tr = document.createElement("tr");
      tr.innerHTML = "<td>" + s.waktu.replace("T", " ") + "</td><td>" + s.pasien + "</td><td>" + s.nama_aktivitas + '</td><td class="num">' + GP.fmtTime(s.durasi_detik) +
        '</td><td class="num">' + s.repetisi + '</td><td class="num">' + f1(s.fleksibilitas_pct) + '</td><td class="num">' + f1(s.kelancaran_pct) + '</td><td class="num">' + f1(s.akurasi_pct) +
        '</td><td class="num">' + f1(s.rom_deg) + '</td><td><span class="badge ' + (s.baik ? "ok" : "warn") + '">' + (s.baik ? "baik" : "perlu penyesuaian") + '</span></td><td class="no-print"><a href="/api/session/' + s.id + '.csv">CSV</a></td>';
      tb.appendChild(tr);
    });
    var totalDur = L.reduce(function (x, s) { return x + s.durasi_detik; }, 0), totalRep = L.reduce(function (x, s) { return x + s.repetisi; }, 0);
    var acc = L.map(function (s) { return s.akurasi_pct; }).filter(function (v) { return v != null; });
    var half = Math.floor(L.length / 2), gain = null;
    if (L.length >= 4) gain = avg(L.slice(half).map(function (s) { return s.fleksibilitas_pct; })) - avg(L.slice(0, half).map(function (s) { return s.fleksibilitas_pct; }));
    $("subtitle").textContent = L.length ? "Periode " + L[0].waktu.slice(0, 10) + " sampai " + L[L.length - 1].waktu.slice(0, 10) : "";
    $("sumTiles").innerHTML = tile("Total sesi", L.length) + tile("Durasi rata-rata", L.length ? GP.fmtTime(totalDur / L.length) : "-") + tile("Total repetisi", totalRep) +
      tile("Fleksibilitas rata-rata", f1(avg(L.map(function (s) { return s.fleksibilitas_pct; }))), "%") +
      tile("Kelancaran rata-rata", f1(avg(L.map(function (s) { return s.kelancaran_pct; }))), "%") +
      tile("Akurasi rata-rata", f1(avg(acc)), "%") +
      tile("Perubahan fleksibilitas", gain == null ? "-" : (gain >= 0 ? "+" : "") + f1(gain), gain == null ? "" : "poin (paruh akhir vs awal)");
    var lastS = L[L.length - 1];
    $("recList").innerHTML = lastS ? lastS.rekomendasi.map(function (x) { return "<li>" + x + "</li>"; }).join("") : "<li>Belum ada data.</li>";
    $("recMeta").textContent = lastS ? lastS.nama_aktivitas + " · " + lastS.waktu.replace("T", " ") + " · " + lastS.pasien : "";
    drawCharts(L);
  }

  function drawCharts(L) {
    var x = L.map(function (s) { return s.waktu.slice(5, 10); });
    var jmax = Math.max(0.05, Math.max.apply(null, L.map(function (s) { return s.jitter; }).concat([0])) * 1.2);
    var blue = GP.css("--primary-2");
    GP.lineChart($("c1"), [{ data: L.map(function (s) { return s.fleksibilitas_pct; }), color: blue }], { min: 0, max: 100, xLabels: x });
    GP.lineChart($("c2"), [{ data: L.map(function (s) { return s.kelancaran_pct; }), color: GP.css("--coral") }], { min: 0, max: 100, xLabels: x });
    GP.lineChart($("c3"), [{ data: L.map(function (s) { return s.akurasi_pct; }), color: GP.css("--ok") }], { min: 0, max: 100, xLabels: x });
    GP.lineChart($("c4"), [{ data: L.map(function (s) { return s.jitter; }), color: GP.css("--bad") }], { min: 0, max: jmax, xLabels: x });
  }

  fetch("/api/activities").then(function (r) { return r.json(); }).then(function (j) { ACT = j.activities; return fetch("/api/sessions"); })
    .then(function (r) { return r.json(); }).then(function (j) {
      ALL = j.sessions || [];
      var pats = {}, acts = {};
      ALL.forEach(function (s) { pats[s.pasien] = 1; acts[s.aktivitas] = s.nama_aktivitas; });
      opt($("fPat"), Object.keys(pats).map(function (k) { return [k, k]; }), "Semua pasien");
      opt($("fAct"), Object.keys(acts).map(function (k) { return [k, acts[k]]; }), "Semua aktivitas");
      render();
    });
  $("fPat").addEventListener("change", render); $("fAct").addEventListener("change", render);
  window.addEventListener("resize", function () { drawCharts(filtered()); }); window.addEventListener("gp-theme", function () { drawCharts(filtered()); });
})();
