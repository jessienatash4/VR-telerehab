(function () {
  "use strict";
  var $ = GP.$, count = 0, wake = null, lastSession = null;

  if (!VRWorld.init($("c"))) { $("center").textContent = "WebGL tidak tersedia di browser ini. Coba Chrome atau Safari terbaru."; return; }

  // ---- pengaturan tersimpan
  var saved = {}; try { saved = JSON.parse(GP.store("gp-vr") || "{}"); } catch (e) {}
  var o = VRWorld.getOptions(); for (var k in saved) if (k in o) o[k] = saved[k];
  VRWorld.setOptions(o);
  function syncSettings() {
    var q = VRWorld.getOptions();
    $("eye").value = q.eye; $("scale").value = q.scale; $("lens").checked = q.lens; $("k1").value = q.k1;
    $("eyeV").textContent = q.eye.toFixed(3); $("scaleV").textContent = q.scale.toFixed(2); $("k1V").textContent = q.k1.toFixed(2);
  }
  function setOpt(patch) { VRWorld.setOptions(patch); GP.store("gp-vr", JSON.stringify(VRWorld.getOptions())); syncSettings(); }
  syncSettings();
  document.querySelectorAll(".paintColor").forEach(function (button) {
    button.addEventListener("click", function () {
      document.querySelectorAll(".paintColor").forEach(function (item) { item.classList.remove("active"); });
      button.classList.add("active");
      VRWorld.setPaintColor(button.dataset.color);
    });
  });
  $("eye").addEventListener("input", function () { setOpt({ eye: +this.value }); });
  $("scale").addEventListener("input", function () { setOpt({ scale: +this.value }); });
  $("k1").addEventListener("input", function () { setOpt({ k1: +this.value }); });
  $("lens").addEventListener("change", function () { setOpt({ lens: this.checked }); });
  $("btnSet").addEventListener("click", function () { $("set").classList.toggle("open"); });

  // ---- koneksi
  var net = Net.connect("phone", {
    onStatus: function (s, label) {
      $("dotConn").className = "dot " + s; $("txtConn").textContent = label;
      if (s === "ok") { $("pillRate").style.display = "flex"; if (!count) $("center").textContent = "Menunggu data dari laptop"; }
      else { $("pillRate").style.display = "none"; $("pillState").style.display = "none"; $("fbBox").style.display = "none"; $("center").style.display = "flex"; $("center").textContent = "Koneksi ke laptop terputus. Pastikan HP dan laptop di jaringan yang sama."; }
    },
    onMessage: function (d) {
      if (d.type === "event") return;
      count++;
      VRWorld.update(d);
      lastSession = d.session;
      $("paintPalette").style.display = d.session && d.session.activity !== "melukis" ? "none" : "";
      var s = d.session || {}, ev = d.eval || {};
      $("center").style.display = d.tracking ? "none" : "flex";
      if (!d.tracking) $("center").textContent = "Tangan belum terdeteksi. Arahkan telapak tangan ke webcam laptop.";
      $("pillState").style.display = "flex";
      var st = { ready: "Siap", running: "Berjalan", paused: "Dijeda", finished: "Selesai" }[s.state] || "";
      $("txtState").textContent = (s.nama || "") + " · " + st + " · " + GP.fmtTime(s.elapsed || 0) + " · " + (s.reps || 0) + "/" + (s.target_rep || 0);
      $("fbBox").style.display = d.tracking ? "block" : "none";
      $("fb").className = "fb " + (ev.status || "idle");
      $("fbIcon").textContent = GP.STATUS_ICON[ev.status] || "back_hand";
      $("fbTitle").textContent = ev.title || ""; $("fbSub").textContent = ev.sub || "";
    }
  });
  VRWorld.setSender(function (c) { net.send(c); });   // aktivitas ADL melapor repetisi tugas ke laptop
  setInterval(function () { $("txtRate").textContent = count; count = 0; }, 1000);

  // ---- VR / layar penuh / giroskop
  function fs(on) {
    var el = document.documentElement;
    try { if (on) (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el); else if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
  }
  function setVR(on) {
    VRWorld.setVR(on); document.body.classList.toggle("vr", on);
    if (on) {
      try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () {}); } catch (e) {}
      try { if (navigator.wakeLock) navigator.wakeLock.request("screen").then(function (w) { wake = w; }).catch(function () {}); } catch (e) {}
    } else { try { if (wake) wake.release(); } catch (e) {} wake = null; }
  }
  $("btnVR").addEventListener("click", function () { setVR(true); fs(true); VRWorld.recenter(); });
  $("btnFS").addEventListener("click", function () { fs(!document.fullscreenElement); });
  $("btnCenter").addEventListener("click", function () { VRWorld.recenter(); });
  var lastTap = 0;
  document.addEventListener("touchend", function () {
    var now = Date.now();
    if (VRWorld.isVR() && now - lastTap < 400) { setVR(false); fs(false); }
    lastTap = now;
  });

  var gyroOn = false;
  $("btnGyro").addEventListener("click", function () {
    var note = $("gyroNote"), btn = this;
    if (gyroOn) { VRWorld.disableGyro(); gyroOn = false; btn.style.outline = ""; note.textContent = "Giroskop dimatikan. Geser jari di layar untuk melihat sekeliling."; $("set").classList.add("open"); return; }
    VRWorld.enableGyro().then(function (r) {
      if (r === "ok") {
        gyroOn = true; btn.style.outline = "2px solid #3cc8c0";
        setTimeout(function () {
          if (!VRWorld.gyroActive()) { note.textContent = "Giroskop tidak mengirim data. Pastikan sensor gerak diizinkan di pengaturan browser."; $("set").classList.add("open"); }
        }, 1500);
      } else {
        var msg = { insecure: "Giroskop butuh HTTPS. Di laptop jalankan: python server.py --https, lalu buka ulang alamat HP (pilih Lanjutkan pada peringatan sertifikat).",
          unsupported: "Browser ini tidak mendukung sensor orientasi.", denied: "Izin sensor gerak ditolak. Izinkan di pengaturan browser lalu coba lagi." }[r];
        note.textContent = msg; $("set").classList.add("open");
      }
    });
  });
  if (!window.isSecureContext) $("gyroNote").textContent = "Giroskop butuh HTTPS (python server.py --https). Tanpa itu, geser jari di layar untuk melihat sekeliling.";
})();
