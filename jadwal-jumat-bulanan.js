/* Jadwal Sholat Jumat Sebulan — kartu A4 (PNG / PDF): semua hari Jumat dalam satu bulan beserta khatib, imam, muadzin.
   Dipakai lewat JadwalJumatBulanan.init({ getProfile, getRows(\"YYYY-MM\"), toast, triggerId }). Tanpa library tambahan. */
(function () {
  "use strict";
  const W = 1240, H = 1754, GOLD = "#e3c77d";
  const FONT = "Inter, 'DM Sans', Arial, sans-serif";
  const EM = "#064e3b", GOLD_D = "#946f17", INK = "#0a3f31", MUTED = "#5f766c";
  const BULAN_H = ["Muharram", "Safar", "Rabiulawal", "Rabiulakhir", "Jumadilawal", "Jumadilakhir", "Rajab", "Syaban", "Ramadan", "Syawal", "Zulkaidah", "Zulhijah"];
  const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

  const ym = (y, m) => `${y}-${String(m).padStart(2, "0")}`;
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dow = (y, m, d) => new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
  const fridays = (y, m) => { const a = []; for (let d = 1; d <= daysIn(y, m); d++) if (dow(y, m, d) === 5) a.push(d); return a; };
  const todayParts = () => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((x) => [x.type, x.value])); return { year: +p.year, month: +p.month, day: +p.day }; };

  // Imam & khatib digabung: bila orangnya sama tampil satu nama, bila beda tampil "Khatib / Imam".
  const gabung = (a, b) => { const x = String(a || "").trim(), y = String(b || "").trim(); return x && y && x.toLowerCase() !== y.toLowerCase() ? `${x} / ${y}` : x || y; };
  function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function font(c, size, weight) { c.font = `${weight || 400} ${size}px ${FONT}`; }
  function fit(c, text, maxW, size, weight) { while (size > 16) { font(c, size, weight); if (c.measureText(text).width <= maxW) break; size -= 2; } return size; }
  function wrap(c, text, maxW, maxLines) {
    const words = String(text).split(/\s+/).filter(Boolean), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines.slice(0, maxLines);
  }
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
  function star8(c, x, y, R, r) { c.beginPath(); for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8 - Math.PI / 2, rad = i % 2 ? r : R; c[i ? "lineTo" : "moveTo"](x + rad * Math.cos(a), y + rad * Math.sin(a)); } c.closePath(); }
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
    const bg = c.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0b5a43"); bg.addColorStop(0.45, "#17795a"); bg.addColorStop(1, "#3aa981");
    c.fillStyle = bg; c.fillRect(0, 0, W, H);

    // Header
    const HEAD_H = 196, top0 = 24, hy = top0 + HEAD_H / 2;
    c.save(); rrect(c, 24, 24, W - 48, H - 48, 30); c.clip();
    const hg = c.createLinearGradient(0, top0, 0, top0 + HEAD_H);
    hg.addColorStop(0, "#03241b"); hg.addColorStop(1, "#06432f");
    c.fillStyle = hg; c.fillRect(24, top0, W - 48, HEAD_H);
    c.strokeStyle = "rgba(227,199,125,.11)"; c.lineWidth = 2;
    khatam(c, W - 128, hy, 44); c.beginPath(); c.arc(W - 128, hy, 70, 0, 7); c.stroke();
    c.restore();
    c.strokeStyle = GOLD; c.lineWidth = 2;
    c.beginPath(); c.moveTo(60, top0 + HEAD_H); c.lineTo(cx - 26, top0 + HEAD_H); c.moveTo(cx + 26, top0 + HEAD_H); c.lineTo(W - 60, top0 + HEAD_H); c.stroke();
    c.fillStyle = "#06432f"; c.beginPath(); c.arc(cx, top0 + HEAD_H, 15, 0, 7); c.fill();
    c.fillStyle = GOLD; star8(c, cx, top0 + HEAD_H, 14, 7); c.fill();

    const lr = 64, lx = 64 + lr;
    c.save(); c.beginPath(); c.arc(lx, hy, lr, 0, Math.PI * 2); c.clip();
    c.fillStyle = "#fff"; c.fillRect(lx - lr, hy - lr, lr * 2, lr * 2);
    if (d.logo) { const k = Math.max((lr * 2) / d.logo.naturalWidth, (lr * 2) / d.logo.naturalHeight), w = d.logo.naturalWidth * k, h = d.logo.naturalHeight * k; c.drawImage(d.logo, lx - w / 2, hy - h / 2, w, h); }
    c.restore();
    c.strokeStyle = GOLD; c.lineWidth = 4; c.beginPath(); c.arc(lx, hy, lr, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = "rgba(227,199,125,.45)"; c.lineWidth = 1.5; c.beginPath(); c.arc(lx, hy, lr + 9, 0, Math.PI * 2); c.stroke();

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

    // Judul
    let y = top0 + HEAD_H + 52;
    const judul = "JADWAL PETUGAS SHOLAT JUMAT";
    font(c, 23, 700); if ("letterSpacing" in c) c.letterSpacing = "6px";
    const tW = c.measureText(judul).width;
    c.fillStyle = GOLD; c.fillText(judul, cx + 3, y); if ("letterSpacing" in c) c.letterSpacing = "0px";
    [-1, 1].forEach((sg) => {
      const x0 = cx + sg * (tW / 2 + 26);
      c.strokeStyle = "rgba(227,199,125,.7)"; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y - 8); c.lineTo(x0 + sg * 60, y - 8); c.stroke();
      diamond(c, x0 + sg * 68, y - 8, 4);
    });
    y += 48; c.fillStyle = "#fff"; font(c, 46, 800); c.fillText(d.label, cx, y);
    if (d.hijri) { y += 34; c.fillStyle = "rgba(255,255,255,.85)"; font(c, 24, 400); c.fillText(d.hijri, cx, y); }

    // Daftar kartu per Jumat
    const n = d.items.length, gap = 18, area0 = y + 36, vH = 252, vTop = H - 92 - vH, areaH = vTop - 20 - area0;
    const rowH = Math.min(300, Math.floor((areaH - gap * (n - 1)) / n)), x0 = 60, w0 = W - 120, dateW = 210;
    const colW = (w0 - dateW - 24) / 2;
    d.items.forEach((it, i) => {
      const ry = area0 + i * (rowH + gap);
      c.save(); c.shadowColor = "rgba(0,30,20,.28)"; c.shadowBlur = 24; c.shadowOffsetY = 8;
      c.fillStyle = "#fff"; rrect(c, x0, ry, w0, rowH, 20); c.fill(); c.restore();
      // blok tanggal
      c.save(); rrect(c, x0, ry, w0, rowH, 20); c.clip();
      const dg = c.createLinearGradient(x0, ry, x0, ry + rowH);
      dg.addColorStop(0, "#064e3b"); dg.addColorStop(1, "#03382b");
      c.fillStyle = dg; c.fillRect(x0, ry, dateW, rowH);
      c.fillStyle = GOLD; c.fillRect(x0 + dateW - 3, ry, 3, rowH);
      c.restore();
      c.fillStyle = GOLD; font(c, 22, 700); if ("letterSpacing" in c) c.letterSpacing = "3px";
      c.fillText("JUMAT", x0 + dateW / 2 + 1, ry + rowH / 2 - 62); if ("letterSpacing" in c) c.letterSpacing = "0px";
      c.fillStyle = "#fff"; font(c, 92, 800); c.fillText(String(it.day), x0 + dateW / 2, ry + rowH / 2 + 28);
      c.fillStyle = "rgba(255,255,255,.88)"; font(c, 22, 600); c.fillText(d.bulanNama, x0 + dateW / 2, ry + rowH / 2 + 74);
      // tiga kolom petugas
      [["IMAM & KHATIB", it.imamKhatib], ["MUADZIN & BILAL", it.muadzin]].forEach(([lab, val], k) => {
        const colX = x0 + dateW + 24 + k * colW, mid = colX + colW / 2, inner = colW - 28;
        if (k) { c.fillStyle = "#e6eee9"; c.fillRect(colX - 1, ry + 26, 2, rowH - 52); }
        c.fillStyle = GOLD_D; font(c, 19, 800); if ("letterSpacing" in c) c.letterSpacing = "3px";
        c.fillText(lab, mid + 1, ry + rowH / 2 - 40); if ("letterSpacing" in c) c.letterSpacing = "0px";
        const has = val && String(val).trim();
        if (!has) { c.fillStyle = "#b6c4bc"; font(c, 34, 700); c.fillText("—", mid, ry + rowH / 2 + 14); return; }
        c.fillStyle = INK; font(c, 34, 800);
        const lines = wrap(c, val, inner, 3);
        const lh = 42, startY = ry + rowH / 2 + 8 - ((lines.length - 1) * lh) / 2 + 8;
        lines.forEach((ln, j) => c.fillText(ln, mid, startY + j * lh));
      });
    });

    // Ayat: QS. Al-Jumu'ah 9 (font Amiri Quran, sama dengan kartu Jadwal Sholat Harian)
    if (window.AyatCard) window.AyatCard.draw(c, { x: x0, y: vTop, w: w0, h: vH, cx, fill: "rgba(4,50,38,.82)", maxAr: 44, maxIdLines: 2 });

    // Catatan
    c.textAlign = "center"; c.fillStyle = "rgba(255,255,255,.9)"; font(c, 20, 400);
    footSite(c, "Jadwal dapat berubah sewaktu-waktu · Waktu Indonesia Barat (WIB)", cx, H - 56, 20, "rgba(255,255,255,.9)");

    // Bingkai emas
    c.strokeStyle = "rgba(227,199,125,.9)"; c.lineWidth = 3; rrect(c, 24, 24, W - 48, H - 48, 30); c.stroke();
    c.strokeStyle = "rgba(227,199,125,.38)"; c.lineWidth = 1.5; rrect(c, 36, 36, W - 72, H - 72, 22); c.stroke();
    [[33, 33], [W - 33, 33], [33, H - 33], [W - 33, H - 33]].forEach(([x, y2]) => diamond(c, x, y2, 5));
  }

  function loadImg(src) { return new Promise((res) => { if (!src) return res(null); const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }

  function injectCss() {
    if (document.getElementById("sjjCss")) return;
    const s = document.createElement("style"); s.id = "sjjCss";
    s.textContent = `.sjj-ov{position:fixed;inset:0;z-index:9999;background:rgba(8,30,23,.72);display:flex;align-items:center;justify-content:center;padding:14px}
.sjj-ov[hidden]{display:none}
.sjj-box{background:#fff;border-radius:18px;width:min(560px,100%);max-height:96vh;overflow:auto;padding:16px;box-shadow:0 24px 60px rgba(0,0,0,.35)}
.sjj-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.sjj-head strong{font-size:16px;color:#104936}
.sjj-x{border:0;background:#eef3ef;border-radius:50%;width:32px;height:32px;font-size:18px;cursor:pointer}
.sjj-date{display:flex;gap:8px;margin-bottom:10px}
.sjj-date input{flex:1;padding:9px 10px;border:1px solid #dfe6e0;border-radius:10px}
.sjj-canvas{width:100%;height:auto;display:block;border-radius:12px;background:#104936}
.sjj-act{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
.sjj-btn{flex:1;min-width:120px;padding:12px;border-radius:12px;border:1px solid #104936;background:#fff;color:#104936;font-weight:700;cursor:pointer}
.sjj-btn.pri{background:#104936;color:#fff}`;
    document.head.appendChild(s);
  }

  // deps: getProfile(), getRows("YYYY-MM") -> [{tanggal, khatib, imam, muadzin}], toast(msg), triggerId
  function init(deps) {
    injectCss();
    const ov = document.createElement("div"); ov.className = "sjj-ov"; ov.hidden = true;
    ov.innerHTML = `<div class="sjj-box" role="dialog" aria-modal="true" aria-label="Bagikan jadwal Jumat sebulan">
<div class="sjj-head"><strong>Jadwal Jumat Sebulan</strong><button class="sjj-x" type="button" aria-label="Tutup">×</button></div>
<div class="sjj-date"><input type="month" aria-label="Bulan jadwal"><button class="sjj-btn" type="button" data-now style="flex:0 0 auto;min-width:0;padding:9px 14px">Bulan ini</button></div>
<canvas class="sjj-canvas"></canvas>
<div class="sjj-act"><button class="sjj-btn" type="button" data-png>Unduh PNG</button><button class="sjj-btn" type="button" data-pdf>Unduh PDF</button><button class="sjj-btn pri" type="button" data-share>Bagikan</button></div></div>`;
    document.body.appendChild(ov);
    const canvas = ov.querySelector("canvas"), input = ov.querySelector("input");
    let cur = null, caption = "";

    async function refresh() {
      const p = deps.getProfile() || {}, { year: y, month: m } = cur;
      input.value = ym(y, m);
      const rows = (deps.getRows(ym(y, m)) || []), byDate = Object.fromEntries(rows.map((r) => [r.tanggal, r]));
      const items = fridays(y, m).map((day) => {
        const r = byDate[`${ym(y, m)}-${String(day).padStart(2, "0")}`] || {};
        return { day, imamKhatib: gabung(r.khatib, r.imam), muadzin: r.muadzin || "" };
      });
      const logo = (await loadImg("logo-masjid.png")) || (await loadImg(p.logo_url));
      if (window.AyatCard) await window.AyatCard.loadFont();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      const label = `${BULAN[m - 1]} ${y}`;
      draw(canvas, { profile: p, items, label, bulanNama: BULAN[m - 1], hijri: hijriRange(y, m), logo });
      caption = `Jadwal Petugas Sholat Jumat ${p.name || "Masjid"}\n${label}`;
    }
    const close = () => { ov.hidden = true; };
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector(".sjj-x").onclick = close;
    input.onchange = () => { const [y, m] = input.value.split("-").map(Number); if (y && m) { cur = { year: y, month: m }; refresh(); } };
    ov.querySelector("[data-now]").onclick = () => { const t = todayParts(); cur = { year: t.year, month: t.month }; refresh(); };
    const blob = () => new Promise((r) => canvas.toBlob(r, "image/png"));
    const base = () => `jadwal-jumat-${ym(cur.year, cur.month)}`;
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
    function open() { const t = todayParts(); cur = { year: t.year, month: t.month }; ov.hidden = false; refresh(); }
    const tr = document.getElementById(deps.triggerId || "jjBulanBtn");
    if (tr) tr.addEventListener("click", open);
    return { open, refresh };
  }
  window.JadwalJumatBulanan = { init, draw, hijriRange };
})();
