/* Jadwal > Kegiatan > Ucapan: pamflet ucapan hari besar (poster A4). Tanpa database; semua teks diisi di halaman.
   Email, No HP, dan alamat diambil dari menu Profil masjid. Butuh pamflet-ucapan.js dan ucapan-latar.jpg. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const ctx = () => window.KAS_CTX || {};
  const F = ["Pembuka", "Judul", "Isi", "Jabatan", "Nama"];
  let latar = null, cur = "fitri", timer = 0;

  function loadImg(src) { return new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }
  function loadFont() {
    if (!document.getElementById("ucFont")) {
      const l = document.createElement("link"); l.id = "ucFont"; l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700;800&display=swap"; document.head.appendChild(l);
    }
    return document.fonts && document.fonts.load ? Promise.all([500, 600, 700, 800].map((w) => document.fonts.load(`${w} 20px Poppins`))).catch(() => {}) : Promise.resolve();
  }
  const SK = [["Pembuka", "pembuka"], ["Judul", "judul"], ["Isi", "isi"], ["Ttd", "ttd"]];
  const skala = () => { const o = {}; SK.forEach(([id, k]) => { const el = $("ucSk" + id); o[k] = el ? (+el.value || 100) / 100 : 1; }); return o; };
  const val = (n) => ($("uc" + n) ? $("uc" + n).value : "");
  const data = () => ({ pembuka: val("Pembuka"), judul: val("Judul"), isi: val("Isi"), jabatan: val("Jabatan"), nama: val("Nama") });

  async function render() {
    const cv = $("ucCanvas"); if (!cv || !window.PamfletUcapan) return;
    if (!latar) latar = await loadImg("ucapan-latar.jpg");
    await loadFont();
    const r = window.PamfletUcapan.draw(cv, { profile: ctx().profile || {}, ucapan: data(), latar, skala: skala() });
    SK.forEach(([id]) => { const el = $("ucSk" + id), o = $("ucSkVal" + id); if (el && o) o.textContent = +el.value === 100 ? "Otomatis" : el.value + "%"; });
    const w = $("ucWarn"); if (w) w.hidden = !(r && r.overflow);
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(render, 150); };

  function fill(key) {
    cur = key; const p = window.PamfletUcapan.PRESETS[key] || {};
    $("ucPembuka").value = p.pembuka || ""; $("ucJudul").value = p.judul || ""; $("ucIsi").value = p.isi || "";
    if (p.jabatan !== undefined) $("ucJabatan").value = p.jabatan; if (p.nama !== undefined) $("ucNama").value = p.nama;
    document.querySelectorAll("#ucChips .uc-chip").forEach((b) => b.classList.toggle("is-on", b.dataset.k === key));
    render();
  }
  const blob = () => new Promise((r) => $("ucCanvas").toBlob(r, "image/png"));
  const fname = () => `ucapan-${String(val("Judul") || "pamflet").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "pamflet"}.png`;
  const toast = (m) => ctx().showToast?.(m);

  async function download() {
    const b = await blob(); if (!b) return toast("Gambar tidak dapat dibuat.");
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = fname(); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  async function share() {
    const b = await blob(); if (!b) return toast("Gambar tidak dapat dibuat.");
    const file = new File([b], fname(), { type: "image/png" });
    const text = [val("Judul"), val("Isi")].filter(Boolean).join("\n\n") + "\n\n" + ((ctx().profile && ctx().profile.name) || "Masjid Jami' Al-Ikhlas");
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text });
      else if (navigator.share) await navigator.share({ text });
      else { download(); toast("Perangkat ini tidak mendukung share langsung; gambar diunduh."); }
    } catch (e) { if (e.name !== "AbortError") toast("Gagal membagikan pamflet."); }
  }
  async function print() {
    const b = await blob(); if (!b) return toast("Gambar tidak dapat dibuat.");
    const url = URL.createObjectURL(b);
    const fr = document.createElement("iframe"); fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(fr);
    const d = fr.contentWindow.document; d.open();
    d.write(`<!doctype html><html><head><title>Pamflet Ucapan</title><style>@page{size:A4;margin:0}html,body{margin:0;padding:0}img{display:block;width:210mm;height:297mm}</style></head><body><img src="${url}"></body></html>`);
    d.close();
    const go = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { toast("Cetak tidak tersedia; gunakan Unduh PNG."); } setTimeout(() => { fr.remove(); URL.revokeObjectURL(url); }, 60000); };
    const im = d.querySelector("img"); if (im.complete) go(); else im.onload = go;
  }

  function bind() {
    if (!$("jadwal-ucapan") || !window.PamfletUcapan) return;
    const P = window.PamfletUcapan.PRESETS;
    $("ucChips").innerHTML = Object.keys(P).map((k) => `<button type="button" class="uc-chip" data-k="${k}">${P[k].label}</button>`).join("");
    $("ucChips").addEventListener("click", (e) => { const b = e.target.closest(".uc-chip"); if (b) fill(b.dataset.k); });
    F.forEach((n) => $("uc" + n).addEventListener("input", later));
    document.querySelectorAll("#jadwal-ucapan .uc-step-btn").forEach((b) => b.addEventListener("click", () => {
      const el = $("ucSk" + b.dataset.sk); if (!el) return;
      el.value = Math.min(200, Math.max(50, (+el.value || 100) + (+b.dataset.d))); render();
    }));
    $("ucSkReset") && $("ucSkReset").addEventListener("click", () => { SK.forEach(([id]) => { if ($("ucSk" + id)) $("ucSk" + id).value = 100; }); render(); });
    $("ucDownload").addEventListener("click", download);
    $("ucShare").addEventListener("click", share);
    $("ucPrint").addEventListener("click", print);
    document.addEventListener("kas:page", () => { if (window.location.hash === "#jadwal-ucapan") render(); });
    document.addEventListener("kas:auth", () => { if (window.location.hash === "#jadwal-ucapan") render(); });
    fill(cur);
  }
  document.addEventListener("DOMContentLoaded", bind);
})();
