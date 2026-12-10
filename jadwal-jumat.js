/* Jadwal Sholat Jumat: daftar khatib, imam, dan muadzin tiap Jumat.
   Publik bisa melihat; pengurus (admin) bisa tambah/ubah/hapus. Tabel: public.jadwal_jumat */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const ctx = () => window.KAS_CTX || {};
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let rows = [];
  let loaded = false, loading = false, failed = "";

  const todayJakarta = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const toUtc = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const fmt = (iso) => new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(toUtc(iso));
  const isFriday = (iso) => toUtc(iso).getUTCDay() === 5;
  const nextFridayFrom = (iso) => { const d = toUtc(iso); d.setUTCDate(d.getUTCDate() + ((5 - d.getUTCDay() + 7) % 7)); return d.toISOString().slice(0, 10); };
  const dash = (v) => (v && String(v).trim() ? esc(v) : "—");

  function setMsg(text, ok) {
    const el = $("jjMsg"); if (!el) return;
    el.textContent = text || ""; el.classList.toggle("success", !!ok);
  }

  function render() {
    const admin = !!ctx().isAdmin;
    $("jjAdminPanel").classList.toggle("hidden", !admin);
    const today = todayJakarta();
    const nextIso = nextFridayFrom(today);
    const nextRow = rows.find((r) => r.tanggal === nextIso);

    $("jjNext").innerHTML = `<small>JUMAT BERIKUTNYA</small><h3>${esc(fmt(nextIso))}</h3>` + (nextRow
      ? `<div class="jj-next-roles"><div><span>Khatib</span><b>${dash(nextRow.khatib)}</b></div><div><span>Imam</span><b>${dash(nextRow.imam)}</b></div><div><span>Muadzin</span><b>${dash(nextRow.muadzin)}</b></div></div>`
      : `<p class="jj-next-empty">${failed ? "Jadwal belum dapat dimuat." : loaded ? "Petugas belum dijadwalkan." : "Memuat jadwal…"}</p>`);

    const showPast = $("jjShowPast").checked;
    const list = rows.filter((r) => showPast || r.tanggal >= today);
    const box = $("jjList");
    if (failed) { box.innerHTML = `<p class="jj-empty">${esc(failed)}</p>`; return; }
    if (!list.length) { box.innerHTML = `<p class="jj-empty">${loaded ? "Belum ada jadwal Jumat." : "Memuat jadwal…"}</p>`; return; }
    box.innerHTML = `<div class="jj-head"><span>Tanggal</span><span>Khatib</span><span>Imam</span><span>Muadzin</span><span>${admin ? "Aksi" : ""}</span></div>` +
      list.map((r) => `<div class="jj-row${r.tanggal === nextIso ? " is-next" : ""}${r.tanggal < today ? " is-past" : ""}">
        <span class="jj-date">${esc(fmt(r.tanggal))}${r.tanggal === nextIso ? '<span class="jj-tag">Berikutnya</span>' : ""}</span>
        <span data-l="Khatib">${dash(r.khatib)}</span><span data-l="Imam">${dash(r.imam)}</span><span data-l="Muadzin">${dash(r.muadzin)}</span>
        <span class="jj-actions">${admin ? `<button class="btn btn-outline" type="button" data-jj-edit="${esc(r.id)}">Ubah</button><button class="btn btn-outline" type="button" data-jj-del="${esc(r.id)}">Hapus</button>` : ""}</span>
      </div>`).join("");
  }

  async function load(force) {
    if (loading || (loaded && !force)) return;
    const client = ctx().client; if (!client) return;
    loading = true;
    const { data, error } = await client.from("jadwal_jumat").select("id, tanggal, khatib, imam, muadzin").order("tanggal", { ascending: true });
    loading = false;
    if (error) {
      failed = /relation|does not exist|schema cache/i.test(error.message || "")
        ? "Tabel jadwal_jumat belum dibuat. Jalankan file supabase-migration-jadwal-jumat.sql di Supabase."
        : "Gagal memuat jadwal Jumat.";
      rows = [];
    } else { failed = ""; rows = data || []; loaded = true; }
    render();
    document.dispatchEvent(new CustomEvent("jumat:data"));
  }

  /* Dipakai Mode TV: petugas untuk Jumat terdekat (hari ini jika Jumat), atau null. */
  window.JadwalJumat = {
    next() {
      const today = todayJakarta(), iso = nextFridayFrom(today), r = rows.find((x) => x.tanggal === iso);
      return r ? { tanggal: iso, label: fmt(iso), hariIni: iso === today, khatib: r.khatib || "", imam: r.imam || "", muadzin: r.muadzin || "" } : null;
    }
  };

  function resetForm() {
    $("jjId").value = ""; $("jjForm").reset();
    $("jjTanggal").value = nextFridayFrom(todayJakarta());
    $("jjSubmit").textContent = "Simpan Jadwal"; $("jjCancel").classList.add("hidden"); setMsg("");
  }

  async function save(event) {
    event.preventDefault();
    if (!ctx().isAdmin) return;
    const payload = { tanggal: $("jjTanggal").value, khatib: $("jjKhatib").value.trim(), imam: $("jjImam").value.trim(), muadzin: $("jjMuadzin").value.trim() };
    if (!payload.tanggal) return setMsg("Tanggal wajib diisi.");
    if (!isFriday(payload.tanggal)) return setMsg("Tanggal yang dipilih bukan hari Jumat.");
    const id = $("jjId").value;
    const q = ctx().client.from("jadwal_jumat");
    const { error } = id ? await q.update(payload).eq("id", id) : await q.insert(payload);
    if (error) return setMsg(/duplicate|unique/i.test(error.message || "") ? "Jadwal untuk tanggal itu sudah ada. Gunakan tombol Ubah." : "Gagal menyimpan jadwal.");
    ctx().showToast?.("Jadwal Jumat tersimpan.");
    resetForm(); load(true);
  }

  async function del(id) {
    if (!ctx().isAdmin || !window.confirm("Hapus jadwal Jumat ini?")) return;
    const { error } = await ctx().client.from("jadwal_jumat").delete().eq("id", id);
    if (error) return ctx().showToast?.("Gagal menghapus jadwal.");
    ctx().showToast?.("Jadwal dihapus."); load(true);
  }

  function bind() {
    if (!$("jadwal-jumat")) return;
    $("jjForm").addEventListener("submit", save);
    $("jjCancel").addEventListener("click", resetForm);
    $("jjShowPast").addEventListener("change", render);
    $("jjList").addEventListener("click", (e) => {
      const ed = e.target.closest("[data-jj-edit]"), dl = e.target.closest("[data-jj-del]");
      if (dl) return del(dl.dataset.jjDel);
      if (ed) {
        const r = rows.find((x) => x.id === ed.dataset.jjEdit); if (!r) return;
        $("jjId").value = r.id; $("jjTanggal").value = r.tanggal; $("jjKhatib").value = r.khatib || ""; $("jjImam").value = r.imam || ""; $("jjMuadzin").value = r.muadzin || "";
        $("jjSubmit").textContent = "Perbarui Jadwal"; $("jjCancel").classList.remove("hidden"); setMsg("");
        $("jjAdminPanel").scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
    document.addEventListener("kas:auth", () => { render(); load(true); });
    document.addEventListener("kas:page", () => { load(); if (window.location.hash === "#jadwal-jumat") render(); });
    resetForm(); render();
    load();
  }
  document.addEventListener("DOMContentLoaded", bind);
})();
