/* Jadwal > Kegiatan: daftar kegiatan masjid + pamflet kegiatan (PNG).
   Publik bisa melihat dan membagikan pamflet; pengurus (admin) bisa tambah/ubah/hapus. Tabel: public.kegiatan */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const ctx = () => window.KAS_CTX || {};
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const COLS = "id, judul, tanggal, jam_mulai, jam_selesai, tempat, pembicara, keterangan, kontak";
  let rows = [], loaded = false, loading = false, failed = "";

  const todayJakarta = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const toUtc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
  const fmt = (iso) => new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(toUtc(iso));
  const dayNum = (iso) => toUtc(iso).getUTCDate();
  const monShort = (iso) => new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" }).format(toUtc(iso));
  const hhmm = (t) => String(t || "").slice(0, 5);
  const waktu = (r) => (window.PamfletKegiatan ? window.PamfletKegiatan.waktuLabel(r) : hhmm(r.jam_mulai));

  function setMsg(text, ok) { const el = $("kgMsg"); if (!el) return; el.textContent = text || ""; el.classList.toggle("success", !!ok); }

  function render() {
    if (!$("kgList")) return;
    const admin = !!ctx().isAdmin;
    $("kgAdminPanel").classList.toggle("hidden", !admin);
    const today = todayJakarta();
    const upcoming = rows.filter((r) => r.tanggal >= today);
    const nextRow = upcoming[0];

    $("kgNext").innerHTML = `<small>KEGIATAN TERDEKAT</small>` + (nextRow
      ? `<h3>${esc(nextRow.judul)}</h3><p>${esc(fmt(nextRow.tanggal))} · ${esc(waktu(nextRow))}${nextRow.tempat ? " · " + esc(nextRow.tempat) : ""}</p>`
      : `<p>${failed ? "Kegiatan belum dapat dimuat." : loaded ? "Belum ada kegiatan yang dijadwalkan." : "Memuat kegiatan…"}</p>`);

    const showPast = $("kgShowPast").checked;
    const list = rows.filter((r) => showPast || r.tanggal >= today);
    if (!showPast) list.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || hhmm(a.jam_mulai).localeCompare(hhmm(b.jam_mulai)));
    else list.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    const box = $("kgList");
    if (failed) { box.innerHTML = `<p class="kg-empty">${esc(failed)}</p>`; return; }
    if (!list.length) { box.innerHTML = `<p class="kg-empty">${loaded ? "Belum ada kegiatan." : "Memuat kegiatan…"}</p>`; return; }
    box.innerHTML = list.map((r) => `<article class="kg-item${nextRow && r.id === nextRow.id ? " is-next" : ""}${r.tanggal < today ? " is-past" : ""}">
      <div class="kg-date"><b>${dayNum(r.tanggal)}</b><span>${esc(monShort(r.tanggal))}</span></div>
      <div class="kg-body">
        <h3>${esc(r.judul)}${nextRow && r.id === nextRow.id ? '<span class="kg-tag">Terdekat</span>' : ""}</h3>
        <div class="kg-meta"><span class="m-date">${esc(fmt(r.tanggal))}</span><span class="m-time">${esc(waktu(r))}</span>${r.tempat ? `<span class="m-place">${esc(r.tempat)}</span>` : ""}${r.pembicara ? `<span class="m-who">${esc(r.pembicara)}</span>` : ""}</div>
        ${r.keterangan ? `<p class="kg-desc">${esc(r.keterangan)}</p>` : ""}
      </div>
      <div class="kg-actions"><button class="btn btn-primary" type="button" data-kg-share="${esc(r.id)}">Bagikan Pamflet</button>${admin ? `<button class="btn btn-outline" type="button" data-kg-edit="${esc(r.id)}">Ubah</button><button class="btn btn-outline" type="button" data-kg-del="${esc(r.id)}">Hapus</button>` : ""}</div>
    </article>`).join("");
  }

  async function load(force) {
    if (loading || (loaded && !force)) return;
    const client = ctx().client; if (!client) return;
    loading = true;
    const { data, error } = await client.from("kegiatan").select(COLS).order("tanggal", { ascending: true });
    loading = false;
    if (error) {
      failed = /relation|does not exist|schema cache/i.test(error.message || "")
        ? "Tabel kegiatan belum dibuat. Jalankan file supabase-migration-kegiatan.sql di Supabase."
        : "Gagal memuat kegiatan.";
      rows = [];
    } else { failed = ""; rows = data || []; loaded = true; }
    render();
  }

  function resetForm() {
    $("kgId").value = ""; $("kgForm").reset();
    $("kgTanggal").value = todayJakarta();
    $("kgTempat").value = "Masjid Jami' Al-Ikhlas";
    $("kgSubmit").textContent = "Simpan Kegiatan"; $("kgCancel").classList.add("hidden"); setMsg("");
  }

  async function save(event) {
    event.preventDefault();
    if (!ctx().isAdmin) return;
    const payload = {
      judul: $("kgJudul").value.trim(), tanggal: $("kgTanggal").value,
      jam_mulai: $("kgMulai").value || null, jam_selesai: $("kgSelesai").value || null,
      tempat: $("kgTempat").value.trim(), pembicara: $("kgPembicara").value.trim(),
      keterangan: $("kgKet").value.trim(), kontak: $("kgKontak").value.trim()
    };
    if (!payload.judul) return setMsg("Nama kegiatan wajib diisi.");
    if (!payload.tanggal) return setMsg("Tanggal wajib diisi.");
    if (payload.jam_selesai && !payload.jam_mulai) return setMsg("Isi jam mulai jika jam selesai diisi.");
    const id = $("kgId").value;
    const q = ctx().client.from("kegiatan");
    $("kgSubmit").disabled = true;
    const { error } = id ? await q.update(payload).eq("id", id) : await q.insert(payload);
    $("kgSubmit").disabled = false;
    if (error) return setMsg("Gagal menyimpan kegiatan.");
    ctx().showToast?.("Kegiatan tersimpan.");
    resetForm(); setMsg("Kegiatan tersimpan.", true); load(true);
  }

  async function del(id) {
    if (!ctx().isAdmin || !window.confirm("Hapus kegiatan ini?")) return;
    const { error } = await ctx().client.from("kegiatan").delete().eq("id", id);
    if (error) return ctx().showToast?.("Gagal menghapus kegiatan.");
    ctx().showToast?.("Kegiatan dihapus."); load(true);
  }

  function bind() {
    if (!$("jadwal-kegiatan")) return;
    if (window.PamfletKegiatan) window.PamfletKegiatan.init({ getProfile: () => ctx().profile, toast: (m) => ctx().showToast?.(m) });
    $("kgForm").addEventListener("submit", save);
    $("kgCancel").addEventListener("click", resetForm);
    $("kgShowPast").addEventListener("change", render);
    $("kgList").addEventListener("click", (e) => {
      const sh = e.target.closest("[data-kg-share]"), ed = e.target.closest("[data-kg-edit]"), dl = e.target.closest("[data-kg-del]");
      if (sh) { const r = rows.find((x) => x.id === sh.dataset.kgShare); if (r && window.PamfletKegiatan) window.PamfletKegiatan.open(r); return; }
      if (dl) return del(dl.dataset.kgDel);
      if (ed) {
        const r = rows.find((x) => x.id === ed.dataset.kgEdit); if (!r) return;
        $("kgId").value = r.id; $("kgJudul").value = r.judul; $("kgTanggal").value = r.tanggal;
        $("kgMulai").value = hhmm(r.jam_mulai); $("kgSelesai").value = hhmm(r.jam_selesai);
        $("kgTempat").value = r.tempat || ""; $("kgPembicara").value = r.pembicara || ""; $("kgKet").value = r.keterangan || ""; $("kgKontak").value = r.kontak || "";
        $("kgSubmit").textContent = "Perbarui Kegiatan"; $("kgCancel").classList.remove("hidden"); setMsg("");
        $("kgAdminPanel").scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
    document.addEventListener("kas:auth", () => { render(); load(true); });
    document.addEventListener("kas:page", () => { load(); if (window.location.hash === "#jadwal-kegiatan") render(); });
    resetForm(); render(); load();
  }
  document.addEventListener("DOMContentLoaded", bind);
})();
