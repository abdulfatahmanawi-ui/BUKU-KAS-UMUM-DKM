/* Pamflet Kegiatan — kartu gambar (PNG) 1080x1350 dengan identitas masjid dari profil. Gaya sama dengan kartu Jadwal Sholat.
   Dipakai lewat PamfletKegiatan.init({ getProfile, toast }) lalu PamfletKegiatan.open(kegiatan). Tanpa library tambahan. */
(function () {
  "use strict";
  const W = 1080, H = 1350, GOLD = "#e3c77d", HEAD_H = 196, TOP0 = 24;
  const FONT = "Inter, 'DM Sans', Arial, sans-serif";
  const BULAN_H = ["Muharram", "Safar", "Rabiulawal", "Rabiulakhir", "Jumadilawal", "Jumadilakhir", "Rajab", "Syaban", "Ramadan", "Syawal", "Zulkaidah", "Zulhijah"];

  const toUtc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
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
  const hhmm = (t) => String(t || "").slice(0, 5);
  function waktuLabel(k) {
    const a = hhmm(k.jam_mulai), b = hhmm(k.jam_selesai);
    if (!a) return "Waktu menyusul";
    return b ? `${a} – ${b} WIB` : `${a} WIB – selesai`;
  }

  function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function font(c, size, weight) { c.font = `${weight || 400} ${size}px ${FONT}`; }
  function fit(c, text, maxW, size, weight, min) { while (size > (min || 18)) { font(c, size, weight); if (c.measureText(text).width <= maxW) break; size -= 2; } return size; }
  function wrap(c, text, maxW, maxLines) {
    const out = [];
    for (const para of String(text).split(/\n+/)) {
      const words = para.split(/\s+/).filter(Boolean); let line = "";
      for (const w of words) { const t = line ? line + " " + w : w; if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
      if (line) out.push(line);
    }
    if (out.length > maxLines) { const cut = out.slice(0, maxLines); let last = cut[maxLines - 1]; while (last && c.measureText(last + "…").width > maxW) last = last.slice(0, -1); cut[maxLines - 1] = last.trimEnd() + "…"; return cut; }
    return out;
  }
  function loadImg(src) { return new Promise((res) => { if (!src) return res(null); const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }

  function drawPhoto(c, img, drop) {
    if (!img) return;
    const x = 28, y = TOP0 + HEAD_H, w = W - 56, h = H - 28 - y;
    const off = document.createElement("canvas"); off.width = w; off.height = h;
    const o = off.getContext("2d");
    const s = Math.min(1, w / img.naturalWidth), iw = img.naturalWidth * s, ih = img.naturalHeight * s;
    o.drawImage(img, (w - iw) / 2, h - ih + (drop || 0), iw, ih);
    o.globalCompositeOperation = "destination-in";
    const t0 = Math.max(0, h - ih + (drop || 0)), m = o.createLinearGradient(0, t0, 0, h);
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
    const c = canvas.getContext("2d"), p = d.profile || {}, k = d.kegiatan || {}, cx = W / 2;
    c.textAlign = "center"; c.textBaseline = "alphabetic";
    const bg = c.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, "#092d23"); bg.addColorStop(0.55, "#104936"); bg.addColorStop(1, "#176044");
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(227,199,125,.10)"; c.lineWidth = 2;
    [[W - 40, 120, 230], [W - 40, 120, 290], [60, H - 90, 200]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); });
    const hasSpeaker = !!(k.pembicara && String(k.pembicara).trim());
    drawPhoto(c, d.photo, 0);

    // Header (sama dengan kartu Jadwal Sholat)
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
    if (d.logo) { const s = Math.max((lr * 2) / d.logo.naturalWidth, (lr * 2) / d.logo.naturalHeight), w = d.logo.naturalWidth * s, h = d.logo.naturalHeight * s; c.drawImage(d.logo, lx - w / 2, hy - h / 2, w, h); }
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

    // Ukur blok isi (INFO KEGIATAN + judul + kartu) lalu tengahkan secara vertikal
    // di antara header dan bagian bawah (jarak atas = jarak bawah). Bila ada keterangan, tetap dari atas.
    const tW = W - 200; let tsz = 78, lines = [];
    for (; tsz >= 44; tsz -= 4) { font(c, tsz, 800); lines = wrap(c, k.judul || "", tW, 3); if (lines.length <= 2 || (tsz <= 52 && lines.length <= 3)) break; }
    font(c, tsz, 800); lines = wrap(c, k.judul || "", tW, 3);
    const tlh = Math.round(tsz * 1.14);
    const nRows = hasSpeaker ? 4 : 3;
    // Tinggi kartu menyesuaikan jumlah kartu: sedikit kartu = lebih tinggi, banyak kartu = lebih pendek
    const ch = nRows <= 3 ? 118 : 96, gap = nRows <= 3 ? 16 : 12;
    const hasDesc = !!String(k.keterangan || "").trim(), hasKontak = !!String(k.kontak || "").trim();
    const base0 = top0 + HEAD_H + 62;
    const relEnd = 22 + tsz * 0.85 + (lines.length - 1) * tlh + 28 + 30 + nRows * (ch + gap) - gap;
    const blockH = 26 + relEnd, areaTop = top0 + HEAD_H, areaBottom = (hasKontak ? H - 62 - 46 : H - 62) - 30;
    const shift = hasDesc ? 0 : Math.max(0, Math.round((areaBottom - areaTop - blockH) / 2 - (base0 - 26 - areaTop)));

    // Judul pamflet
    let y = base0 + shift; c.fillStyle = GOLD; font(c, 26, 700);
    if ("letterSpacing" in c) c.letterSpacing = "5px";
    c.fillText("INFO KEGIATAN", cx, y);
    if ("letterSpacing" in c) c.letterSpacing = "0px";

    // Nama kegiatan (maks. 3 baris, ukuran menyesuaikan)
    y += 22 + tsz * 0.85; c.fillStyle = "#fff"; font(c, tsz, 800);
    lines.forEach((l, i) => c.fillText(l, cx, y + i * tlh));
    y += (lines.length - 1) * tlh + 28;
    c.fillStyle = GOLD; c.fillRect(cx - 60, y, 120, 3); y += 30;

    // Kotak info
    const rows = [["TANGGAL", d.dateLabel, d.hijri], ["WAKTU", d.waktu, ""], ["TEMPAT", k.tempat || "Masjid Jami' Al-Ikhlas", ""]];
    if (hasSpeaker) rows.push(["PEMBICARA", String(k.pembicara).trim(), ""]);
    const bx = 90, bw = W - 180;
    rows.forEach(([label, val, extra], i) => {
      const top = y + i * (ch + gap);
      c.fillStyle = "rgba(6,34,26,.58)"; rrect(c, bx, top, bw, ch, 20); c.fill();
      c.strokeStyle = "rgba(227,199,125,.42)"; c.lineWidth = 2; c.stroke();
      c.fillStyle = GOLD; rrect(c, bx, top + ch * 0.19, 6, ch * 0.62, 3); c.fill();
      c.textAlign = "left"; c.fillStyle = GOLD; font(c, 19, 700);
      if ("letterSpacing" in c) c.letterSpacing = "4px";
      c.fillText(label, bx + 36, top + Math.round(ch * 0.34));
      if ("letterSpacing" in c) c.letterSpacing = "0px";
      if (extra) { c.textAlign = "right"; c.fillStyle = "rgba(255,255,255,.78)"; font(c, 21, 400); c.fillText(extra, bx + bw - 30, top + Math.round(ch * 0.34)); c.textAlign = "left"; }
      c.fillStyle = "#fff"; const vs = fit(c, val, bw - 70, nRows <= 3 ? 42 : 38, 700, 22); font(c, vs, 700); c.fillText(val, bx + 36, top + Math.round(ch * 0.79));
    });
    c.textAlign = "center";
    y += rows.length * (ch + gap) + 6;

    // Keterangan (sisa ruang), kontak, penutup
    const footY = H - 62, contactY = footY - 46;
    const desc = String(k.keterangan || "").trim(), kontak = String(k.kontak || "").trim();
    const bottomLimit = (kontak ? contactY - 34 : footY - 40);
    if (desc) {
      let dsz = 28, dl = [];
      for (; dsz >= 20; dsz -= 2) { font(c, dsz, 400); dl = wrap(c, desc, bw - 40, 8); const need = dl.length * Math.round(dsz * 1.4); if (y + dsz + need <= bottomLimit) break; }
      const dlh = Math.round(dsz * 1.4), maxL = Math.max(1, Math.floor((bottomLimit - y - dsz * 0.2) / dlh));
      font(c, dsz, 400); dl = wrap(c, desc, bw - 40, Math.min(8, maxL));
      c.fillStyle = "rgba(255,255,255,.92)";
      dl.forEach((l, i) => c.fillText(l, cx, y + dsz + i * dlh));
    }
    if (kontak) {
      c.fillStyle = GOLD; font(c, fit(c, "Informasi: " + kontak, W - 200, 28, 700, 20), 700);
      c.fillText("Informasi: " + kontak, cx, contactY);
    }
    footSite(c, "Mari hadir dan ramaikan Masjid Jami' Al-Ikhlas", cx, footY, 21, "rgba(255,255,255,.78)");

    // Bingkai emas ganda (paling atas)
    c.strokeStyle = "rgba(227,199,125,.9)"; c.lineWidth = 3; rrect(c, 24, 24, W - 48, H - 48, 30); c.stroke();
    c.strokeStyle = "rgba(227,199,125,.38)"; c.lineWidth = 1.5; rrect(c, 36, 36, W - 72, H - 72, 22); c.stroke();
    [[33, 33], [W - 33, 33], [33, H - 33], [W - 33, H - 33]].forEach(([x, y2]) => { c.save(); c.translate(x, y2); c.rotate(Math.PI / 4); c.fillStyle = GOLD; c.fillRect(-5, -5, 10, 10); c.restore(); });
  }

  function injectCss() {
    if (document.getElementById("pkCss")) return;
    const s = document.createElement("style"); s.id = "pkCss";
    s.textContent = `.pk-ov{position:fixed;inset:0;z-index:9999;background:rgba(8,30,23,.72);display:flex;align-items:center;justify-content:center;padding:14px}
.pk-ov[hidden]{display:none}
.pk-box{background:#fff;border-radius:18px;width:min(520px,100%);max-height:96vh;overflow:auto;padding:16px;box-shadow:0 24px 60px rgba(0,0,0,.35)}
.pk-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.pk-head strong{font-size:16px;color:#104936}
.pk-x{border:0;background:#eef3ef;border-radius:50%;width:32px;height:32px;font-size:18px;cursor:pointer}
.pk-canvas{width:100%;height:auto;display:block;border-radius:12px;background:#104936}
.pk-act{display:flex;gap:8px;margin-top:12px}
.pk-btn{flex:1;padding:12px;border-radius:12px;border:1px solid #104936;background:#fff;color:#104936;font-weight:700;cursor:pointer}
.pk-btn.pri{background:#104936;color:#fff}`;
    document.head.appendChild(s);
  }

  let ov, canvas, deps, current = null, caption = "";
  function ensure() {
    if (ov) return;
    injectCss();
    ov = document.createElement("div"); ov.className = "pk-ov"; ov.hidden = true;
    ov.innerHTML = `<div class="pk-box" role="dialog" aria-modal="true" aria-label="Pamflet kegiatan">
<div class="pk-head"><strong>Pamflet Kegiatan</strong><button class="pk-x" type="button" aria-label="Tutup">×</button></div>
<canvas class="pk-canvas"></canvas>
<div class="pk-act"><button class="pk-btn" type="button" data-dl>Unduh PNG</button><button class="pk-btn pri" type="button" data-share>Bagikan</button></div></div>`;
    document.body.appendChild(ov);
    canvas = ov.querySelector("canvas");
    const close = () => { ov.hidden = true; };
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector(".pk-x").onclick = close;
    const blob = () => new Promise((r) => canvas.toBlob(r, "image/png"));
    const fname = () => `pamflet-${String((current && current.judul) || "kegiatan").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "kegiatan"}.png`;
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
      } catch (e) { if (e.name !== "AbortError") deps.toast("Gagal membagikan pamflet."); }
    };
  }

  async function open(k) {
    ensure(); current = k; ov.hidden = false;
    const p = (deps.getProfile && deps.getProfile()) || {};
    const logo = (await loadImg("logo-masjid.png")) || (await loadImg(p.logo_url));
    const photo = (await loadImg(p.banner_url)) || (await loadImg("banner-masjid.jpg"));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const label = dateLabel(k.tanggal), waktu = waktuLabel(k);
    draw(canvas, { profile: p, kegiatan: k, dateLabel: label, hijri: hijriOf(k.tanggal), waktu, logo, photo });
    caption = `${k.judul}\n${label}\n${waktu}\nTempat: ${k.tempat || "Masjid Jami' Al-Ikhlas"}` +
      (k.pembicara ? `\nPembicara: ${k.pembicara}` : "") + (k.keterangan ? `\n\n${k.keterangan}` : "") + (k.kontak ? `\n\nInformasi: ${k.kontak}` : "") +
      `\n\n${p.name || "Masjid Jami' Al-Ikhlas"}`;
  }
  function init(d) { deps = d; }
  window.PamfletKegiatan = { init, open, draw, waktuLabel, dateLabel };
})();
