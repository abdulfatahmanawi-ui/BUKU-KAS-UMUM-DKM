/* Share & Unduh Jadwal Sholat Bulanan — kartu A4 (PNG / PDF) dengan identitas masjid dari profil.
   Dipakai lewat ShareJadwalBulanan.init({...}) dari app.js. Tanpa library tambahan (PDF memakai jsPDF yang sudah dimuat). */
(function () {
  "use strict";
  const W = 1240, H = 1754, GOLD = "#e3c77d"; // ukuran A4 ±150 dpi
  const FONT = "Inter, 'DM Sans', Arial, sans-serif";
  const COLS = [["Tgl", null], ["Imsak", "imsak"], ["Subuh", "subuh"], ["Terbit", "terbit"], ["Duha", "duha"], ["Dzuhur", "dzuhur"], ["Ashar", "ashar"], ["Maghrib", "maghrib"], ["Isya", "isya"]];
  const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
  const BULAN_H = ["Muharram", "Safar", "Rabiulawal", "Rabiulakhir", "Jumadilawal", "Jumadilakhir", "Rajab", "Syaban", "Ramadan", "Syawal", "Zulkaidah", "Zulhijah"];

  function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function font(c, size, weight) { c.font = `${weight || 400} ${size}px ${FONT}`; }
  function fit(c, text, maxW, size, weight) { while (size > 16) { font(c, size, weight); if (c.measureText(text).width <= maxW) break; size -= 2; } return size; }
  function wrap(c, text, maxW, maxLines) {
    const words = String(text).split(/\s+/).filter(Boolean), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines.slice(0, maxLines);
  }
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  const monthLabel = (y, m) => new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15)));
  const ym = (y, m) => `${y}-${String(m).padStart(2, "0")}`;

  function hijriOf(y, m, d) {
    if (window.HijriNU) { const h = window.HijriNU.of(y, m, d); if (h) return { m: h.m, y: h.y }; }
    const dt = new Date(Date.UTC(y, m - 1, d, 12));
    for (const cal of ["islamic-umalqura", "islamic"]) {
      try {
        const v = Object.fromEntries(new Intl.DateTimeFormat("en-u-ca-" + cal + "-nu-latn", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Asia/Jakarta" }).formatToParts(dt).map((x) => [x.type, x.value]));
        const mm = parseInt(v.month, 10), yy = parseInt(v.year, 10);
        if (mm >= 1 && mm <= 12 && yy > 1000) return { m: mm, y: yy };
      } catch (e) {}
    }
    return null;
  }
  function hijriRange(y, m) {
    const a = hijriOf(y, m, 1), b = hijriOf(y, m, daysIn(y, m));
    if (!a || !b) return "";
    if (a.m === b.m && a.y === b.y) return `${BULAN_H[a.m - 1]} ${a.y} H`;
    if (a.y === b.y) return `${BULAN_H[a.m - 1]} – ${BULAN_H[b.m - 1]} ${a.y} H`;
    return `${BULAN_H[a.m - 1]} ${a.y} – ${BULAN_H[b.m - 1]} ${b.y} H`;
  }


  // ===== Palet: hijau emerald, putih, emas =====
  const EM_DK = "#04382b", EM = "#064e3b", GOLD_D = "#946f17", INK = "#0a3f31", MUTED = "#5f766c";

  // ===== Ornamen islami minimalis =====
  function star8(c, x, y, R, r) {
    c.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8 - Math.PI / 2, rad = i % 2 ? r : R; c[i ? "lineTo" : "moveTo"](x + rad * Math.cos(a), y + rad * Math.sin(a)); }
    c.closePath();
  }
  function khatam(c, x, y, h) { for (const rot of [0, Math.PI / 4]) { c.save(); c.translate(x, y); c.rotate(rot); c.strokeRect(-h, -h, h * 2, h * 2); c.restore(); } }
  function diamond(c, x, y, s, col) { c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = col || GOLD; c.fillRect(-s, -s, s * 2, s * 2); c.restore(); }

  // Baris catatan bawah (link website sudah dipindah ke header)
  function footSite(c, text, cx, y, size, color) {
    let sz = size;
    for (; sz > 12; sz--) { c.font = `400 ${sz}px ${FONT}`; if (c.measureText(text).width <= W - 150) break; }
    const old = c.textAlign;
    c.textAlign = "center"; c.fillStyle = color; c.font = `400 ${sz}px ${FONT}`; c.fillText(text, cx, y);
    c.textAlign = old;
  }
  // Baris kontak di header: [ikon amplop] email masjid (dari Profil)  ·  [ikon globe] link website (emas)
  function headContact(c, email, x, y, maxW) {
    const site = "alikhlaspokek.my.id", mail = String(email || "").trim(), sep = "   ·   ";
    let sz = 23, iw = 0, gap = 9, wm = 0, ws = 0, wp = 0;
    for (; sz > 13; sz--) {
      iw = Math.round(sz * 0.85);
      c.font = `400 ${sz}px ${FONT}`; wm = mail ? c.measureText(mail).width : 0; wp = mail ? c.measureText(sep).width : 0;
      c.font = `700 ${sz}px ${FONT}`; ws = c.measureText(site).width;
      if ((mail ? iw + gap + wm + wp : 0) + iw + gap + ws <= maxW) break;
    }
    // garis pemisah tipis di atas baris kontak
    c.strokeStyle = "rgba(227,199,125,.38)"; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(x, y - sz - 9); c.lineTo(x + maxW, y - sz - 9); c.stroke();
    const mid = y - sz * 0.32;
    c.textAlign = "left"; c.lineWidth = 2; c.lineJoin = "round"; c.lineCap = "round";
    let cx0 = x;
    if (mail) {
      // amplop
      c.strokeStyle = GOLD; const ex = cx0, eh = iw * 0.72;
      c.strokeRect(ex, mid - eh / 2, iw, eh);
      c.beginPath(); c.moveTo(ex, mid - eh / 2); c.lineTo(ex + iw / 2, mid + eh * 0.12); c.lineTo(ex + iw, mid - eh / 2); c.stroke();
      cx0 += iw + gap;
      c.fillStyle = "#fff"; c.font = `400 ${sz}px ${FONT}`; c.fillText(mail, cx0, y); cx0 += wm;
      c.fillStyle = "rgba(255,255,255,.55)"; c.fillText(sep, cx0, y); cx0 += wp;
    }
    // globe
    c.strokeStyle = GOLD; const gr = iw / 2, gx = cx0 + gr;
    c.beginPath(); c.arc(gx, mid, gr, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(gx, mid, gr * 0.42, gr, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(gx - gr, mid); c.lineTo(gx + gr, mid); c.stroke();
    cx0 += iw + gap;
    c.fillStyle = GOLD; c.font = `700 ${sz}px ${FONT}`; c.fillText(site, cx0, y);
  }
  function draw(canvas, d) {
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext("2d"), p = d.profile || {}, cx = W / 2;
    c.textAlign = "center"; c.textBaseline = "alphabetic";

    // Latar: emerald makin muda ke bawah
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0b5a43"); bg.addColorStop(0.45, "#17795a"); bg.addColorStop(1, "#3aa981");
    c.fillStyle = bg; c.fillRect(0, 0, W, H);

    // ===== Header emerald tua =====
    const HEAD_H = 196, top0 = 24, hy = top0 + HEAD_H / 2;
    c.save(); rrect(c, 24, 24, W - 48, H - 48, 30); c.clip();
    const hg = c.createLinearGradient(0, top0, 0, top0 + HEAD_H);
    hg.addColorStop(0, "#03241b"); hg.addColorStop(1, "#06432f");
    c.fillStyle = hg; c.fillRect(24, top0, W - 48, HEAD_H);
    c.strokeStyle = "rgba(227,199,125,.11)"; c.lineWidth = 2;
    khatam(c, W - 128, hy, 44); c.beginPath(); c.arc(W - 128, hy, 70, 0, 7); c.stroke();
    c.restore();
    // garis emas penutup header + bintang tengah
    c.strokeStyle = GOLD; c.lineWidth = 2;
    c.beginPath(); c.moveTo(60, top0 + HEAD_H); c.lineTo(cx - 26, top0 + HEAD_H); c.moveTo(cx + 26, top0 + HEAD_H); c.lineTo(W - 60, top0 + HEAD_H); c.stroke();
    c.fillStyle = "#06432f"; c.beginPath(); c.arc(cx, top0 + HEAD_H, 15, 0, 7); c.fill();
    c.fillStyle = GOLD; star8(c, cx, top0 + HEAD_H, 14, 7); c.fill();

    // Logo bulat dengan cincin emas ganda
    const lr = 64, lx = 64 + lr;
    c.save(); c.beginPath(); c.arc(lx, hy, lr, 0, Math.PI * 2); c.clip();
    c.fillStyle = "#fff"; c.fillRect(lx - lr, hy - lr, lr * 2, lr * 2);
    if (d.logo) { const k = Math.max((lr * 2) / d.logo.naturalWidth, (lr * 2) / d.logo.naturalHeight), w = d.logo.naturalWidth * k, h = d.logo.naturalHeight * k; c.drawImage(d.logo, lx - w / 2, hy - h / 2, w, h); }
    c.restore();
    c.strokeStyle = GOLD; c.lineWidth = 4; c.beginPath(); c.arc(lx, hy, lr, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = "rgba(227,199,125,.45)"; c.lineWidth = 1.5; c.beginPath(); c.arc(lx, hy, lr + 9, 0, Math.PI * 2); c.stroke();

    // Identitas: (1) DEWAN KEMAKMURAN MASJID (DKM)  (2) nama masjid  (3) alamat
    const tx = lx + lr + 44, tw = W - 150 - tx; c.textAlign = "left";
    const l1 = "DEWAN KEMAKMURAN MASJID (DKM)", l2 = "Masjid Jami' Al-Ikhlas";
    const addr = [p.address, p.village, p.district, p.regency].map((v) => String(v || "").trim()).filter(Boolean).join(", ");
    if ("letterSpacing" in c) c.letterSpacing = "3px";
    c.fillStyle = GOLD; font(c, fit(c, l1, tw, 24, 700), 700); c.fillText(l1, tx, hy - 58);
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    c.fillStyle = "#fff"; font(c, fit(c, l2, tw, 52, 800), 800); c.fillText(l2, tx, hy - 8);
    if (addr) { c.fillStyle = "rgba(255,255,255,.88)"; font(c, fit(c, addr, tw, 23, 400), 400); c.fillText(addr, tx, hy + 22); }
    headContact(c, p.email, tx, hy + 70, tw);
    c.textAlign = "center";

    // ===== Judul =====
    let y = top0 + HEAD_H + 52;
    font(c, 23, 700); if ("letterSpacing" in c) c.letterSpacing = "6px";
    const tW = c.measureText("JADWAL SHOLAT BULANAN").width;
    c.fillStyle = GOLD; c.fillText("JADWAL SHOLAT BULANAN", cx + 3, y); if ("letterSpacing" in c) c.letterSpacing = "0px";
    [-1, 1].forEach((sg) => {
      const x0 = cx + sg * (tW / 2 + 26);
      c.strokeStyle = "rgba(227,199,125,.7)"; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y - 8); c.lineTo(x0 + sg * 90, y - 8); c.stroke();
      diamond(c, x0 + sg * 98, y - 8, 4);
    });
    y += 48; c.fillStyle = "#fff"; font(c, 46, 800); c.fillText(d.label, cx, y);
    if (d.hijri) { y += 34; c.fillStyle = "rgba(255,255,255,.85)"; font(c, 24, 400); c.fillText(d.hijri, cx, y); }

    // ===== Tabel: kartu putih bersih =====
    const n = d.days.length, tx0 = 60, tw0 = W - 120, tTop = y + 22;
    const vH = 172, vTop = H - 84 - vH; // kotak ayat di bawah tabel
    const rowH = Math.min(46, Math.floor((vTop - 16 - tTop) / (n + 1)));
    const th = (n + 1) * rowH, colW = [124, ...Array(8).fill((tw0 - 124) / 8)];
    const xs = colW.reduce((a, w, i) => (a.push(i ? a[i - 1] + colW[i - 1] : tx0), a), []);
    c.save(); c.shadowColor = "rgba(0,30,20,.30)"; c.shadowBlur = 28; c.shadowOffsetY = 10;
    c.fillStyle = "#fff"; rrect(c, tx0, tTop, tw0, th, 18); c.fill(); c.restore();
    c.save(); rrect(c, tx0, tTop, tw0, th, 18); c.clip();
    // kepala tabel
    c.fillStyle = EM; c.fillRect(tx0, tTop, tw0, rowH);
    c.fillStyle = GOLD; c.fillRect(tx0, tTop + rowH - 3, tw0, 3);
    c.fillStyle = "#fff"; font(c, 20, 800);
    COLS.forEach(([lab], i) => c.fillText(lab, xs[i] + colW[i] / 2, tTop + rowH / 2 + 5));
    const MAINK = ["subuh", "dzuhur", "ashar", "maghrib", "isya"];
    d.days.forEach((row, r) => {
      const ry = tTop + (r + 1) * rowH, fri = row.dow === 5, td = false, base = ry + rowH / 2 + 8;
      if (td) { c.fillStyle = EM; c.fillRect(tx0, ry, tw0, rowH); }
      else if (fri) { c.fillStyle = "#fbefc9"; c.fillRect(tx0, ry, tw0, rowH); c.fillStyle = "#d4a62a"; c.fillRect(tx0, ry, 7, rowH); }
      else { c.fillStyle = r % 2 ? "#f6faf8" : "#fff"; c.fillRect(tx0, ry, tw0, rowH); }
      if (!td && !fri) { c.fillStyle = "#e6eee9"; c.fillRect(tx0, ry + rowH - 1, tw0, 1); }
      // tanggal: nama hari kecil + angka tebal
      const hari = HARI[row.dow], num = String(row.day);
      font(c, 17, 600); const w1 = c.measureText(hari).width; font(c, 23, 800); const w2 = c.measureText(num).width;
      const sx = xs[0] + colW[0] / 2 - (w1 + 8 + w2) / 2; c.textAlign = "left";
      font(c, 17, 600); c.fillStyle = td ? "rgba(255,255,255,.8)" : fri ? GOLD_D : MUTED; c.fillText(hari, sx, base - 1);
      font(c, 23, 800); c.fillStyle = td ? "#fff" : fri ? GOLD_D : INK; c.fillText(num, sx + w1 + 8, base);
      c.textAlign = "center";
      COLS.slice(1).forEach(([, key], i) => {
        const main = MAINK.includes(key);
        c.fillStyle = td ? (main ? "#fff" : "rgba(255,255,255,.78)") : main ? INK : MUTED;
        font(c, main ? 23 : 21, main ? 800 : 500);
        c.fillText(d.fmt(row.times[key]), xs[i + 1] + colW[i + 1] / 2, base);
      });
    });
    c.restore();
    c.strokeStyle = "rgba(227,199,125,.8)"; c.lineWidth = 2; rrect(c, tx0, tTop, tw0, th, 18); c.stroke();

    // ===== Ayat: QS. Al-Baqarah 43 (font Amiri Quran, sama dengan kartu Jadwal Sholat Harian) =====
    if (window.AyatCard) window.AyatCard.draw(c, { x: tx0, y: vTop, w: tw0, h: vH, cx, ayat: window.AyatCard.AYAT.baqarah43, fill: "rgba(4,50,38,.82)", maxAr: 46, maxLines: 1, maxIdLines: 2 });

    // ===== Catatan =====
    c.textAlign = "center"; c.fillStyle = "rgba(255,255,255,.88)"; font(c, 19, 400);
    footSite(c, "Waktu Indonesia Barat (WIB) · dihitung dari koordinat masjid", cx, H - 56, 19, "rgba(255,255,255,.88)");

    // ===== Bingkai emas ganda (paling atas) =====
    c.strokeStyle = "rgba(227,199,125,.9)"; c.lineWidth = 3; rrect(c, 24, 24, W - 48, H - 48, 30); c.stroke();
    c.strokeStyle = "rgba(227,199,125,.38)"; c.lineWidth = 1.5; rrect(c, 36, 36, W - 72, H - 72, 22); c.stroke();
    [[33, 33], [W - 33, 33], [33, H - 33], [W - 33, H - 33]].forEach(([x, y2]) => diamond(c, x, y2, 5));
  }

  function loadImg(src) {
    return new Promise((res) => { if (!src) return res(null); const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  }

  function injectCss() {
    if (document.getElementById("sjbCss")) return;
    const s = document.createElement("style"); s.id = "sjbCss";
    s.textContent = `.sjb-ov{position:fixed;inset:0;z-index:9999;background:rgba(8,30,23,.72);display:flex;align-items:center;justify-content:center;padding:14px}
.sjb-ov[hidden]{display:none}
.sjb-box{background:#fff;border-radius:18px;width:min(560px,100%);max-height:96vh;overflow:auto;padding:16px;box-shadow:0 24px 60px rgba(0,0,0,.35)}
.sjb-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.sjb-head strong{font-size:16px;color:#104936}
.sjb-x{border:0;background:#eef3ef;border-radius:50%;width:32px;height:32px;font-size:18px;cursor:pointer}
.sjb-date{display:flex;gap:8px;margin-bottom:10px}
.sjb-date input{flex:1;padding:9px 10px;border:1px solid #dfe6e0;border-radius:10px}
.sjb-canvas{width:100%;height:auto;display:block;border-radius:12px;background:#104936}
.sjb-act{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
.sjb-btn{flex:1;min-width:120px;padding:12px;border-radius:12px;border:1px solid #104936;background:#fff;color:#104936;font-weight:700;cursor:pointer}
.sjb-btn.pri{background:#104936;color:#fff}`;
    document.head.appendChild(s);
  }

  // deps: getProfile(), getParts(date), calc(parts), fmt(min), toast(msg), triggerId
  function init(deps) {
    injectCss();
    const ov = document.createElement("div"); ov.className = "sjb-ov"; ov.hidden = true;
    ov.innerHTML = `<div class="sjb-box" role="dialog" aria-modal="true" aria-label="Bagikan jadwal sholat bulanan">
<div class="sjb-head"><strong>Jadwal Sholat Sebulan</strong><button class="sjb-x" type="button" aria-label="Tutup">×</button></div>
<div class="sjb-date"><input type="month" aria-label="Bulan jadwal"><button class="sjb-btn" type="button" data-now style="flex:0 0 auto;min-width:0;padding:9px 14px">Bulan ini</button></div>
<canvas class="sjb-canvas"></canvas>
<div class="sjb-act"><button class="sjb-btn" type="button" data-png>Unduh PNG</button><button class="sjb-btn" type="button" data-pdf>Unduh PDF</button><button class="sjb-btn pri" type="button" data-share>Bagikan</button></div></div>`;
    document.body.appendChild(ov);
    const canvas = ov.querySelector("canvas"), input = ov.querySelector("input");
    let cur = null, caption = "";

    async function refresh() {
      const p = deps.getProfile(), { year: y, month: m } = cur, today = deps.getParts(new Date());
      input.value = ym(y, m);
      const days = [];
      for (let day = 1; day <= daysIn(y, m); day++) {
        const parts = { year: y, month: m, day };
        days.push({ day, dow: dow(y, m, day), times: deps.calc(parts), today: today.year === y && today.month === m && today.day === day });
      }
      const logo = (await loadImg("logo-masjid.png")) || (await loadImg(p.logo_url));
      if (window.AyatCard) await window.AyatCard.loadFont();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const label = monthLabel(y, m);
      draw(canvas, { profile: p, days, label, hijri: hijriRange(y, m), logo, fmt: deps.fmt });
      const ay = window.AyatCard && window.AyatCard.AYAT.baqarah43;
      caption = `Jadwal Sholat ${p.name || "Masjid"}\n${label} (WIB)` + (ay ? `\n\n${ay.ar}\n${ay.id} (${ay.ref})` : "");
    }
    const close = () => { ov.hidden = true; };
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector(".sjb-x").onclick = close;
    input.onchange = () => { const [y, m] = input.value.split("-").map(Number); if (y && m) { cur = { year: y, month: m }; refresh(); } };
    ov.querySelector("[data-now]").onclick = () => { const t = deps.getParts(new Date()); cur = { year: t.year, month: t.month }; refresh(); };

    const blob = () => new Promise((r) => canvas.toBlob(r, "image/png"));
    const base = () => `jadwal-sholat-${ym(cur.year, cur.month)}`;
    function save(b, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    ov.querySelector("[data-png]").onclick = async () => { const b = await blob(); if (!b) return deps.toast("Gambar tidak dapat dibuat."); save(b, base() + ".png"); };
    ov.querySelector("[data-pdf]").onclick = () => {
      if (!window.jspdf || !window.jspdf.jsPDF) return deps.toast("Library PDF belum termuat. Periksa koneksi internet.");
      const doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      doc.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
      save(doc.output("blob"), base() + ".pdf");
    };
    ov.querySelector("[data-share]").onclick = async () => {
      const b = await blob(); if (!b) return deps.toast("Gambar tidak dapat dibuat.");
      const file = new File([b], base() + ".png", { type: "image/png" });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text: caption });
        else if (navigator.share) await navigator.share({ text: caption });
        else { save(b, base() + ".png"); deps.toast("Perangkat ini tidak mendukung share langsung; gambar diunduh."); }
      } catch (e) { if (e.name !== "AbortError") deps.toast("Gagal membagikan jadwal."); }
    };
    function open() { const t = deps.getParts(new Date()); cur = { year: t.year, month: t.month }; ov.hidden = false; refresh(); }
    const t = document.getElementById(deps.triggerId || "shareJadwalBulanBtn");
    if (t) t.addEventListener("click", open);
    return { open, refresh };
  }

  window.ShareJadwalBulanan = { init, draw, hijriRange };
})();
