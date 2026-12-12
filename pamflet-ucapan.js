/* Pamflet Ucapan — poster A4 (PNG 1240x1746) dengan latar contoh desain masjid.
   Dipakai: PamfletUcapan.draw(canvas, {profile, ucapan, latar, extra}) ; profile = {address, village, district, regency, phone, email}
   ucapan = {pembuka, judul, isi, jabatan, nama} ; skala (opsional) = {pembuka, judul, isi, ttd} (1 = otomatis). Tanpa library tambahan. */
(function () {
  "use strict";
  const BW = 1013, BH = 1426, W = 1240, H = Math.round(BH * 1240 / BW), S = W / BW; // kerja di ruang 1013x1426
  const FONT = "Poppins, Inter, 'DM Sans', Arial, sans-serif";
  const INK = "#0d1f17", GREEN = "#0b5a3a", GOLD = "#b8892b";

  const PRESETS = {
    fitri: { label: "Idul Fitri", pembuka: "Keluarga Besar DKM Masjid Jami' Al-Ikhlas Mengucapkan", judul: "Selamat Hari Raya Idul Fitri 1448 H", isi: "Taqabbalallahu minna wa minkum, shiyamana wa shiyamakum. Mohon maaf lahir dan batin. Semoga Allah menerima amal ibadah kita dan mempertemukan kita kembali dengan Ramadan yang akan datang." },
    adha: { label: "Idul Adha", pembuka: "Keluarga Besar DKM Masjid Jami' Al-Ikhlas Mengucapkan", judul: "Selamat Hari Raya Idul Adha 1447 H", isi: "Semoga semangat berkurban dan keikhlasan Nabi Ibrahim AS menjadi teladan bagi kita semua. Taqabbalallahu minna wa minkum." },
    tahunbaru: { label: "Tahun Baru Islam", pembuka: "Keluarga Besar DKM Masjid Jami' Al-Ikhlas Mengucapkan", judul: "Selamat Tahun Baru Islam 1 Muharram 1448 H", isi: "Semoga di tahun yang baru ini kita semakin dekat kepada Allah SWT, bertambah iman, dan istiqamah dalam kebaikan." },
    ramadan: { label: "Ramadan", pembuka: "Keluarga Besar DKM Masjid Jami' Al-Ikhlas Mengucapkan", judul: "Marhaban Ya Ramadan 1448 H", isi: "Selamat menunaikan ibadah puasa. Mohon maaf lahir dan batin. Semoga Ramadan kali ini membawa keberkahan bagi kita semua." },
    maulid: { label: "Maulid Nabi", pembuka: "Keluarga Besar DKM Masjid Jami' Al-Ikhlas Mengucapkan", judul: "Selamat Memperingati Maulid Nabi Muhammad SAW", isi: "Semoga kita semua mendapat syafaat Rasulullah SAW dan mampu meneladani akhlak beliau dalam kehidupan sehari-hari." },
    isra: { label: "Isra' Mi'raj", pembuka: "Keluarga Besar DKM Masjid Jami' Al-Ikhlas Mengucapkan", judul: "Selamat Memperingati Isra' Mi'raj Nabi Muhammad SAW", isi: "Semoga peringatan ini menambah ketaatan kita dalam menjaga sholat lima waktu." },
    custom: { label: "Ucapan lain", pembuka: "", judul: "", isi: "", jabatan: "", nama: "" }
  };

  const font = (c, sz, w) => { c.font = `${w || 400} ${sz}px ${FONT}`; };
  function wrap(c, text, maxW) {
    const out = [];
    for (const para of String(text || "").split(/\n+/)) {
      let line = "";
      for (const w of para.split(/\s+/).filter(Boolean)) {
        const t = line ? line + " " + w : w;
        if (c.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
      }
      if (line) out.push(line);
    }
    return out;
  }
  // Judul 2 baris: bagi seimbang (hindari satu kata sendirian di baris kedua)
  function balance2(c, lines) {
    if (lines.length !== 2 || /\n/.test(lines.join("\n")) === false) return lines;
    const words = lines.join(" ").split(/\s+/); let best = lines, bw = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(" "), b = words.slice(i).join(" "), w = Math.max(c.measureText(a).width, c.measureText(b).width);
      if (w < bw) { bw = w; best = [a, b]; }
    }
    return best;
  }
  function fitLine(c, text, maxW, sz, w, min) { while (sz > (min || 14)) { font(c, sz, w); if (c.measureText(text).width <= maxW) break; sz -= 1; } return sz; }
  function glowText(c, t, x, y, fill) {
    c.save(); c.lineJoin = "round"; c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 7; c.strokeText(t, x, y); c.restore();
    c.fillStyle = fill; c.fillText(t, x, y);
  }

  // Ikon garis sederhana (amplop, telepon, globe)
  function icon(c, kind, x, y, s, color) {
    c.save(); c.strokeStyle = color; c.lineWidth = 2.4; c.lineJoin = "round"; c.lineCap = "round"; c.translate(x, y);
    if (kind === "mail") {
      c.strokeRect(-s / 2, -s * 0.34, s, s * 0.68);
      c.beginPath(); c.moveTo(-s / 2, -s * 0.34); c.lineTo(0, s * 0.06); c.lineTo(s / 2, -s * 0.34); c.stroke();
    } else if (kind === "phone") {
      c.beginPath(); c.moveTo(-s * .38, -s * .5);
      c.quadraticCurveTo(-s * .62, -s * .2, -s * .1, s * .28); c.quadraticCurveTo(s * .3, s * .62, s * .5, s * .4);
      c.lineTo(s * .38, s * .12); c.lineTo(s * .16, s * .2); c.quadraticCurveTo(-s * .1, s * .02, -s * .22, -s * .22);
      c.lineTo(-s * .1, -s * .4); c.closePath(); c.stroke();
    } else {
      const r = s / 2; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
      c.beginPath(); c.ellipse(0, 0, r * .42, r, 0, 0, 7); c.stroke();
      c.beginPath(); c.moveTo(-r, 0); c.lineTo(r, 0); c.stroke();
    }
    c.restore();
  }
  // Tiga kontak bawah: ukuran huruf SAMA, lebar menyesuaikan isi, jarak antaritem rata
  function footRow(c, items, y) {
    items = items.filter((i) => i.text);
    if (!items.length) return;
    const is = 24, gap = 10, left = 44, right = BW - 44, avail = right - left, minGap = 30;
    let sz = 21;
    const widths = (z) => items.map((i) => { font(c, z, 700); return is + gap + c.measureText(i.text).width; });
    for (; sz > 11; sz--) { const w = widths(sz); if (w.reduce((a, b) => a + b, 0) + minGap * (items.length - 1) <= avail) break; }
    const w = widths(sz), total = w.reduce((a, b) => a + b, 0);
    const sp = items.length > 1 ? Math.min(90, (avail - total) / (items.length - 1)) : 0;
    let x = items.length > 1 ? (BW - (total + sp * (items.length - 1))) / 2 : (BW - total) / 2;
    items.forEach((it, i) => {
      icon(c, it.kind, x + is / 2, y - sz * 0.32, is, GREEN);
      c.textAlign = "left"; font(c, sz, 700); c.fillStyle = INK; c.fillText(it.text, x + is + gap, y);
      x += w[i] + sp;
    });
    c.textAlign = "center";
  }
  function ornament(c, cx, y) {
    c.strokeStyle = GOLD; c.lineWidth = 2; c.beginPath();
    c.moveTo(cx - 150, y); c.lineTo(cx - 18, y); c.moveTo(cx + 18, y); c.lineTo(cx + 150, y); c.stroke();
    c.fillStyle = GOLD; c.save(); c.translate(cx, y); c.rotate(Math.PI / 4); c.fillRect(-6, -6, 12, 12); c.restore();
  }

  function draw(canvas, d) {
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext("2d"), p = d.profile || {}, u = d.ucapan || {};
    c.setTransform(S, 0, 0, S, 0, 0); c.textAlign = "center"; c.textBaseline = "alphabetic";
    if (d.latar) c.drawImage(d.latar, 0, 0, BW, BH); else { c.fillStyle = "#cfe8f5"; c.fillRect(0, 0, BW, BH); }
    const cx = BW / 2;

    // Kop
    c.fillStyle = INK;
    font(c, fitLine(c, "DEWAN KEMAKMURAN MASJID", 700, 26, 700), 700); c.fillText("DEWAN KEMAKMURAN MASJID", cx, 206);
    font(c, fitLine(c, "MASJID JAMI' AL-IKHLAS", 780, 50, 800), 800); c.fillText("MASJID JAMI' AL-IKHLAS", cx, 262);
    const addr = [p.address, p.village, p.district, p.regency].map((v) => String(v || "").trim()).filter(Boolean).join(", ") || "Dusun Pokek RW 04";
    font(c, fitLine(c, addr, 760, 22, 600), 600); c.fillText(addr, cx, 297);

    // Isi ucapan: ukur lalu tengahkan di area langit (y 335–700)
    const top = 372, bottom = 790, maxW = 900;
    const pembuka = String(u.pembuka || "").trim(), judul = String(u.judul || "").trim(), isi = String(u.isi || "").trim();
    const ttd = [String(u.jabatan || "").trim(), String(u.nama || "").trim()].filter(Boolean);
    // Judul diprioritaskan: ukuran terbesar yang muat maks. 2 baris (bila terpaksa 3), lalu isi menyesuaikan sisa ruang
    let sT = 100, tl = [];
    for (; sT >= 52; sT -= 2) { font(c, sT, 800); tl = wrap(c, judul.toUpperCase(), maxW); if (tl.length <= 2) break; }
    if (tl.length > 2) { for (sT = 72; sT >= 44; sT -= 2) { font(c, sT, 800); tl = wrap(c, judul.toUpperCase(), maxW); if (tl.length <= 3) break; } }
    // Cari kombinasi: judul sebesar mungkin, isi tidak lebih kecil dari 80% (turunkan judul bila perlu)
    let L = null;
    // Susun baris + tinggi total untuk satu set ukuran huruf
    const build = (st, sB, sP, sS) => {
      font(c, st, 800); let tl2 = wrap(c, judul.toUpperCase(), maxW); if (!/\n/.test(judul)) tl2 = balance2(c, tl2); const tlh = Math.round(st * 1.12);
      font(c, sB, 500); const bl = wrap(c, isi, maxW - 40);
      font(c, sP, 600); const pl = wrap(c, pembuka, maxW);
      const blh = Math.round(sB * 1.45), plh = Math.round(sP * 1.35), slh = Math.round(sS * 1.4);
      const h = 26 + (pl.length ? pl.length * plh + 10 : 0) + tl2.length * tlh + (bl.length ? 18 + bl.length * blh : 0) + (ttd.length ? 22 + ttd.length * slh + 18 : 0);
      return { sT: st, sB, sP, sS, tl: tl2, bl, pl, tlh, blh, plh, slh, h };
    };
    const lay = (st, kmin) => {
      for (let k = 1; k >= kmin - 0.001; k -= 0.04) {
        const r = build(st, Math.round(26 * k), Math.round(30 * Math.max(k, 0.8)), Math.round(30 * k));
        if (r.h <= bottom - top) return r;
      }
      return null;
    };
    for (let st = sT; st >= 44 && !L; st -= 4) L = lay(st, 0.8);
    if (!L) L = lay(44, 0.4) || lay(44, 0.3);
    // Pengaturan ukuran huruf manual (skala relatif terhadap ukuran otomatis; 1 = otomatis)
    const K = d.skala || {}, kP = +K.pembuka || 1, kJ = +K.judul || 1, kI = +K.isi || 1, kT = +K.ttd || 1;
    if (kP !== 1 || kJ !== 1 || kI !== 1 || kT !== 1) {
      const m = (v, k) => Math.max(10, Math.round(v * k));
      L = build(m(L.sT, kJ), m(L.sB, kI), m(L.sP, kP), m(L.sS, kT));
    }
    const overflow = L.h > bottom - top;
    let y = top + Math.max(0, (bottom - top - L.h) / 2);
    ornament(c, cx, y + 6); y += 30;
    if (L.pl.length) { font(c, L.sP, 600); L.pl.forEach((l) => { y += L.plh; glowText(c, l, cx, y - L.plh * 0.25, INK); }); y += 8; }
    font(c, L.sT, 800); L.tl.forEach((l) => { y += L.tlh; glowText(c, l, cx, y - L.tlh * 0.2, GREEN); });
    if (L.bl.length) { y += 14; font(c, L.sB, 500); L.bl.forEach((l) => { y += L.blh; glowText(c, l, cx, y - L.blh * 0.28, INK); }); }
    if (ttd.length) {
      y += 16; ttd.forEach((l, i) => { y += L.slh; font(c, i === ttd.length - 1 ? L.sS + 6 : L.sS, i === ttd.length - 1 ? 800 : 600); glowText(c, l, cx, y - 6, i === ttd.length - 1 ? GREEN : INK); });
    }

    // Kontak bawah: email | HP | website
    const fy = 1328;
    footRow(c, [
      { kind: "mail", text: String(p.email || "").trim() },
      { kind: "phone", text: String(p.phone || "").trim() },
      { kind: "globe", text: d.website || "alikhlaspokek.my.id" }
    ], fy);
    return { overflow, sizes: { pembuka: L.sP, judul: L.sT, isi: L.sB, ttd: L.sS } };
  }
  window.PamfletUcapan = { draw, PRESETS, W, H };
})();
