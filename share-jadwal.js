/* Share Jadwal Sholat Harian — kartu gambar (PNG) dengan identitas masjid dari profil.
   Dipakai lewat ShareJadwal.init({...}) dari app.js. Tanpa library tambahan. */
(function () {
  "use strict";
  const W = 1080, H = 1350, GOLD = "#e3c77d";
  const FONT = "Inter, 'DM Sans', Arial, sans-serif";
  const MAIN = [["Subuh", "subuh"], ["Dzuhur", "dzuhur"], ["Ashar", "ashar"], ["Maghrib", "maghrib"], ["Isya", "isya"]];
  const EXTRA = [["Imsak", "imsak"], ["Terbit", "terbit"], ["Duha", "duha"]];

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

  function draw(canvas, d) {
    canvas.width = W; canvas.height = H;
    const c = canvas.getContext("2d"), p = d.profile || {}, cx = W / 2;
    c.textAlign = "center"; c.textBaseline = "alphabetic";

    const bg = c.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, "#092d23"); bg.addColorStop(0.55, "#104936"); bg.addColorStop(1, "#176044");
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(227,199,125,.10)"; c.lineWidth = 2;
    [[W - 40, 120, 230], [W - 40, 120, 290], [60, H - 90, 200]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); });
    c.strokeStyle = "rgba(227,199,125,.65)"; c.lineWidth = 3;
    rrect(c, 28, 28, W - 56, H - 56, 34); c.stroke();

    // Logo
    const ly = 168, lr = 86;
    c.fillStyle = "#fff"; c.beginPath(); c.arc(cx, ly, lr, 0, 7); c.fill();
    c.strokeStyle = GOLD; c.lineWidth = 4; c.stroke();
    if (d.logo) {
      const s = Math.min((lr * 2 - 22) / d.logo.naturalWidth, (lr * 2 - 22) / d.logo.naturalHeight);
      const w = d.logo.naturalWidth * s, h = d.logo.naturalHeight * s;
      c.drawImage(d.logo, cx - w / 2, ly - h / 2, w, h);
    }

    // Identitas masjid (dari profil)
    c.fillStyle = "#fff";
    font(c, fit(c, p.name || "Masjid", 900, 58, 800), 800);
    c.fillText(p.name || "Masjid", cx, 328);
    font(c, 28, 400); c.fillStyle = "rgba(255,255,255,.82)";
    const addr = [p.address, p.village, p.district, p.regency].map((v) => String(v || "").trim()).filter(Boolean).join(", ");
    let y = 376;
    wrap(c, addr, 880, 2).forEach((l) => { c.fillText(l, cx, y); y += 38; });
    const contact = [p.phone && "Telp. " + p.phone, p.email].filter(Boolean).join("  ·  ");
    if (contact) { y += 4; c.fillStyle = GOLD; font(c, fit(c, contact, 880, 26, 500), 500); c.fillText(contact, cx, y); y += 30; }

    // Pemisah
    y = Math.max(y + 18, 478);
    c.strokeStyle = "rgba(227,199,125,.55)"; c.lineWidth = 2;
    c.beginPath(); c.moveTo(150, y); c.lineTo(cx - 24, y); c.moveTo(cx + 24, y); c.lineTo(W - 150, y); c.stroke();
    c.fillStyle = GOLD; c.save(); c.translate(cx, y); c.rotate(Math.PI / 4); c.fillRect(-8, -8, 16, 16); c.restore();

    // Judul + tanggal
    y += 62; c.fillStyle = GOLD; font(c, 26, 700);
    if ("letterSpacing" in c) c.letterSpacing = "5px";
    c.fillText("JADWAL SHOLAT HARIAN", cx, y);
    if ("letterSpacing" in c) c.letterSpacing = "0px";
    y += 58; c.fillStyle = "#fff"; font(c, fit(c, d.dateLabel, 900, 46, 800), 800); c.fillText(d.dateLabel, cx, y);
    if (d.hijri) { y += 42; c.fillStyle = "rgba(255,255,255,.75)"; font(c, 28, 400); c.fillText(d.hijri, cx, y); }

    // Lima waktu utama
    y += 38; const ch = 84, gap = 12;
    MAIN.forEach(([label, key], i) => {
      const top = y + i * (ch + gap);
      c.fillStyle = "rgba(255,255,255,.09)"; rrect(c, 90, top, W - 180, ch, 22); c.fill();
      c.strokeStyle = "rgba(227,199,125,.35)"; c.lineWidth = 2; c.stroke();
      c.fillStyle = GOLD; rrect(c, 90, top + 18, 6, ch - 36, 3); c.fill();
      c.textAlign = "left"; c.fillStyle = "#fff"; font(c, 38, 700); c.fillText(label, 124, top + 56);
      c.textAlign = "right"; font(c, 50, 800); c.fillText(d.fmt(d.times[key]), W - 124, top + 59);
    });
    c.textAlign = "center";

    // Waktu tambahan
    const ey = y + 5 * (ch + gap) + 6, bw = (W - 180 - 32) / 3;
    EXTRA.forEach(([label, key], i) => {
      const x = 90 + i * (bw + 16);
      c.fillStyle = "rgba(0,0,0,.18)"; rrect(c, x, ey, bw, 70, 18); c.fill();
      c.fillStyle = "rgba(255,255,255,.7)"; font(c, 22, 500); c.fillText(label, x + bw / 2, ey + 27);
      c.fillStyle = GOLD; font(c, 30, 700); c.fillText(d.fmt(d.times[key]), x + bw / 2, ey + 58);
    });

    c.fillStyle = "rgba(255,255,255,.6)"; font(c, 21, 400);
    c.fillText("Waktu Indonesia Barat (WIB) · dihitung dari koordinat masjid", cx, H - 62);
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
      const logo = (await loadImg(p.logo_url)) || (await loadImg("logo-masjid.png"));
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      draw(canvas, { profile: p, times, dateLabel: label, hijri: hijriOf(parts), logo, fmt: deps.fmt });
      caption = `Jadwal Sholat ${p.name || "Masjid"}\n${label}\n` +
        MAIN.map(([n, k]) => `${n} ${deps.fmt(times[k])}`).join("\n") + "\nWIB";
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
