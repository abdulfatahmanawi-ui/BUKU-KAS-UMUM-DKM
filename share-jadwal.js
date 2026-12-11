/* Share Jadwal Sholat Harian — kartu gambar (PNG) dengan identitas masjid dari profil.
   Dipakai lewat ShareJadwal.init({...}) dari app.js. Tanpa library tambahan. */
(function () {
  "use strict";
  const W = 1080, H = 1350, GOLD = "#e3c77d";
  const FONT = "Inter, 'DM Sans', Arial, sans-serif";
  const MAIN = [["Subuh", "subuh"], ["Dzuhur", "dzuhur"], ["Ashar", "ashar"], ["Maghrib", "maghrib"], ["Isya", "isya"]];
  const EXTRA = [["Imsak", "imsak"], ["Terbit", "terbit"], ["Duha", "duha"]];
  const ARAB = "'Amiri Quran', 'KFGQPC Uthmanic Script HAFS', serif";
  const AYAT_AR = "وَأَقِيمُوا۟ ٱلصَّلَوٰةَ وَءَاتُوا۟ ٱلزَّكَوٰةَ وَٱرْكَعُوا۟ مَعَ ٱلرَّٰكِعِينَ";
  const AYAT_ID = "Dan laksanakanlah salat, tunaikanlah zakat, dan rukuklah beserta orang-orang yang rukuk.";
  const AYAT_REF = "QS. Al-Baqarah [2]: 43";

  // Muat font Amiri Quran (file .woff2 di folder yang sama dengan index.html) agar bisa dipakai di canvas.
  let fontPromise = null;
  function loadArabFont() {
    if (!fontPromise) {
      fontPromise = (async () => {
        try {
          const ff = new FontFace("Amiri Quran", "url(AmiriQuran-Arabic.woff2)");
          await ff.load(); document.fonts.add(ff);
        } catch (e) { /* cadangan: font serif bawaan */ }
      })();
    }
    return fontPromise;
  }

  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
  }
  function font(c, size, weight) { c.font = `${weight || 400} ${size}px ${FONT}`; }
  function fit(c, text, maxW, size, weight) {
    while (size > 18) { font(c, size, weight); if (c.measureText(text).width <= maxW) break; size -= 2; }
    return size;
  }
  function wrap(c, text, maxW, maxLines) {
    const words = String(text).split(/\s+/).filter(Boolean), lines = [];
    let line = "";
    for (const w of words) {
      const t = line ? line + " " + w : w;
      if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    return lines.slice(0, maxLines);
  }

  const HEAD_H = 196, TOP0 = 24; // tinggi header (sama dengan kartu bulanan)

  // Foto banner (sama dengan kolom sapaan) sebagai latar transparan di bawah header.
  function drawPhoto(c, img) {
    if (!img) return;
    const x = 28, y = TOP0 + HEAD_H, w = W - 56, h = H - 28 - y;
    const off = document.createElement("canvas"); off.width = w; off.height = h;
    const o = off.getContext("2d");
    const s = Math.min(1, w / img.naturalWidth); // lebar mengikuti kartu, seluruh foto terlihat (tidak diperbesar)
    const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
    o.drawImage(img, (w - iw) / 2, h - ih, iw, ih); // rata bawah, seperti banner sapaan
    // pudarkan bagian atas supaya menyatu dengan header
    o.globalCompositeOperation = "destination-in";
    const t0 = Math.max(0, h - ih), m = o.createLinearGradient(0, t0, 0, h);
    m.addColorStop(0, "rgba(0,0,0,0)"); m.addColorStop(0.28, "rgba(0,0,0,1)"); m.addColorStop(1, "rgba(0,0,0,1)");
    o.fillStyle = m; o.fillRect(0, t0, w, h - t0);
    o.globalCompositeOperation = "destination-out"; o.fillRect(0, 0, w, t0); o.globalCompositeOperation = "source-over";
    c.save();
    rrect(c, x, y - 1, w, h + 1, 0); c.clip();
    c.globalAlpha = 0.32; c.drawImage(off, x, y);
    c.restore();
    // lapisan hijau tipis agar angka tetap terbaca di atas foto
    c.save(); rrect(c, x, y, w, h, 0); c.clip();
    const v = c.createLinearGradient(0, y, 0, y + h);
    v.addColorStop(0, "rgba(9,45,35,.55)"); v.addColorStop(1, "rgba(9,45,35,.12)");
    c.fillStyle = v; c.fillRect(x, y, w, h); c.restore();
  }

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

    // Latar dasar
    const bg = c.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, "#092d23"); bg.addColorStop(0.55, "#104936"); bg.addColorStop(1, "#176044");
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(227,199,125,.10)"; c.lineWidth = 2;
    [[W - 40, 120, 230], [W - 40, 120, 290], [60, H - 90, 200]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); });

    // Foto masjid transparan di bawah header
    drawPhoto(c, d.photo);

    // ===== HEADER (sama dengan kartu Jadwal Sholat Bulanan): emerald tua, logo bercincin emas ganda, identitas DKM =====
    const top0 = TOP0, hy = top0 + HEAD_H / 2;
    c.save(); rrect(c, 24, 24, W - 48, H - 48, 30); c.clip();
    const hg = c.createLinearGradient(0, top0, 0, top0 + HEAD_H);
    hg.addColorStop(0, "#03241b"); hg.addColorStop(1, "#06432f");
    c.fillStyle = hg; c.fillRect(24, top0, W - 48, HEAD_H);
    c.strokeStyle = "rgba(227,199,125,.11)"; c.lineWidth = 2;
    for (const rot of [0, Math.PI / 4]) { c.save(); c.translate(W - 118, hy); c.rotate(rot); c.strokeRect(-44, -44, 88, 88); c.restore(); }
    c.beginPath(); c.arc(W - 118, hy, 70, 0, 7); c.stroke();
    c.restore();
    c.strokeStyle = GOLD; c.lineWidth = 2;
    c.beginPath(); c.moveTo(60, top0 + HEAD_H); c.lineTo(cx - 26, top0 + HEAD_H); c.moveTo(cx + 26, top0 + HEAD_H); c.lineTo(W - 60, top0 + HEAD_H); c.stroke();
    c.fillStyle = "#06432f"; c.beginPath(); c.arc(cx, top0 + HEAD_H, 15, 0, 7); c.fill();
    c.fillStyle = GOLD; c.beginPath();
    for (let i = 0; i < 16; i++) { const an = (i * Math.PI) / 8 - Math.PI / 2, rad = i % 2 ? 7 : 14; c[i ? "lineTo" : "moveTo"](cx + rad * Math.cos(an), top0 + HEAD_H + rad * Math.sin(an)); }
    c.closePath(); c.fill();

    const lr = 64, lx = 64 + lr;
    c.save(); c.beginPath(); c.arc(lx, hy, lr, 0, Math.PI * 2); c.clip();
    c.fillStyle = "#fff"; c.fillRect(lx - lr, hy - lr, lr * 2, lr * 2);
    if (d.logo) { const k = Math.max((lr * 2) / d.logo.naturalWidth, (lr * 2) / d.logo.naturalHeight), w = d.logo.naturalWidth * k, h = d.logo.naturalHeight * k; c.drawImage(d.logo, lx - w / 2, hy - h / 2, w, h); }
    c.restore();
    c.strokeStyle = GOLD; c.lineWidth = 4; c.beginPath(); c.arc(lx, hy, lr, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = "rgba(227,199,125,.45)"; c.lineWidth = 1.5; c.beginPath(); c.arc(lx, hy, lr + 9, 0, Math.PI * 2); c.stroke();

    const tx = lx + lr + 44, tw = W - 120 - tx; c.textAlign = "left";
    const l1 = "DEWAN KEMAKMURAN MASJID (DKM)", l2 = "Masjid Jami' Al-Ikhlas";
    const addr = [p.address, p.village, p.district, p.regency].map((v) => String(v || "").trim()).filter(Boolean).join(", ");
    if ("letterSpacing" in c) c.letterSpacing = "3px";
    c.fillStyle = GOLD; font(c, fit(c, l1, tw, 24, 700), 700); c.fillText(l1, tx, hy - 58);
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    c.fillStyle = "#fff"; font(c, fit(c, l2, tw, 52, 800), 800); c.fillText(l2, tx, hy - 8);
    if (addr) { c.fillStyle = "rgba(255,255,255,.88)"; font(c, fit(c, addr, tw, 23, 400), 400); c.fillText(addr, tx, hy + 22); }
    headContact(c, p.email, tx, hy + 70, tw);
    c.textAlign = "center";

    // ===== Judul + tanggal =====
    let y = TOP0 + HEAD_H + 64; c.fillStyle = GOLD; font(c, 26, 700);
    if ("letterSpacing" in c) c.letterSpacing = "5px";
    c.fillText("JADWAL SHOLAT HARIAN", cx, y);
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    y += 58; c.fillStyle = "#fff"; font(c, fit(c, d.dateLabel, 900, 46, 800), 800); c.fillText(d.dateLabel, cx, y);
    if (d.hijri) { y += 42; c.fillStyle = "rgba(255,255,255,.8)"; font(c, 28, 400); c.fillText(d.hijri, cx, y); }

    // ===== Lima waktu utama =====
    y += 30; const ch = 86, gap = 12;
    MAIN.forEach(([label, key], i) => {
      const top = y + i * (ch + gap);
      c.fillStyle = "rgba(6,34,26,.52)"; rrect(c, 90, top, W - 180, ch, 22); c.fill();
      c.strokeStyle = "rgba(227,199,125,.42)"; c.lineWidth = 2; c.stroke();
      c.fillStyle = GOLD; rrect(c, 90, top + 18, 6, ch - 36, 3); c.fill();
      c.textAlign = "left"; c.fillStyle = "#fff"; font(c, 38, 700); c.fillText(label, 124, top + 57);
      c.textAlign = "right"; font(c, 52, 800); c.fillText(d.fmt(d.times[key]), W - 124, top + 60);
    });
    c.textAlign = "center";

    // ===== Waktu tambahan =====
    const ey = y + 5 * (ch + gap) + 2, bw = (W - 180 - 32) / 3;
    EXTRA.forEach(([label, key], i) => {
      const x = 90 + i * (bw + 16);
      c.fillStyle = "rgba(6,34,26,.52)"; rrect(c, x, ey, bw, 70, 18); c.fill();
      c.fillStyle = "rgba(255,255,255,.75)"; font(c, 22, 500); c.fillText(label, x + bw / 2, ey + 27);
      c.fillStyle = GOLD; font(c, 31, 700); c.fillText(d.fmt(d.times[key]), x + bw / 2, ey + 58);
    });

    // ===== Ayat: QS. Al-Baqarah 43 (font KFGQPC) =====
    const vTop = ey + 70 + 22, vBot = H - 92, vH = vBot - vTop, vx = 90, vw = W - 180;
    c.fillStyle = "rgba(6,34,26,.52)"; rrect(c, vx, vTop, vw, vH, 22); c.fill();
    c.strokeStyle = "rgba(227,199,125,.42)"; c.lineWidth = 2; c.stroke();
    const aw = vw - 60; let asz = 56, aLines = [AYAT_AR];
    c.direction = "rtl";
    for (; asz > 28; asz -= 2) { c.font = `400 ${asz}px ${ARAB}`; aLines = wrapAr(c, AYAT_AR, aw); if (aLines.length <= 1) break; }
    if (aLines.length > 1) { asz = 44; c.font = `400 ${asz}px ${ARAB}`; aLines = wrapAr(c, AYAT_AR, aw); }
    c.direction = "ltr";
    const alh = Math.round(asz * 1.7), tH = aLines.length * alh;
    font(c, 20, 400); const idLines = wrap(c, "\u201c" + AYAT_ID + "\u201d", aw, 2);
    const blockH = tH + 10 + idLines.length * 28 + 10 + 22, bt = vTop + Math.max(8, (vH - blockH) / 2);
    c.fillStyle = "#fff"; c.textAlign = "center";
    c.direction = "rtl"; c.font = `400 ${asz}px ${ARAB}`;
    aLines.forEach((l, i) => c.fillText(l, cx, bt + alh * 0.78 + i * alh));
    c.direction = "ltr";
    let ty = bt + tH + 10 + 18;
    c.fillStyle = "rgba(255,255,255,.88)"; font(c, 20, 400);
    idLines.forEach((l) => { c.fillText(l, cx, ty); ty += 28; });
    c.fillStyle = GOLD; font(c, 19, 700); c.fillText(AYAT_REF, cx, ty + 6);

    c.fillStyle = "rgba(255,255,255,.78)"; font(c, 21, 400);
    footSite(c, "Waktu Indonesia Barat (WIB) · dihitung dari koordinat masjid", cx, H - 62, 21, "rgba(255,255,255,.78)");

    // Bingkai emas ganda (paling atas), sama dengan kartu bulanan
    c.strokeStyle = "rgba(227,199,125,.9)"; c.lineWidth = 3; rrect(c, 24, 24, W - 48, H - 48, 30); c.stroke();
    c.strokeStyle = "rgba(227,199,125,.38)"; c.lineWidth = 1.5; rrect(c, 36, 36, W - 72, H - 72, 22); c.stroke();
    [[33, 33], [W - 33, 33], [33, H - 33], [W - 33, H - 33]].forEach(([x, y2]) => { c.save(); c.translate(x, y2); c.rotate(Math.PI / 4); c.fillStyle = GOLD; c.fillRect(-5, -5, 10, 10); c.restore(); });
  }
  // Bungkus teks Arab (RTL) per kata sesuai lebar.
  function wrapAr(c, text, maxW) {
    const words = text.split(/\s+/).filter(Boolean), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  }

  function loadImg(src) {
    return new Promise((res) => {
      if (!src) return res(null);
      const im = new Image(); im.crossOrigin = "anonymous";
      im.onload = () => res(im); im.onerror = () => res(null); im.src = src;
    });
  }
  const BULAN_H = ["Muharram", "Safar", "Rabiulawal", "Rabiulakhir", "Jumadilawal", "Jumadilakhir", "Rajab", "Syaban", "Ramadan", "Syawal", "Zulkaidah", "Zulhijah"];
  function hijriOf(p) {
    // Angka saja dari Intl; nama bulan ditulis sendiri karena sebagian browser HP tidak punya nama bulan Hijriyah berbahasa Indonesia.
    if (window.HijriNU) { const h = window.HijriNU.of(p.year, p.month, p.day); if (h) return `${h.d} ${BULAN_H[h.m - 1]} ${h.y} H`; }
    const dt = new Date(Date.UTC(p.year, p.month - 1, p.day, 12));
    for (const cal of ["islamic-umalqura", "islamic"]) {
      try {
        const v = Object.fromEntries(new Intl.DateTimeFormat("en-u-ca-" + cal + "-nu-latn", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Asia/Jakarta" }).formatToParts(dt).map((x) => [x.type, x.value]));
        const m = parseInt(v.month, 10), y = parseInt(v.year, 10);
        if (m >= 1 && m <= 12 && y > 1000) return `${parseInt(v.day, 10)} ${BULAN_H[m - 1]} ${y} H`;
      } catch (e) {}
    }
    return "";
  }
  const iso = (p) => `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;

  function injectCss() {
    if (document.getElementById("sjCss")) return;
    const s = document.createElement("style"); s.id = "sjCss";
    s.textContent = `.sj-ov{position:fixed;inset:0;z-index:9999;background:rgba(8,30,23,.72);display:flex;align-items:center;justify-content:center;padding:14px}
.sj-ov[hidden]{display:none}
.sj-box{background:#fff;border-radius:18px;width:min(520px,100%);max-height:96vh;overflow:auto;padding:16px;box-shadow:0 24px 60px rgba(0,0,0,.35)}
.sj-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.sj-head strong{font-size:16px;color:#104936}
.sj-x{border:0;background:#eef3ef;border-radius:50%;width:32px;height:32px;font-size:18px;cursor:pointer}
.sj-date{display:flex;gap:8px;margin-bottom:10px}
.sj-date input{flex:1;padding:9px 10px;border:1px solid #dfe6e0;border-radius:10px}
.sj-canvas{width:100%;height:auto;display:block;border-radius:12px;background:#104936}
.sj-act{display:flex;gap:8px;margin-top:12px}
.sj-btn{flex:1;padding:12px;border-radius:12px;border:1px solid #104936;background:#fff;color:#104936;font-weight:700;cursor:pointer}
.sj-btn.pri{background:#104936;color:#fff}`;
    document.head.appendChild(s);
  }

  // deps: getProfile(), getParts(date), calc(parts), fmt(min), dateLabel(parts), toast(msg), triggerId
  function init(deps) {
    injectCss();
    const ov = document.createElement("div"); ov.className = "sj-ov"; ov.hidden = true;
    ov.innerHTML = `<div class="sj-box" role="dialog" aria-modal="true" aria-label="Bagikan jadwal sholat">
<div class="sj-head"><strong>Bagikan Jadwal Sholat</strong><button class="sj-x" type="button" aria-label="Tutup">×</button></div>
<div class="sj-date"><input type="date" aria-label="Tanggal jadwal"><button class="sj-btn" type="button" data-today style="flex:0 0 auto;padding:9px 14px">Hari ini</button></div>
<canvas class="sj-canvas"></canvas>
<div class="sj-act"><button class="sj-btn" type="button" data-dl>Unduh PNG</button><button class="sj-btn pri" type="button" data-share>Bagikan</button></div></div>`;
    document.body.appendChild(ov);
    const canvas = ov.querySelector("canvas"), input = ov.querySelector("input");
    let parts = null, caption = "";

    async function refresh() {
      const p = deps.getProfile();
      parts = parts || deps.getParts(new Date());
      input.value = iso(parts);
      const times = deps.calc(parts), label = deps.dateLabel(parts);
      const logo = (await loadImg("logo-masjid.png")) || (await loadImg(p.logo_url));
      // Foto yang sama dengan kolom sapaan Dashboard: foto unggahan pengurus, atau bawaan banner-masjid.jpg
      const photo = (await loadImg(p.banner_url)) || (await loadImg("banner-masjid.jpg"));
      await loadArabFont();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      draw(canvas, { profile: p, times, dateLabel: label, hijri: hijriOf(parts), logo, photo, fmt: deps.fmt });
      caption = `Jadwal Sholat ${p.name || "Masjid"}\n${label}\n` +
        MAIN.map(([n, k]) => `${n} ${deps.fmt(times[k])}`).join("\n") + "\nWIB\n\n" + AYAT_AR + "\n" + AYAT_ID + " (" + AYAT_REF + ")";
    }
    const close = () => { ov.hidden = true; };
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector(".sj-x").onclick = close;
    input.onchange = () => { const [y, m, d] = input.value.split("-").map(Number); if (y) { parts = { year: y, month: m, day: d }; refresh(); } };
    ov.querySelector("[data-today]").onclick = () => { parts = deps.getParts(new Date()); refresh(); };
    const blob = () => new Promise((r) => canvas.toBlob(r, "image/png"));
    const fname = () => `jadwal-sholat-${iso(parts)}.png`;
    ov.querySelector("[data-dl]").onclick = async () => {
      const b = await blob(); if (!b) return deps.toast("Gambar tidak dapat dibuat.");
      const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = fname(); a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    };
    ov.querySelector("[data-share]").onclick = async () => {
      const b = await blob(); if (!b) return deps.toast("Gambar tidak dapat dibuat.");
      const file = new File([b], fname(), { type: "image/png" });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text: caption });
        else if (navigator.share) await navigator.share({ text: caption });
        else { ov.querySelector("[data-dl]").click(); deps.toast("Perangkat ini tidak mendukung share langsung; gambar diunduh."); }
      } catch (e) { if (e.name !== "AbortError") deps.toast("Gagal membagikan jadwal."); }
    };
    function open() { parts = deps.getParts(new Date()); ov.hidden = false; refresh(); }
    const t = document.getElementById(deps.triggerId || "shareJadwalBtn");
    if (t) t.addEventListener("click", open);
    return { open, refresh };
  }

  window.ShareJadwal = { init, draw };
})();
