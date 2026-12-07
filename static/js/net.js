/* net.js - koneksi ke server: WebSocket dulu, otomatis pindah ke SSE bila WebSocket tidak bisa dibuka.
   Perintah dikirim lewat WebSocket bila terbuka, selain itu lewat POST /cmd. */
window.Net = (function () {
  "use strict";
  function connect(role, h) {
    var ws = null, es = null, wsOpen = false, mode = "ws", fails = 0, openTimer = null, dead = false;
    function status(s, label) { if (h.onStatus) h.onStatus(s, label, mode); }
    function handle(text) {
      var d; try { d = JSON.parse(text); } catch (e) { return; }
      if (h.onMessage) h.onMessage(d);
    }
    function startSSE() {
      mode = "sse"; status("wait", "Menghubungkan (SSE)");
      es = new EventSource("/events?role=" + role);
      es.onopen = function () { status("ok", "Terhubung (SSE)"); };
      es.onmessage = function (ev) { handle(ev.data); };
      es.onerror = function () { status("wait", "Terputus, mencoba lagi"); };
    }
    function startWS() {
      if (dead) return;
      mode = "ws"; status("wait", "Menghubungkan");
      var proto = location.protocol === "https:" ? "wss" : "ws";
      try { ws = new WebSocket(proto + "://" + location.host + "/ws?role=" + role); }
      catch (e) { fails = 99; startSSE(); return; }
      openTimer = setTimeout(function () { if (!wsOpen) { try { ws.close(); } catch (e) {} } }, 3500);
      ws.onopen = function () { wsOpen = true; fails = 0; clearTimeout(openTimer); status("ok", "Terhubung"); };
      ws.onmessage = function (ev) { handle(ev.data); };
      ws.onclose = function () {
        clearTimeout(openTimer);
        var was = wsOpen; wsOpen = false;
        if (dead) return;
        if (!was) fails++;
        if (fails >= 2) { startSSE(); return; }
        status("wait", "Terputus, mencoba lagi");
        setTimeout(startWS, 1000);
      };
      ws.onerror = function () { try { ws.close(); } catch (e) {} };
    }
    startWS();
    return {
      send: function (cmd) {
        if (ws && wsOpen) { ws.send(JSON.stringify(cmd)); return; }
        fetch("/cmd", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cmd) }).catch(function () {});
      },
      close: function () { dead = true; try { if (ws) ws.close(); if (es) es.close(); } catch (e) {} }
    };
  }
  return { connect: connect };
})();
