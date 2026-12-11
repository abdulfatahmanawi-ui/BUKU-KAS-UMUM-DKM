/* Kartu Jadwal Sholat Jumat (satu hari) — gaya sama dengan kartu Jadwal Sholat Harian (PNG).
   Dipakai lewat JadwalJumatHarian.init({ getProfile, getRow("YYYY-MM-DD"), toast, triggerId }). Tanpa library tambahan. */
(function () {
  "use strict";
  const W = 1080, H = 1350, GOLD = "#e3c77d", HEAD_H = 196;
  const FONT = "Inter, 'DM Sans', Arial, sans-serif";
  const BULAN_H = ["Muharram", "Safar", "Rabiulawal", "Rabiulakhir", "Jumadilawal", "Jumadilakhir", "Rajab", "Syaban", "Ramadan", "Syawal", "Zulkaidah", "Zulhijah"];

  const toUtc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
  const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const nextFriday = (iso) => { const d = toUtc(iso); d.setUTCDate(d.getUTCDate() + ((5 - d.getUTCDay() + 7) % 7)); return d.toISOString().slice(0, 10); };
  const dateLabel = (iso) => new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(toUtc(iso));

  function hijriOf(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    if (window.HijriNU) { const h = window.HijriNU.of(y, m, d); if (h) return `${h.d} ${BULAN_H[h.m - 1]} ${h.y} H`; }
    const dt = toUtc(iso);
    for (const cal of ["islamic-umalqura", "islamic"]) {
      try {
        const v = Object.fromEntries(new Intl.DateTimeFormat("en-u-ca-" + cal + "-nu-latn", { day: "numeric", month: "numeric", year: "numeric", timeZone: "Asia/Jakarta" }).formatToParts(dt).map((x) => [x.type, x.value]));
        const mm = parseInt(v.month, 10), yy = parseInt(v.year, 10);
        if (mm >= 1 && mm <= 12 && yy > 1000) return `${parseInt(v.day, 10)} ${BULAN_H[mm - 1]} ${yy} H`;
      } catch (e) {}
    }
    return "";
  }

  // Imam & khatib digabung: bila orangnya sama tampil satu nama, bila beda tampil "Khatib / Imam".
  const gabung = (a, b) => { const x = String(a || "").trim(), y = String(b || "").trim(); return x && y && x.toLowerCase() !== y.toLowerCase() ? `${x} / ${y}` : x || y; };
  function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function font(c, size, weight) { c.font = `${weight || 400} ${size}px ${FONT}`; }
  function fit(c, text, maxW, size, weight) { while (size > 18) { font(c, size, weight); if (c.measureText(text).width <= maxW) break; size -= 2; } return size; }
  function wrap(c, text, maxW, maxLines) {
    const words = String(text).split(/\s+/).filter(Boolean), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines.slice(0, maxLines);
  }

  function drawPhoto(c, img) {
    if (!img) return;
    const x = 28, y = 24 + HEAD_H, w = W - 56, h = H - 28 - y;
    const off = document.createElement("canvas"); off.width = w; off.height = h;
    const o = off.getContext("2d");
    const s = Math.min(1, w / img.naturalWidth), iw = img.naturalWidth * s, ih = img.naturalHeight * s; // lebar mengikuti kartu, tidak diperbesar
    o.drawImage(img, (w - iw) / 2, h - ih, iw, ih);
    o.globalCompositeOperation = "destination-in";
    const t0 = Math.max(0, h - ih), m = o.createLinearGradient(0, t0, 0, h);
    m.addColorStop(0, "rgba(0,0,0,0)"); m.addColorStop(0.28, "rgba(0,0,0,1)"); m.addColorStop(1, "rgba(0,0,0,1)");
    o.fillStyle = m; o.fillRect(0, t0, w, h - t0);
    o.globalCompositeOperation = "destination-out"; o.fillRect(0, 0, w, t0); o.globalCompositeOperation = "source-over";
    c.save(); rrect(c, x, y - 1, w, h + 1, 0); c.clip(); c.globalAlpha = 0.32; c.drawImage(off, x, y); c.restore();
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
    const bg = c.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, "#092d23"); bg.addColorStop(0.55, "#104936"); bg.addColorStop(1, "#176044");
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(227,199,125,.10)"; c.lineWidth = 2;
    [[W - 40, 120, 230], [W - 40, 120, 290], [60, H - 90, 200]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); });
    drawPhoto(c, d.photo);
    
    // Header (sama dengan kartu Jadwal Jumat Sebulan): emerald tua, logo bercincin emas ganda, identitas DKM
    const top0 = 24, hy = top0 + HEAD_H / 2;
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

    // Judul + tanggal
    let y = 24 + HEAD_H + 64; c.fillStyle = GOLD; font(c, 26, 700);
    if ("letterSpacing" in c) c.letterSpacing = "5px";
    c.fillText("JADWAL SHOLAT JUMAT", cx, y);
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    y += 58; c.fillStyle = "#fff"; font(c, fit(c, d.dateLabel, 900, 46, 800), 800); c.fillText(d.dateLabel, cx, y);
    if (d.hijri) { y += 42; c.fillStyle = "rgba(255,255,255,.8)"; font(c, 28, 400); c.fillText(d.hijri, cx, y); }

    // Tiga petugas
    y += 36; const ch = 224, gap = 18;
    [["Imam & Khatib", d.imamKhatib], ["Muadzin & Bilal", d.muadzin]].forEach(([label, val], i) => {
      const top = y + i * (ch + gap);
      c.fillStyle = "rgba(6,34,26,.52)"; rrect(c, 90, top, W - 180, ch, 22); c.fill();
      c.strokeStyle = "rgba(227,199,125,.42)"; c.lineWidth = 2; c.stroke();
      c.fillStyle = GOLD; rrect(c, 90, top + 28, 6, ch - 56, 3); c.fill();
      c.textAlign = "left"; c.fillStyle = GOLD; font(c, 26, 700);
      if ("letterSpacing" in c) c.letterSpacing = "5px";
      c.fillText(label.toUpperCase(), 130, top + 58);
      if ("letterSpacing" in c) c.letterSpacing = "0px";
      const has = val && String(val).trim(), mw = W - 180 - 80;
      if (!has) { c.fillStyle = "rgba(255,255,255,.45)"; font(c, 44, 700); c.fillText("Belum dijadwalkan", 130, top + ch / 2 + 40); return; }
      c.fillStyle = "#fff";
      let size = 56; font(c, size, 800);
      let lines = wrap(c, val, mw, 2);
      if (lines.length > 1) { size = 44; font(c, size, 800); lines = wrap(c, val, mw, 2); }
      const lh = size + 8, sy = top + 58 + (ch - 58 - lines.length * lh) / 2 + size * 0.85;
      lines.forEach((l, j) => c.fillText(l, 130, sy + j * lh));
    });
    c.textAlign = "center";

    // Ayat: QS. Al-Jumu'ah 9 (font Amiri Quran, sama dengan kartu Jadwal Sholat Harian)
    const vTop = y + 2 * ch + gap + 22, vBot = H - 92;
    if (window.AyatCard) window.AyatCard.draw(c, { x: 90, y: vTop, w: W - 180, h: vBot - vTop, cx, maxAr: 46, maxIdLines: 3 });

    c.fillStyle = "rgba(255,255,255,.78)"; font(c, 21, 400);
    footSite(c, "Jadwal dapat berubah sewaktu-waktu", cx, H - 62, 21, "rgba(255,255,255,.78)");

    // Bingkai emas ganda (paling atas), sama dengan kartu sebulan
    c.strokeStyle = "rgba(227,199,125,.9)"; c.lineWidth = 3; rrect(c, 24, 24, W - 48, H - 48, 30); c.stroke();
    c.strokeStyle = "rgba(227,199,125,.38)"; c.lineWidth = 1.5; rrect(c, 36, 36, W - 72, H - 72, 22); c.stroke();
    [[33, 33], [W - 33, 33], [33, H - 33], [W - 33, H - 33]].forEach(([x, y2]) => { c.save(); c.translate(x, y2); c.rotate(Math.PI / 4); c.fillStyle = GOLD; c.fillRect(-5, -5, 10, 10); c.restore(); });
  }

  function loadImg(src) { return new Promise((res) => { if (!src) return res(null); const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }

  function injectCss() {
    if (document.getElementById("sjhCss")) return;
    const s = document.createElement("style"); s.id = "sjhCss";
    s.textContent = `.sjh-ov{position:fixed;inset:0;z-index:9999;background:rgba(8,30,23,.72);display:flex;align-items:center;justify-content:center;padding:14px}
.sjh-ov[hidden]{display:none}
.sjh-box{background:#fff;border-radius:18px;width:min(520px,100%);max-height:96vh;overflow:auto;padding:16px;box-shadow:0 24px 60px rgba(0,0,0,.35)}
.sjh-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.sjh-head strong{font-size:16px;color:#104936}
.sjh-x{border:0;background:#eef3ef;border-radius:50%;width:32px;height:32px;font-size:18px;cursor:pointer}
.sjh-date{display:flex;gap:8px;margin-bottom:10px}
.sjh-date input{flex:1;padding:9px 10px;border:1px solid #dfe6e0;border-radius:10px}
.sjh-canvas{width:100%;height:auto;display:block;border-radius:12px;background:#104936}
.sjh-act{display:flex;gap:8px;margin-top:12px}
.sjh-btn{flex:1;padding:12px;border-radius:12px;border:1px solid #104936;background:#fff;color:#104936;font-weight:700;cursor:pointer}
.sjh-btn.pri{background:#104936;color:#fff}`;
    document.head.appendChild(s);
  }

  // deps: getProfile(), getRow("YYYY-MM-DD") -> {khatib, imam, muadzin} | null, toast(msg), triggerId
  function init(deps) {
    injectCss();
    const ov = document.createElement("div"); ov.className = "sjh-ov"; ov.hidden = true;
    ov.innerHTML = `<div class="sjh-box" role="dialog" aria-modal="true" aria-label="Bagikan jadwal sholat Jumat">
<div class="sjh-head"><strong>Bagikan Jadwal Sholat Jumat</strong><button class="sjh-x" type="button" aria-label="Tutup">×</button></div>
<div class="sjh-date"><input type="date" aria-label="Tanggal Jumat"><button class="sjh-btn" type="button" data-now style="flex:0 0 auto;padding:9px 14px">Jumat ini</button></div>
<canvas class="sjh-canvas"></canvas>
<div class="sjh-act"><button class="sjh-btn" type="button" data-dl>Unduh PNG</button><button class="sjh-btn pri" type="button" data-share>Bagikan</button></div></div>`;
    document.body.appendChild(ov);
    const canvas = ov.querySelector("canvas"), input = ov.querySelector("input");
    let iso = null, caption = "";

    async function refresh() {
      const p = deps.getProfile() || {};
      input.value = iso;
      const r = deps.getRow(iso) || {}, label = dateLabel(iso);
      const logo = (await loadImg("logo-masjid.png")) || (await loadImg(p.logo_url));
      const photo = (await loadImg(p.banner_url)) || (await loadImg("banner-masjid.jpg"));
      if (window.AyatCard) await window.AyatCard.loadFont();
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      draw(canvas, { profile: p, dateLabel: label, hijri: hijriOf(iso), logo, photo, imamKhatib: gabung(r.khatib, r.imam), muadzin: r.muadzin });
      caption = `Jadwal Sholat Jumat ${p.name || "Masjid"}\n${label}\nImam & Khatib: ${gabung(r.khatib, r.imam) || "-"}\nMuadzin & Bilal: ${r.muadzin || "-"}\n\n${window.AyatCard ? window.AyatCard.AYAT.jumuah9.ar + "\n" + window.AyatCard.AYAT.jumuah9.id + " (" + window.AyatCard.AYAT.jumuah9.ref + ")" : ""}`.trim();
    }
    const close = () => { ov.hidden = true; };
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector(".sjh-x").onclick = close;
    // tanggal yang dipilih selain Jumat otomatis dimajukan ke Jumat berikutnya
    input.onchange = () => { if (input.value) { iso = nextFriday(input.value); refresh(); } };
    ov.querySelector("[data-now]").onclick = () => { iso = nextFriday(todayIso()); refresh(); };
    const blob = () => new Promise((r) => canvas.toBlob(r, "image/png"));
    const fname = () => `jadwal-jumat-${iso}.png`;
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
    function open() { iso = nextFriday(todayIso()); ov.hidden = false; refresh(); }
    const t = document.getElementById(deps.triggerId || "jjHariIniBtn");
    if (t) t.addEventListener("click", open);
    return { open, refresh };
  }
  window.JadwalJumatHarian = { init, draw, hijriOf, dateLabel };
})();
