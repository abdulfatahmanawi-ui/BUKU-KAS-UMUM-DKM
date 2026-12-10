/* Mode TV: tampilan layar besar untuk ruang masjid.
   Hanya MEMBACA isi halaman yang sudah dirender app.js (saldo, grafik, transaksi,
   jadwal salat, profil), jadi tidak mengubah data maupun logika app.js.
   Buka lewat tombol "Mode TV" di header atau alamat  .../#tv  */
(function () {
  "use strict";

  /* ===== Pengaturan (boleh diubah) ===== */
  var PENGUMUMAN = [
    "Mohon luruskan dan rapatkan shaf",
    "Matikan atau senyapkan ponsel selama salat",
    "Laporan kas lengkap dapat dilihat di website DKM"
  ]; // kosongkan [] untuk menyembunyikan teks berjalan
  var DETIK_PER_PANEL = 12;
  var MUAT_ULANG_MENIT = 15; // ambil data terbaru dari database

  var FUNDS = [["DKM", "DANA OPERASIONAL", "Kas DKM"], ["PEMBANGUNAN", "DANA INFRASTRUKTUR", "Kas Pembangunan"], ["PHBI", "KEGIATAN KEAGAMAAN", "Kas PHBI"]];
  var ROWS = [["Imsak", "imsak", 1], ["Subuh", "subuh"], ["Terbit", "terbit", 1], ["Duha", "duha", 1], ["Dzuhur", "dzuhur"], ["Ashar", "ashar"], ["Maghrib", "maghrib"], ["Isya", "isya"]];
  var HEAD = [["TRANSPARANSI", "Ringkasan Kas"], ["ANALISIS KAS", "Arus Kas 6 Bulan Terakhir"], ["TRANSPARANSI", "Transaksi Terbaru"], ["WAKTU IBADAH", "Petugas Sholat Jumat"]];
  var BULAN_H = ["Muharram", "Safar", "Rabiulawal", "Rabiulakhir", "Jumadilawal", "Jumadilakhir", "Rajab", "Syaban", "Ramadan", "Syawal", "Zulkaidah", "Zulhijah"];
  var ARROW_IN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 7 7 17"/><path d="M17 17H7V7"/></svg>';
  var ARROW_OUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>';

  var $ = function (id) { return document.getElementById(id); };
  var txt = function (id) { var e = $(id); return e ? (e.textContent || "").trim() : ""; };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var num = function (t) { var d = String(t || "").replace(/[^0-9]/g, ""); if (!d) return null; var v = parseInt(d, 10); return /[-−]/.test(t) ? -v : v; };
  var rp = function (n) { return (n < 0 ? "−" : "") + "Rp " + Math.abs(Math.round(n)).toLocaleString("id-ID"); };

  var root, stage, frame, cur = 0, timer = null, tickTimer = null, dataTimer = null, reloadTimer = null, idleTimer = null, wake = null, isOpen = false;

  function build() {
    root = document.createElement("div");
    root.id = "tvMode";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Mode TV");
    root.innerHTML =
      '<div class="tvm-stage" id="tvmStage">' +
      '<header class="tvm-head"><div class="tvm-brand"><div class="tvm-mark" id="tvmMark">DKM</div><div>' +
      '<p class="tvm-eyebrow">SISTEM INFORMASI KEUANGAN</p><h2 id="tvmName"></h2><p class="tvm-addr" id="tvmAddr"></p></div></div>' +
      '<div class="tvm-clock"><div class="tvm-time" id="tvmClk"></div><div class="tvm-date" id="tvmDate"></div></div></header>' +
      '<div class="tvm-main"><section class="tvm-left" aria-label="Jadwal salat"><div class="tvm-next"><div class="tvm-lbl">WAKTU SALAT BERIKUTNYA</div>' +
      '<div class="tvm-row"><span class="tvm-nm" id="tvmNxName">—</span><span class="tvm-tm" id="tvmNxTime">--:--</span></div>' +
      '<div class="tvm-cd">Menuju salat · <b id="tvmNxCd">--:--:--</b></div></div><div class="tvm-times" id="tvmTimes"></div></section>' +
      '<section class="tvm-right" aria-label="Informasi keuangan"><div class="tvm-rh"><div><p class="tvm-eyebrow" id="tvmEye"></p><h3 id="tvmTitle"></h3></div>' +
      '<div class="tvm-dots" id="tvmDots"><i></i><i></i><i></i><i hidden></i></div></div>' +
      '<div class="tvm-scenes"><div class="tvm-scene" id="tvmS0"></div><div class="tvm-scene" id="tvmS1"></div><div class="tvm-scene" id="tvmS2"></div><div class="tvm-scene" id="tvmS3"></div></div>' +
      '<div class="tvm-prog" id="tvmProg"></div></section></div>' +
      '<footer class="tvm-ticker"><div class="tvm-tag">INFO</div><div class="tvm-run"><div id="tvmTick"></div></div></footer></div>' +
      '<div class="tvm-close"><button type="button" id="tvmFs">Layar penuh (F)</button><button type="button" id="tvmX">Keluar (Esc)</button></div>';
    document.body.appendChild(root);
    stage = $("tvmStage"); frame = root;
    $("tvmX").addEventListener("click", closeTv);
    $("tvmFs").addEventListener("click", toggleFs);
    root.addEventListener("dblclick", toggleFs);
    ["mousemove", "touchstart", "keydown"].forEach(function (ev) { root.addEventListener(ev, wakeUi, { passive: true }); });
    window.addEventListener("resize", fit);
  }

  function fit() {
    if (!stage) return;
    var w = root.clientWidth, h = root.clientHeight, s = Math.min(w / 1920, h / 1080);
    stage.style.transform = "translate(" + (w - 1920 * s) / 2 + "px," + (h - 1080 * s) / 2 + "px) scale(" + s + ")";
  }
  function wakeUi() {
    root.classList.remove("idle"); clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { root.classList.add("idle"); }, 3000);
  }
  function toggleFs() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (root.requestFullscreen) { var r = root.requestFullscreen(); if (r && r.catch) r.catch(function () {}); }
    } catch (e) {}
  }

  /* ---------- Hijriah (sama dengan share-jadwal.js) ---------- */
  function hijri() {
    if (window.HijriNU) { var hn = window.HijriNU.today(); if (hn) return hn.d + " " + BULAN_H[hn.m - 1] + " " + hn.y + " H"; }
    var cals = ["islamic-umalqura", "islamic"];
    for (var i = 0; i < cals.length; i++) {
      try {
        var v = {};
        new Intl.DateTimeFormat("en-u-ca-" + cals[i] + "-nu-latn", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Asia/Jakarta" }).formatToParts(new Date()).forEach(function (x) { v[x.type] = x.value; });
        var m = parseInt(v.month, 10), y = parseInt(v.year, 10);
        if (m >= 1 && m <= 12 && y > 1000) return parseInt(v.day, 10) + " " + BULAN_H[m - 1] + " " + y + " H";
      } catch (e) {}
    }
    return "";
  }
  function jakartaParts() {
    var v = {};
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).forEach(function (x) { v[x.type] = x.value; });
    return v;
  }

  /* ---------- Membaca & menggambar ---------- */
  var lastHeadKey = "", lastTimesKey = "";
  function tick() {
    // Jam dan hitung mundur diperbarui tiap detik dari jadwal yang sudah dihitung app.js
    var p = jakartaParts();
    $("tvmClk").innerHTML = p.hour + ":" + p.minute + "<span>:" + p.second + "</span>";

    var headKey = [txt("brandName"), txt("brandSubtitle"), txt("prayerTodayDate"), new Date().getDate()].join("|");
    if (headKey !== lastHeadKey) {
      lastHeadKey = headKey;
      $("tvmName").textContent = txt("brandName") || "Masjid";
      var sub = $("brandSubtitle"); $("tvmAddr").textContent = ((sub && (sub.innerText || sub.textContent)) || "").replace(/\s+/g, " ").trim();
      var tgl = txt("prayerTodayDate") || new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }).format(new Date());
      $("tvmDate").textContent = tgl + (hijri() ? " · " + hijri() : "");
      var img = document.querySelector("#brandMark img"), mark = $("tvmMark");
      if (img && img.getAttribute("src")) mark.innerHTML = '<img alt="" src="' + esc(img.getAttribute("src")) + '">';
      else mark.textContent = txt("brandMark") || "DKM";
    }

    var cards = document.querySelectorAll("#prayerTimesGrid [data-prayer-card]");
    var map = {}, nowMin = (+p.hour) * 60 + (+p.minute);
    Array.prototype.forEach.call(cards, function (c) {
      var v = c.querySelector(".prayer-time-value");
      map[c.getAttribute("data-prayer-card")] = { t: v ? v.textContent.trim() : "--:--", next: c.classList.contains("is-next") };
    });
    var key = ROWS.map(function (r) { return (map[r[1]] || {}).t; }).join(",");
    if (key !== lastTimesKey) {
      lastTimesKey = key;
      $("tvmTimes").innerHTML = ROWS.map(function (r) {
        return '<div class="tvm-t' + (r[2] ? " minor" : "") + '" data-k="' + r[1] + '"><span>' + r[0] + "</span><b>" + esc((map[r[1]] || {}).t || "--:--") + "</b></div>";
      }).join("");
    }
    Array.prototype.forEach.call($("tvmTimes").children, function (el) {
      var k = el.getAttribute("data-k"), m = map[k], hm = m && /(\d+):(\d+)/.exec(m.t);
      el.classList.toggle("is-next", !!(m && m.next));
      el.classList.toggle("is-past", !!(hm && (+hm[1]) * 60 + (+hm[2]) <= nowMin));
    });

    $("tvmNxName").textContent = txt("prayerNextName") || "—";
    $("tvmNxTime").textContent = txt("prayerNextTime") || "--:--";
    var cd = /(\d+:\d+:\d+)/.exec(txt("prayerCountdown"));
    $("tvmNxCd").textContent = cd ? cd[1] : "--:--:--";
  }

  function compact(v, unit) { return unit === 1e6 ? (v / 1e6).toFixed(1).replace(".", ",").replace(/,0$/, "") : String(Math.round(v / 1e3)); }
  function niceStep(v) { // langkah sumbu yang rapi agar 3 langkah >= v
    if (v <= 0) return 1;
    var mag = Math.pow(10, Math.floor(Math.log10(v))), n = v / mag, c = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < c.length; i++) if (c[i] >= n - 1e-9) return c[i] * mag;
    return 10 * mag;
  }
  function renderData() {
    // Panel 1: ringkasan kas
    var tIn = 0, tOut = 0, tBal = 0, any = false;
    var funds = FUNDS.map(function (f) {
      var i = num(txt(f[0] + "Income")), o = num(txt(f[0] + "Expense")), b = num(txt(f[0] + "Balance"));
      if (b !== null) { any = true; tBal += b; }
      tIn += i || 0; tOut += o || 0;
      return { k: f[1], n: f[2], i: i, o: o, b: b };
    });
    var show = function (v) { return v === null ? "—" : rp(v); };
    $("tvmS0").innerHTML =
      '<div class="tvm-hero"><div><small>TOTAL SALDO SELURUH KAS</small><div class="tvm-big">' + (any ? rp(tBal) : "—") + "</div></div>" +
      '<div class="tvm-flow"><div class="in">Pemasukan<b>' + rp(tIn) + '</b></div><div class="out">Pengeluaran<b>' + rp(tOut) + "</b></div></div></div>" +
      '<div class="tvm-funds">' + funds.map(function (f) {
        return '<article class="tvm-fund"><div><div class="k">' + f.k + "</div><h4>" + f.n + "</h4></div>" +
          '<div class="c"><small>Pemasukan</small><b>' + show(f.i) + "</b></div>" +
          '<div class="c"><small>Pengeluaran</small><b>' + show(f.o) + "</b></div>" +
          '<div class="c bal"><small>Saldo</small><b>' + show(f.b) + "</b></div></article>";
      }).join("") + "</div>";

    // Panel 2: grafik arus kas (dibaca dari aria-label batang grafik dashboard)
    var months = [];
    Array.prototype.forEach.call(document.querySelectorAll("#dashboardChart .chart-month"), function (el) {
      var m = /^(.+?): pemasukan (.+?), pengeluaran (.+)$/.exec(el.getAttribute("aria-label") || "");
      if (m) months.push({ l: m[1], i: num(m[2]) || 0, o: num(m[3]) || 0 });
    });
    if (!months.length) {
      $("tvmS1").innerHTML = '<div class="tvm-empty">Belum ada transaksi pada enam bulan terakhir.</div>';
    } else {
      var peak = Math.max.apply(null, months.map(function (m) { return Math.max(m.i, m.o); }));
      var unit = peak >= 1e6 ? 1e6 : 1e3, max = niceStep(peak / unit / 3) * 3 * unit;
      var W = 996, H = 560, padL = 84, padB = 64, padT = 24, iw = W - padL, ih = H - padB - padT, gw = iw / months.length, bw = Math.min(52, gw / 3);
      var svg = '<svg class="tvm-chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Arus kas enam bulan terakhir" font-family="DM Sans, Arial, sans-serif">';
      for (var s = 0; s <= 3; s++) {
        var val = max * s / 3, y = padT + ih - (val / max) * ih;
        svg += '<line x1="' + padL + '" x2="' + W + '" y1="' + y + '" y2="' + y + '" stroke="rgba(255,255,255,.14)" stroke-width="2"/>' +
          '<text x="' + (padL - 14) + '" y="' + (y + 8) + '" text-anchor="end" font-size="22" fill="#bcd9c6">' + compact(val, unit) + (unit === 1e6 ? " jt" : " rb") + "</text>";
      }
      months.forEach(function (m, idx) {
        var cx = padL + gw * idx + gw / 2;
        [[m.i, "#7fd1a0", -bw - 4], [m.o, "#f0a08a", 4]].forEach(function (b) {
          var h = (b[0] / max) * ih, x = cx + b[2], y = padT + ih - h;
          svg += '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + Math.max(h, 0) + '" rx="8" fill="' + b[1] + '"/>' +
            (b[0] ? '<text x="' + (x + bw / 2) + '" y="' + (y - 10) + '" text-anchor="middle" font-size="21" font-weight="600" fill="#f7f7f1">' + compact(b[0], unit) + "</text>" : "");
        });
        svg += '<text x="' + cx + '" y="' + (H - 18) + '" text-anchor="middle" font-size="28" fill="#f7f7f1">' + esc(m.l) + "</text>";
      });
      svg += "</svg>";
      var u = unit === 1e6 ? "juta rupiah" : "ribu rupiah";
      $("tvmS1").innerHTML = '<div class="tvm-chartbox"><div class="tvm-legend"><span><i style="background:#7fd1a0"></i>Pemasukan (' + u + ')</span><span><i style="background:#f0a08a"></i>Pengeluaran (' + u + ')</span></div>' + svg + "</div>";
    }

    // Panel 3: transaksi terbaru (tanpa nama penyetor/penerima)
    var items = document.querySelectorAll("#dashboardRecentTransactions .recent-transaction-item");
    var list = Array.prototype.map.call(items, function (el) {
      var inc = !!el.querySelector(".recent-in"), a = el.querySelector(".recent-transaction-copy strong"), b = el.querySelector(".recent-transaction-copy span"), c = el.querySelector(".recent-transaction-amount");
      return '<div class="tvm-tx"><span class="tvm-ico ' + (inc ? "in" : "out") + '">' + (inc ? ARROW_IN : ARROW_OUT) + "</span>" +
        "<div><strong>" + esc(a ? a.textContent : "") + "</strong><small>" + esc(b ? b.textContent : "") + '</small></div><span class="tvm-amt ' + (inc ? "in" : "out") + '">' + esc(c ? c.textContent : "") + "</span></div>";
    });
    $("tvmS2").innerHTML = list.length ? '<div class="tvm-txs">' + list.join("") + "</div>" : '<div class="tvm-empty">Belum ada transaksi yang tercatat.</div>';

    // Panel 4: petugas sholat Jumat (hanya tampil bila sudah dijadwalkan di halaman Jadwal Sholat Jumat)
    var j = jumat();
    $("tvmDots").children[3].hidden = !j;
    if (j) {
      var role = function (l, v) { return '<article class="tvm-jrole"><small>' + l + "</small><b>" + (v ? esc(v) : "—") + "</b></article>"; };
      $("tvmS3").innerHTML = '<div class="tvm-jhero"><small>' + (j.hariIni ? "HARI INI" : "JUMAT BERIKUTNYA") + "</small><div class=\"tvm-jdate\">" + esc(j.label) + "</div></div>" +
        '<div class="tvm-jroles">' + role("IMAM & KHATIB", (j.khatib && j.imam && j.khatib.toLowerCase() !== j.imam.toLowerCase()) ? j.khatib + " / " + j.imam : (j.khatib || j.imam)) + role("MUADZIN & BILAL", j.muadzin) + "</div>";
    }
  }
  function jumat() { try { return window.JadwalJumat ? window.JadwalJumat.next() : null; } catch (e) { return null; } }
  function sceneOrder() { return jumat() ? [0, 1, 2, 3] : [0, 1, 2]; }

  /* ---------- Panel bergantian ---------- */
  function show(i) {
    var order = sceneOrder();
    cur = (i + order.length) % order.length;
    var sc = order[cur];
    renderData();
    for (var k = 0; k < 4; k++) $("tvmS" + k).classList.toggle("on", k === sc);
    Array.prototype.forEach.call($("tvmDots").children, function (d, k) { d.classList.toggle("on", k === sc); });
    $("tvmEye").textContent = HEAD[sc][0]; $("tvmTitle").textContent = HEAD[sc][1];
    var p = $("tvmProg"); p.classList.remove("run"); void p.offsetWidth;
    p.style.setProperty("--dur", DETIK_PER_PANEL + "s"); p.classList.add("run");
    clearTimeout(timer);
    timer = setTimeout(function () { renderData(); show(cur + 1); }, DETIK_PER_PANEL * 1000);
  }

  /* ---------- Buka / tutup ---------- */
  function requestWake() {
    try { if (navigator.wakeLock && isOpen) navigator.wakeLock.request("screen").then(function (l) { wake = l; }).catch(function () {}); } catch (e) {}
  }
  function openTv(fromClick) {
    if (isOpen) return;
    if (!root) build();
    isOpen = true;
    root.classList.add("is-open");
    document.body.classList.add("tv-open");
    var run = PENGUMUMAN.filter(Boolean);
    root.classList.toggle("no-ticker", !run.length);
    $("tvmTick").textContent = run.length ? run.join("   •   ") + "   •   " : "";
    $("tvmTick").style.setProperty("--marq", Math.max(30, run.join("").length * 0.5) + "s");
    fit(); tick(); renderData(); show(0); wakeUi();
    tickTimer = setInterval(tick, 1000);
    dataTimer = setInterval(renderData, 5000);
    reloadTimer = setTimeout(function () { window.location.reload(); }, MUAT_ULANG_MENIT * 60000);
    requestWake();
    if (window.location.hash !== "#tv") window.location.hash = "tv";
    if (fromClick) toggleFsOpen();
  }
  function toggleFsOpen() { try { if (root.requestFullscreen) { var r = root.requestFullscreen(); if (r && r.catch) r.catch(function () {}); } } catch (e) {} }
  function closeTv() {
    if (!isOpen) return;
    isOpen = false;
    root.classList.remove("is-open");
    document.body.classList.remove("tv-open");
    clearInterval(tickTimer); clearInterval(dataTimer); clearTimeout(timer); clearTimeout(reloadTimer); clearTimeout(idleTimer);
    try { if (wake) wake.release(); } catch (e) {}
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) {}
    if (window.location.hash === "#tv") window.location.hash = "dashboard";
  }

  function init() {
    var actions = document.querySelector(".header-actions");
    if (actions) {
      var btn = document.createElement("button");
      btn.type = "button"; btn.id = "tvOpenBtn"; btn.className = "btn btn-light"; btn.textContent = "Mode TV";
      btn.addEventListener("click", function () { openTv(true); });
      actions.insertBefore(btn, actions.firstChild);
    }
    document.addEventListener("keydown", function (e) {
      if (!isOpen) return;
      if (e.key === "Escape" && !document.fullscreenElement) closeTv();
      else if (e.key === "f" || e.key === "F") toggleFs();
      else if (e.key === "ArrowRight") show(cur + 1);
      else if (e.key === "ArrowLeft") show(cur - 1);
    });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") requestWake(); });
    document.addEventListener("fullscreenchange", fit);
    window.addEventListener("hashchange", function () {
      if (window.location.hash === "#tv") openTv(false); else if (isOpen) closeTv();
    });
    if (window.location.hash === "#tv") openTv(false);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
