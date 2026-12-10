/* Kotak ayat Al-Qur'an untuk kartu gambar (canvas). Font Arab: Amiri Quran (file AmiriQuran-Arabic.woff2 di folder yang sama dengan index.html).
   Dipakai: await AyatCard.loadFont(); AyatCard.draw(ctx, { x, y, w, h, ar, id, ref, cx, fill, maxAr }) */
(function () {
  "use strict";
  const GOLD = "#e3c77d", FONT = "Inter, 'DM Sans', Arial, sans-serif";
  const ARAB = "'Amiri Quran', 'KFGQPC Uthmanic Script HAFS', serif";
  const AYAT = {
    jumuah9: {
      ar: "يَٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُوٓا۟ إِذَا نُودِىَ لِلصَّلَوٰةِ مِن يَوْمِ ٱلْجُمُعَةِ فَٱسْعَوْا۟ إِلَىٰ ذِكْرِ ٱللَّهِ وَذَرُوا۟ ٱلْبَيْعَ ۚ ذَٰلِكُمْ خَيْرٌ لَّكُمْ إِن كُنتُمْ تَعْلَمُونَ",
      id: "Wahai orang-orang yang beriman, apabila (seseorang) telah diseru untuk melaksanakan salat pada hari Jumat, segeralah mengingat Allah dan tinggalkanlah jual beli. Yang demikian itu lebih baik bagimu apabila kamu mengetahui.",
      ref: "QS. Al-Jumu'ah [62]: 9",
    },
  };
  AYAT.baqarah43 = {
    ar: "وَأَقِيمُوا۟ ٱلصَّلَوٰةَ وَءَاتُوا۟ ٱلزَّكَوٰةَ وَٱرْكَعُوا۟ مَعَ ٱلرَّٰكِعِينَ",
    id: "Dan laksanakanlah salat, tunaikanlah zakat, dan rukuklah beserta orang-orang yang rukuk.",
    ref: "QS. Al-Baqarah [2]: 43",
  };
  let fontP = null;
  function loadFont() {
    if (!fontP) {
      fontP = (async () => {
        try {
          let ff = null;
          document.fonts.forEach((f) => { if (String(f.family).replace(/["']/g, "") === "Amiri Quran") ff = f; });
          if (!ff) { ff = new FontFace("Amiri Quran", "url(AmiriQuran-Arabic.woff2)"); document.fonts.add(ff); }
          await ff.load();
        } catch (e) { /* cadangan: font serif bawaan */ }
      })();
    }
    return fontP;
  }
  function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function wrapWords(c, text, maxW) {
    const words = text.split(/\s+/).filter(Boolean), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (c.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  }
  function draw(c, o) {
    const a = o.ayat || AYAT.jumuah9, ar = o.ar || a.ar, id = o.id || a.id, ref = o.ref || a.ref;
    const { x, y, w, h } = o, cx = o.cx || x + w / 2, aw = w - 70, maxLines = o.maxLines || 2;
    c.save();
    c.fillStyle = o.fill || "rgba(6,34,26,.52)"; rrect(c, x, y, w, h, 22); c.fill();
    c.strokeStyle = "rgba(227,199,125,.42)"; c.lineWidth = 2; c.stroke();
    // Terjemahan: dibuat dulu (ukuran tetap), lalu teks Arab disesuaikan dengan sisa tinggi kotak
    const maxId = o.maxIdLines || 3; let isz = 21, idLines;
    for (; isz >= 15; isz -= 1) { c.font = `400 ${isz}px ${FONT}`; idLines = wrapWords(c, "\u201c" + id + "\u201d", aw); if (idLines.length <= maxId) break; }
    const ilh = Math.round(isz * 1.4), idH = 16 + idLines.length * ilh + 8 + 24;
    // Teks Arab: sebesar mungkin yang masih muat dalam maxLines baris dan dalam tinggi kotak
    let asz = o.maxAr || 50, aLines = [ar], alh = 0, tH = 0;
    c.direction = "rtl";
    for (; asz >= 24; asz -= 2) {
      c.font = `400 ${asz}px ${ARAB}`; aLines = wrapWords(c, ar, aw);
      alh = Math.round(asz * 1.75); tH = aLines.length * alh;
      if (aLines.length <= maxLines && tH + idH <= h - 26) break;
    }
    c.direction = "ltr";
    const blockH = tH + idH;
    const bt = y + Math.max(6, (h - blockH) / 2);
    c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.direction = "rtl"; c.font = `400 ${asz}px ${ARAB}`;
    aLines.forEach((l, i) => c.fillText(l, cx, bt + alh * 0.88 + i * alh));
    c.direction = "ltr";
    let ty = bt + tH + 16 + isz;
    c.fillStyle = "rgba(255,255,255,.9)"; c.font = `400 ${isz}px ${FONT}`;
    idLines.forEach((l) => { c.fillText(l, cx, ty); ty += ilh; });
    c.fillStyle = GOLD; c.font = `700 19px ${FONT}`; c.fillText(ref, cx, ty + 4);
    c.restore();
  }
  window.AyatCard = { loadFont, draw, AYAT };
})();
