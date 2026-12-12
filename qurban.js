(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const ctx = () => window.KAS_CTX || {};
  const num = (v) => Number(v || 0);
  const nf = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
  const rp = (v) => "Rp " + nf.format(num(v));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const page = () => window.location.hash.slice(1);
  // Tambahan margin atas (mm) untuk laporan Qurban. Ubah angka ini bila perlu.
  const MARGIN_ATAS_TAMBAHAN = 8;
  const MARGIN_ATAS_LAPORAN = 10; // jarak (mm) tepi atas kertas ke isi laporan Qurban
  const KELOMPOK = { PESERTA: "Peserta", PANITIA: "Panitia", WARGA: "Warga", RT013: "Warga RT 013", RT014: "Warga RT 014", RT015: "Warga RT 015", RT016: "Warga RT 016" };
  const HEWAN = { SAPI: "Sapi", KAMBING: "Kambing", DOMBA: "Domba" };
  // Teks ringkas jumlah hewan: sapi dihitung per ekor (7 peserta), kambing & domba per peserta
  const hewanText = (sapi, kam, domba, sep) => [sapi ? `${nf.format(ekorSapi(sapi))} sapi` : "", kam ? `${nf.format(kam)} kambing` : "", domba ? `${nf.format(domba)} domba` : ""].filter(Boolean).join(sep) || "0 hewan";
  const PER_SAPI = 7;          // 1 ekor sapi = 7 peserta
  // Periode peserta. Nilai 1 dan 2 tetap (data lama aman): 1 = Tahun Sekarang, 2 = Tahun Depan; 3 = Tahun Kemarin.
  const PERIODE = [
    { v: 3, label: "Tahun Kemarin" },
    { v: 1, label: "Tahun Sekarang" },
    { v: 2, label: "Tahun Depan" }
  ];
  const periodeLabel = (v) => (PERIODE.find((p) => p.v === num(v)) || {}).label || "";
  const periodeUrut = (v) => { const i = PERIODE.findIndex((p) => p.v === num(v)); return i < 0 ? 99 : i; };
  const SQL_PERIODE = "supabase-migration-qurban-periode.sql";
  const ekorSapi = (n) => Math.ceil(num(n) / PER_SAPI);
  const SQL = "supabase-migration-qurban.sql";
  const SQL_SCAN = "supabase-migration-qurban-scan.sql";

  let tahun = null;            // tahun hijriah yang dipilih pengurus
  let peserta = [];
  let penerima = [];
  const loadedKey = { peserta: null, penerima: null };
  const busy = { peserta: false, penerima: false, ringkasan: false };
  let autoHarga = null;        // harga yang terisi otomatis saat memilih jenis hewan

  function currentHijriYear() {
    try {
      const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { year: "numeric" }).formatToParts(new Date());
      const y = parseInt(parts.find((p) => p.type === "year")?.value, 10);
      if (y) return y;
    } catch (e) { /* abaikan */ }
    return new Date().getFullYear() - 579;
  }
  function activeYear() {
    if (!tahun) tahun = currentHijriYear();
    return tahun;
  }
  function setMsg(id, text, ok = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("success", ok);
  }
  const toast = (m) => ctx().showToast?.(m);
  const keyNow = () => (ctx().profile?.id || "") + "|" + activeYear();

  function applyVisibility() {
    const admin = Boolean(ctx().canQurban);
    ["qp", "qn", "qs"].forEach((p) => {
      $(p + "Guest").classList.toggle("hidden", admin);
      $(p + "Admin").classList.toggle("hidden", !admin);
    });
    $("qrYearBox").classList.toggle("hidden", !admin);
    if ($("qlRPanel")) $("qlRPanel").classList.toggle("hidden", !admin);   // panel P dan N berada di dalam area pengurus
  }

  /* ---------- Ringkasan (publik) ---------- */
  async function loadSummary() {
    const c = ctx();
    if (!c.client || busy.ringkasan) return;
    busy.ringkasan = true;
    try {
      const { data, error } = await c.client.rpc("qurban_public_ringkasan", { p_tahun: c.canQurban ? activeYear() : null });
      if (error) throw error;
      renderSummary(data || {});
    } catch (err) {
      console.error("Qurban ringkasan:", err);
      $("qrNote").textContent = `Data belum dapat dimuat. Jalankan ${SQL} di Supabase terlebih dahulu.`;
    } finally {
      busy.ringkasan = false;
    }
  }
  function renderSummary(d) {
    const th = d.tahun_hijriah;
    $("qrTitle").textContent = th ? `Qurban Tahun ${th} H` : "Ringkasan Qurban";
    $("qrNote").textContent = th ? "" : "Belum ada data qurban.";
    if (ctx().canQurban) $("qrTahun").value = activeYear();
    $("qrPeserta").textContent = nf.format(num(d.peserta));
    $("qrHewan").textContent = num(d.domba) ? `${nf.format(ekorSapi(d.sapi))} sapi · ${nf.format(num(d.kambing))} kambing · ${nf.format(num(d.domba))} domba` : `${nf.format(ekorSapi(d.sapi))} sapi · ${nf.format(num(d.kambing))} kambing`;
    $("qrMasuk").textContent = rp(d.masuk);
    $("qrSisa").textContent = rp(d.sisa);
    $("qrPenerima").textContent = `${nf.format(num(d.penerima))} (${nf.format(num(d.paket))} paket)`;
    $("qrKupon").textContent = `${nf.format(num(d.kupon))} / ${nf.format(num(d.penerima))}`;
    const pct = num(d.target) > 0 ? Math.min(100, Math.round(num(d.masuk) / num(d.target) * 100)) : 0;
    $("qrBar").style.width = pct + "%";
    $("qrPct").textContent = num(d.target) > 0 ? `Terkumpul ${pct}% dari target ${rp(d.target)}` : "";
  }

  /* ---------- Data Peserta ---------- */
  async function loadPeserta(force = false) {
    const c = ctx();
    applyVisibility();
    if (page() === "qurban-peserta" && c.client && !c.canQurban) { loadNamaPublik(); return; }
    if (page() !== "qurban-peserta" || !c.client || !c.canQurban) return;
    const key = keyNow();
    if (!force && loadedKey.peserta === key) { renderPeserta(); return; }
    if (busy.peserta) return;
    busy.peserta = true;
    try {
      const { data, error } = await c.client.from("qurban_peserta").select("*")
        .eq("tahun_hijriah", activeYear()).order("created_at", { ascending: true });
      if (error) throw error;
      peserta = data || [];
      loadedKey.peserta = key;
      renderPeserta();
    } catch (err) {
      console.error("Qurban peserta:", err);
      $("qpList").innerHTML = `<p class="empty-state">Data belum dapat dimuat. Jalankan ${SQL} di Supabase terlebih dahulu.</p>`;
      toast(`Data peserta gagal dimuat. Pastikan ${SQL} sudah dijalankan.`);
    } finally {
      busy.peserta = false;
    }
  }
  /* Daftar nama peserta untuk pengunjung (hanya nama) */
  let guestBusy = false;
  async function loadNamaPublik() {
    const c = ctx();
    if (guestBusy) return;
    guestBusy = true;
    try {
      const { data, error } = await c.client.rpc("qurban_public_peserta", { p_tahun: null });
      if (error) throw error;
      const names = (data && data.nama) || [];
      const th = data && data.tahun_hijriah;
      $("qpGuestSummary").textContent = names.length ? `Peserta Qurban${th ? " Tahun " + th + " H" : ""} · ${names.length} orang` : "";
      if (!names.length) { $("qpGuestList").innerHTML = '<p class="empty-state">Belum ada peserta qurban.</p>'; return; }
      const body = names.map((n, i) => `<tr><td>${i + 1}</td><td>${esc(n)}</td></tr>`).join("");
      $("qpGuestList").innerHTML = `<div class="upz-pub-scroll"><table class="upz-pub-table qr-table"><thead><tr><th>No</th><th>Nama</th></tr></thead><tbody>${body}</tbody></table></div>`;
    } catch (err) {
      console.error("Qurban nama publik:", err);
      $("qpGuestList").innerHTML = '<p class="empty-state">Data belum dapat dimuat. Jalankan supabase-migration-qurban-nama-publik.sql di Supabase terlebih dahulu.</p>';
    } finally {
      guestBusy = false;
    }
  }
  const sisaOf = (r) => Math.max(0, num(r.harga) - num(r.masuk));

  function renderPeserta() {
    $("qpListTitle").textContent = `Peserta Qurban Tahun ${activeYear()} H`;
    const list = filteredPeserta();
    const masuk = peserta.reduce((t, r) => t + num(r.masuk), 0);
    const sisa = peserta.reduce((t, r) => t + sisaOf(r), 0);
    $("qpSummary").textContent = `${peserta.length} peserta · Masuk ${rp(masuk)} · Sisa ${rp(sisa)}`;
    renderPeriodeInfo();
    if ($("qpCertAllBtn")) {
      $("qpCertAllBtn").disabled = !list.length;
      $("qpCertAllBtn").textContent = `Unduh Semua Sertifikat (${list.length})`;
    }
    if (!list.length) {
      $("qpList").innerHTML = `<p class="empty-state">${peserta.length ? "Tidak ada data yang cocok." : "Belum ada peserta qurban untuk tahun ini."}</p>`;
      return;
    }
    const body = list.map((r, i) => {
      const s = sisaOf(r);
      return `<tr><td>${i + 1}</td><td>${esc(r.nama)}</td>
        <td data-label="Jenis Hewan">${HEWAN[r.jenis_hewan] || esc(r.jenis_hewan)}</td>
        <td data-label="Periode"><select class="qr-periode-sel" data-pperiode="${r.id}" aria-label="Periode ${esc(r.nama)}">${periodeOptions(r.periode)}</select></td>
        <td class="qr-num" data-label="Masuk">${rp(r.masuk)}</td>
        <td class="qr-num ${s ? "qr-due" : "qr-ok"}" data-label="Sisa">${s ? rp(s) : "Lunas"}</td>
        <td><div class="qr-act"><button class="btn btn-primary" type="button" data-pcert="${r.id}">Sertifikat</button><button class="btn btn-outline" type="button" data-pedit="${r.id}">Edit</button><button class="btn btn-muted" type="button" data-pdel="${r.id}">Hapus</button></div></td></tr>`;
    }).join("");
    $("qpList").innerHTML = `<div class="upz-pub-scroll"><table class="upz-pub-table qr-table qr-cards"><thead><tr><th>No</th><th>Nama</th><th>Jenis Hewan</th><th>Periode</th><th class="qr-num">Masuk</th><th class="qr-num">Sisa</th><th></th></tr></thead><tbody>${body}</tbody></table></div>`;
  }
  function periodeOptions(sel) {
    let h = `<option value=""${sel ? "" : " selected"}>Belum ditentukan</option>`;
    PERIODE.forEach((p) => { h += `<option value="${p.v}"${num(sel) === p.v ? " selected" : ""}>${p.label}</option>`; });
    return h;
  }
  function fillPeriodeControls() {
    if ($("qpPeriode") && !$("qpPeriode").options.length) $("qpPeriode").innerHTML = periodeOptions(null);
    const f = $("qpFilterPeriode");
    if (f && !f.options.length) {
      let h = '<option value="all">Semua periode</option>';
      PERIODE.forEach((p) => { h += `<option value="${p.v}">${p.label}</option>`; });
      h += '<option value="none">Belum ditentukan</option>';
      f.innerHTML = h;
    }
  }
  function renderPeriodeInfo() {
    const el = $("qpPeriodeInfo");
    if (!el) return;
    const parts = [], warn = [];
    for (const { v: p, label } of PERIODE) {
      const g = peserta.filter((r) => num(r.periode) === p);
      const sapi = g.filter((r) => r.jenis_hewan === "SAPI").length;
      const domba = g.filter((r) => r.jenis_hewan === "DOMBA").length;
      const kam = g.length - sapi - domba;
      const masuk = g.reduce((t, r) => t + num(r.masuk), 0);
      const hewan = hewanText(sapi, kam, domba, " + ");
      parts.push(`${label}: ${g.length} peserta (${hewan}) · Masuk ${rp(masuk)}`);
      if (sapi > PER_SAPI) warn.push(`${label} berisi ${sapi} peserta sapi, melebihi ${PER_SAPI} orang per ekor.`);
    }
    const belum = peserta.filter((r) => !num(r.periode)).length;
    if (belum) parts.push(`Belum ditentukan: ${belum} peserta`);
    el.innerHTML = parts.map(esc).join("<br>") + (warn.length ? `<br><strong class="qr-due">${esc(warn.join(" "))}</strong>` : "");
  }
  async function setPeriode(id, value) {
    const r = peserta.find((x) => x.id === id);
    if (!r) return;
    const val = value ? parseInt(value, 10) : null;
    const { error } = await ctx().client.from("qurban_peserta").update({ periode: val }).eq("id", id);
    if (error) {
      toast(error.message && /periode/i.test(error.message) ? `Kolom periode belum ada atau belum diperbarui. Jalankan ${SQL_PERIODE} di Supabase.` : "Gagal mengubah periode: " + error.message);
      renderPeserta();
      return;
    }
    r.periode = val;
    renderPeserta();
    toast(val ? `${r.nama} dipindah ke ${periodeLabel(val)}.` : `${r.nama}: periode dikosongkan.`);
  }
  function updateSisa() {
    const s = Math.max(0, num($("qpHarga").value) - num($("qpMasuk").value));
    $("qpSisa").value = s ? rp(s) : "Lunas";
  }
  function resetPesertaForm() {
    $("qpForm").reset();
    $("qpId").value = "";
    if ($("qpPeriode")) $("qpPeriode").value = "";
    if ($("qpFormTahun")) { delete $("qpFormTahun").dataset.touched; $("qpFormTahun").value = String(activeYear()); }
    $("qpHarga").value = 0;
    $("qpMasuk").value = 0;
    autoHarga = null;
    $("qpFormTitle").textContent = "Tambah Peserta";
    $("qpSaveBtn").textContent = "Simpan";
    $("qpCancelBtn").classList.add("hidden");
    updateSisa();
  }
  function suggestHarga() {
    // Isi biaya otomatis dari peserta lain yang jenis hewannya sama (jika kolom masih kosong).
    if ($("qpId").value) return;
    const cur = num($("qpHarga").value);
    if (cur && cur !== autoHarga) return;
    const same = [...peserta].reverse().find((r) => r.jenis_hewan === $("qpHewan").value && num(r.harga) > 0);
    autoHarga = same ? num(same.harga) : null;
    $("qpHarga").value = autoHarga || 0;
    updateSisa();
  }
  function beginEditPeserta(id) {
    const r = peserta.find((x) => x.id === id);
    if (!r) return;
    $("qpId").value = r.id;
    $("qpNama").value = r.nama || "";
    $("qpHewan").value = r.jenis_hewan;
    if ($("qpPeriode")) $("qpPeriode").value = r.periode ? String(r.periode) : "";
    if ($("qpFormTahun")) $("qpFormTahun").value = String(r.tahun_hijriah || activeYear());
    $("qpHarga").value = num(r.harga);
    $("qpMasuk").value = num(r.masuk);
    $("qpFormTitle").textContent = "Edit Peserta";
    $("qpSaveBtn").textContent = "Simpan Perubahan";
    $("qpCancelBtn").classList.remove("hidden");
    updateSisa();
    $("qpForm").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  async function savePeserta(event) {
    event.preventDefault();
    const c = ctx();
    if (!c.canQurban) return;
    const payload = {
      tahun_hijriah: $("qpFormTahun") && $("qpFormTahun").value ? parseInt($("qpFormTahun").value, 10) : activeYear(),
      nama: $("qpNama").value.trim(),
      jenis_hewan: $("qpHewan").value,
      periode: $("qpPeriode") && $("qpPeriode").value ? parseInt($("qpPeriode").value, 10) : null,
      harga: Math.max(0, Math.round(num($("qpHarga").value))),
      masuk: Math.max(0, Math.round(num($("qpMasuk").value)))
    };
    if (!payload.nama) { setMsg("qpMsg", "Nama peserta wajib diisi."); return; }
    $("qpSaveBtn").disabled = true;
    setMsg("qpMsg", "Menyimpan...");
    const rid = $("qpId").value;
    const { error } = rid
      ? await c.client.from("qurban_peserta").update(payload).eq("id", rid)
      : await c.client.from("qurban_peserta").insert(payload);
    $("qpSaveBtn").disabled = false;
    if (error) {
      console.error(error);
      setMsg("qpMsg", /periode/i.test(error.message || "") ? `Kolom periode belum ada atau belum diperbarui. Jalankan ${SQL_PERIODE} di Supabase.` : "Gagal menyimpan: " + error.message);
      return;
    }
    const savedYear = payload.tahun_hijriah;
    const pindahTahun = savedYear !== activeYear();
    setMsg("qpMsg", (rid ? "Perubahan disimpan" : "Peserta ditambahkan") + (pindahTahun ? ` ke tahun ${savedYear} H.` : "."), true);
    resetPesertaForm();
    if (pindahTahun) { changeYear(savedYear); return; }   // tampilkan daftar tahun yang baru diisi
    await loadPeserta(true);
  }
  async function deletePeserta(id) {
    const r = peserta.find((x) => x.id === id);
    if (!r || !window.confirm(`Hapus peserta ${r.nama}?`)) return;
    const { error } = await ctx().client.from("qurban_peserta").delete().eq("id", id);
    if (error) { toast("Gagal menghapus: " + error.message); return; }
    await loadPeserta(true);
  }

  /* ---------- Data Penerima & kupon ---------- */
  async function loadPenerima(force = false) {
    const c = ctx();
    applyVisibility();
    if (["qurban-penerima", "qurban-scan"].includes(page()) && c.client && !c.canQurban) { loadPenerimaPublik(); return; }
    if (!["qurban-penerima", "qurban-scan"].includes(page()) || !c.client || !c.canQurban) return;
    const key = keyNow();
    if (!force && loadedKey.penerima === key) { renderPenerima(); renderScan(); return; }
    if (busy.penerima) return;
    busy.penerima = true;
    try {
      const { data, error } = await c.client.from("qurban_penerima").select("*")
        .eq("tahun_hijriah", activeYear()).order("created_at", { ascending: true });
      if (error) throw error;
      penerima = data || [];
      loadedKey.penerima = key;
      renderPenerima();
      renderScan();
    } catch (err) {
      console.error("Qurban penerima:", err);
      $("qnList").innerHTML = `<p class="empty-state">Data belum dapat dimuat. Jalankan ${SQL} di Supabase terlebih dahulu.</p>`;
      if ($("qsList")) $("qsList").innerHTML = `<p class="empty-state">Data belum dapat dimuat. Jalankan ${SQL_SCAN} di Supabase.</p>`;
      toast(`Data penerima gagal dimuat. Pastikan ${SQL} dan ${SQL_SCAN} sudah dijalankan.`);
    } finally {
      busy.penerima = false;
    }
  }
  /* Daftar penerima untuk pengunjung (tanpa kupon, status, dan tombol kelola) */
  let guestPenerimaBusy = false;
  let guestRows = [];
  async function loadPenerimaPublik() {
    const c = ctx();
    if (guestPenerimaBusy) return;
    guestPenerimaBusy = true;
    try {
      const { data, error } = await c.client.rpc("qurban_public_penerima", { p_tahun: null });
      if (error) throw error;
      const rows = (data && data.penerima) || [];
      const th = data && data.tahun_hijriah;
      const paket = rows.reduce((t, r) => t + num(r.paket), 0);
      const sudah = rows.filter((r) => r.diambil).length;
      const judul = `Penerima Daging Qurban${th ? " Tahun " + th + " H" : ""}`;
      $("qnGuestSummary").textContent = rows.length ? `${judul} · ${rows.length} penerima · ${nf.format(paket)} paket` : "";
      $("qsGuestSummary").textContent = rows.length ? `${judul} · ${sudah} sudah diambil · ${rows.length - sudah} belum` : "";
      if (!rows.length) {
        $("qnGuestList").innerHTML = $("qsGuestList").innerHTML = '<p class="empty-state">Belum ada data penerima.</p>';
        return;
      }
      guestRows = rows;
      renderGuestPenerima();
    } catch (err) {
      console.error("Qurban penerima publik:", err);
      const msg = '<p class="empty-state">Data belum dapat dimuat. Jalankan supabase-migration-qurban-penerima-publik.sql di Supabase terlebih dahulu.</p>';
      $("qnGuestList").innerHTML = $("qsGuestList").innerHTML = msg;
    } finally {
      guestPenerimaBusy = false;
    }
  }
  function renderGuestPenerima() {
    {
      const rows = guestRows;
      const kel = (r) => KELOMPOK[r.kelompok] || esc(r.kelompok);
      const head = (extra) => `<thead><tr><th>No</th><th>Nama</th><th>Kelompok</th><th class="qr-num">Paket</th>${extra}</tr></thead>`;
      const pn = Pager.view("qnGuest", rows, "", renderGuestPenerima, 10);
      const ps = Pager.view("qsGuest", rows, "", renderGuestPenerima, 10);
      const bodyN = pn.rows.map((r, i) => `<tr><td>${pn.offset + i + 1}</td><td>${esc(r.nama)}</td><td data-label="Kelompok">${kel(r)}</td><td class="qr-num" data-label="Paket">${nf.format(num(r.paket))}</td></tr>`).join("");
      const bodyS = ps.rows.map((r, i) => `<tr><td>${ps.offset + i + 1}</td><td>${esc(r.nama)}<span class="qr-sub">${kel(r)}</span></td><td data-label="Kelompok" class="qr-kel">${kel(r)}</td><td class="qr-num" data-label="Paket">${nf.format(num(r.paket))}</td><td data-label="Status">${r.diambil ? '<span class="qr-ok">Sudah diambil</span>' : '<span class="muted">Belum diambil</span>'}</td></tr>`).join("");
      $("qnGuestList").innerHTML = `<div class="upz-pub-scroll"><table class="upz-pub-table qr-table">${head("")}<tbody>${bodyN}</tbody></table></div>${pn.html}`;
      $("qsGuestList").innerHTML = `<div class="upz-pub-scroll"><table class="upz-pub-table qr-table">${head("<th>Status</th>").replace("<th>Kelompok</th>", '<th class="qr-kel">Kelompok</th>')}<tbody>${bodyS}</tbody></table></div>${ps.html}`;
    }
  }
  function filteredPenerima() {
    const q = $("qnSearch").value.trim().toLowerCase();
    const g = $("qnFilter").value;
    return penerima.filter((r) => (g === "all" || r.kelompok === g) && (!q || String(r.nama).toLowerCase().includes(q)));
  }
  function renderPenerima() {
    $("qnListTitle").textContent = `Penerima Daging Qurban Tahun ${activeYear()} H`;
    const belum = penerima.filter((r) => !r.kupon_no).length;
    const paket = penerima.reduce((t, r) => t + num(r.jumlah_paket), 0);
    $("qnSummary").textContent = `${penerima.length} penerima · ${nf.format(paket)} paket · ${penerima.length - belum} kupon terbit`;
    $("qnTerbitAllBtn").textContent = `Terbitkan Semua Kupon (${belum})`;
    $("qnTerbitAllBtn").disabled = !belum;
    const list = filteredPenerima();
    const issued = list.filter((r) => r.kupon_no).length;
    $("qnPdfBtn").disabled = $("qnCetakBtn").disabled = !issued;
    if (!list.length) {
      $("qnList").innerHTML = `<p class="empty-state">${penerima.length ? "Tidak ada data yang cocok." : "Belum ada penerima untuk tahun ini."}</p>`;
      return;
    }
    const pg = Pager.view("qnList", list, [$("qnSearch").value, $("qnFilter").value, activeYear()].join("|"), renderPenerima, 10);
    const body = pg.rows.map((r, i) => {
      const kupon = r.kupon_no ? `<span class="qr-no">${esc(r.kupon_no)}</span>` : `<span class="muted">Belum terbit</span>`;
      const act = r.kupon_no
        ? `<button class="btn btn-primary" type="button" data-ncetak="${r.id}">Kupon</button>`
        : `<button class="btn btn-primary" type="button" data-nterbit="${r.id}">Terbitkan</button>`;
      return `<tr><td>${pg.offset + i + 1}</td><td>${esc(r.nama)}</td><td data-label="Kelompok">${KELOMPOK[r.kelompok] || esc(r.kelompok)}</td>
        <td class="qr-num" data-label="Paket">${nf.format(num(r.jumlah_paket))}</td><td data-label="Kupon">${kupon}</td><td data-label="Status">${statusAmbil(r)}</td>
        <td><div class="qr-act">${act}<button class="btn btn-outline" type="button" data-nedit="${r.id}">Edit</button><button class="btn btn-muted" type="button" data-ndel="${r.id}">Hapus</button></div></td></tr>`;
    }).join("");
    $("qnList").innerHTML = `<div class="upz-pub-scroll"><table class="upz-pub-table qr-table qr-cards"><thead><tr><th>No</th><th>Nama</th><th>Kelompok</th><th class="qr-num">Paket</th><th>Kupon</th><th>Status</th><th></th></tr></thead><tbody>${body}</tbody></table></div>${pg.html}`;
  }
  function resetPenerimaForm() {
    $("qnForm").reset();
    $("qnId").value = "";
    $("qnPaket").value = 1;
    $("qnFormTitle").textContent = "Tambah Penerima";
    $("qnSaveBtn").textContent = "Simpan";
    $("qnCancelBtn").classList.add("hidden");
  }
  function beginEditPenerima(id) {
    const r = penerima.find((x) => x.id === id);
    if (!r) return;
    $("qnId").value = r.id;
    $("qnNama").value = r.nama || "";
    $("qnKelompok").value = r.kelompok;
    $("qnPaket").value = num(r.jumlah_paket) || 1;
    $("qnFormTitle").textContent = "Edit Penerima";
    $("qnSaveBtn").textContent = "Simpan Perubahan";
    $("qnCancelBtn").classList.remove("hidden");
    $("qnForm").scrollIntoView({ behavior: "smooth", block: "center" });
  }
  async function savePenerima(event) {
    event.preventDefault();
    const c = ctx();
    if (!c.canQurban) return;
    const payload = {
      tahun_hijriah: activeYear(),
      nama: $("qnNama").value.trim(),
      kelompok: $("qnKelompok").value,
      jumlah_paket: Math.max(1, parseInt($("qnPaket").value, 10) || 1)
    };
    if (!payload.nama) { setMsg("qnMsg", "Nama penerima wajib diisi."); return; }
    $("qnSaveBtn").disabled = true;
    setMsg("qnMsg", "Menyimpan...");
    const rid = $("qnId").value;
    const { error } = rid
      ? await c.client.from("qurban_penerima").update(payload).eq("id", rid)
      : await c.client.from("qurban_penerima").insert(payload);
    $("qnSaveBtn").disabled = false;
    if (error) { console.error(error); setMsg("qnMsg", "Gagal menyimpan: " + error.message); return; }
    setMsg("qnMsg", rid ? "Perubahan disimpan." : "Penerima ditambahkan.", true);
    resetPenerimaForm();
    await loadPenerima(true);
  }
  /* ---------- Import Excel penerima ---------- */
  const XLSX_URLS = ["https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js", "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"];
  async function ensureXlsx() {
    if (window.XLSX) return true;
    for (const src of XLSX_URLS) { if (await loadScript(src) && window.XLSX) return true; }
    return false;
  }
  function normKelompok(v) {
    const t = String(v || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!t) return "";
    if (t.startsWith("PESERTA")) return "PESERTA";
    if (t.startsWith("PANITIA")) return "PANITIA";
    const m = /(013|014|015|016)/.exec(t);
    if (m) return "RT" + m[1];
    if (t.startsWith("WARGA")) return "WARGA";
    return "";
  }
  async function downloadTemplatePenerima() {
    if (!(await ensureXlsx())) { toast("Komponen Excel gagal dimuat. Periksa koneksi internet."); return; }
    const ws = XLSX.utils.aoa_to_sheet([
      ["Nama", "Kelompok", "Jumlah Paket"],
      ["Contoh Nama Penerima", "Warga RT 013", 1],
      ["Contoh Peserta", "Peserta", 2]
    ]);
    ws["!cols"] = [{ wch: 34 }, { wch: 18 }, { wch: 14 }];
    const ws2 = XLSX.utils.aoa_to_sheet([["Isi kolom Kelompok dengan salah satu:"], ["Peserta"], ["Panitia"], ["Warga RT 013"], ["Warga RT 014"], ["Warga RT 015"], ["Warga RT 016"]]);
    ws2["!cols"] = [{ wch: 40 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Penerima");
    XLSX.utils.book_append_sheet(wb, ws2, "Petunjuk");
    XLSX.writeFile(wb, "Template-Penerima-Qurban.xlsx");
  }
  async function importPenerima(file) {
    const c = ctx();
    if (!file || !c.canQurban) return;
    setMsg("qnImportMsg", "Membaca file...");
    try {
      if (!(await ensureXlsx())) { setMsg("qnImportMsg", "Komponen Excel gagal dimuat. Periksa koneksi internet lalu coba lagi."); return; }
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false });
      if (!rows.length) { setMsg("qnImportMsg", "File kosong."); return; }
      const key = (x) => String(x || "").toLowerCase().replace(/[^a-z]/g, "");
      const hdr = rows[0].map(key);
      const iNama = hdr.findIndex((h) => h === "nama" || h === "namapenerima");
      const iKel = hdr.findIndex((h) => h.startsWith("kelompok"));
      const iPkt = hdr.findIndex((h) => h.startsWith("jumlah") || h === "paket");
      if (iNama < 0 || iKel < 0) { setMsg("qnImportMsg", "Judul kolom tidak sesuai. Gunakan kolom: Nama, Kelompok, Jumlah Paket (lihat Template Excel)."); return; }
      const existing = new Set(penerima.map((r) => (r.nama || "").trim().toLowerCase() + "|" + r.kelompok));
      const toAdd = [], bad = [];
      let dup = 0;
      rows.slice(1).forEach((r, i) => {
        const nama = String(r[iNama] || "").trim();
        if (!nama && !String(r[iKel] || "").trim()) return; // baris kosong
        const kel = normKelompok(r[iKel]);
        if (!nama || !kel) { bad.push(i + 2); return; }
        const k = nama.toLowerCase() + "|" + kel;
        if (existing.has(k)) { dup++; return; }
        existing.add(k);
        toAdd.push({ tahun_hijriah: activeYear(), nama: nama.slice(0, 160), kelompok: kel, jumlah_paket: Math.max(1, parseInt(iPkt >= 0 ? r[iPkt] : 1, 10) || 1) });
      });
      if (!toAdd.length) { setMsg("qnImportMsg", `Tidak ada data baru untuk diimpor.${dup ? " " + dup + " baris sudah ada." : ""}${bad.length ? " Baris bermasalah: " + bad.slice(0, 10).join(", ") + "." : ""}`); return; }
      const ringkas = `Impor ${toAdd.length} penerima ke periode ${activeYear()} H?` + (dup ? `\n${dup} baris dilewati (nama & kelompok sudah ada).` : "") + (bad.length ? `\n${bad.length} baris dilewati karena nama/kelompok tidak valid (baris ${bad.slice(0, 10).join(", ")}).` : "");
      if (!window.confirm(ringkas)) { setMsg("qnImportMsg", "Impor dibatalkan."); return; }
      setMsg("qnImportMsg", "Mengimpor...");
      for (let i = 0; i < toAdd.length; i += 200) {
        const { error } = await c.client.from("qurban_penerima").insert(toAdd.slice(i, i + 200));
        if (error) { console.error(error); setMsg("qnImportMsg", "Gagal mengimpor: " + error.message); await loadPenerima(true); return; }
      }
      setMsg("qnImportMsg", `${toAdd.length} penerima berhasil diimpor.${dup + bad.length ? " " + (dup + bad.length) + " baris dilewati." : ""}`, true);
      await loadPenerima(true);
    } catch (err) {
      console.error("Import penerima:", err);
      setMsg("qnImportMsg", "File tidak bisa dibaca. Pastikan formatnya .xlsx, .xls, atau .csv.");
    } finally {
      $("qnImportFile").value = "";
    }
  }
  async function deletePenerima(id) {
    const r = penerima.find((x) => x.id === id);
    if (!r || !window.confirm(`Hapus penerima ${r.nama}?`)) return;
    const { error } = await ctx().client.from("qurban_penerima").delete().eq("id", id);
    if (error) { toast("Gagal menghapus: " + error.message); return; }
    await loadPenerima(true);
  }

  /* Nomor kupon berurutan per tahun: QRB-001, QRB-002, ... */
  function lastNumber() {
    let m = 0;
    penerima.forEach((r) => {
      const x = /(\d+)$/.exec(r.kupon_no || "");
      if (x) m = Math.max(m, parseInt(x[1], 10));
    });
    return m;
  }
  async function terbitkan(ids) {
    const c = ctx();
    if (!c.canQurban || !ids.length) return;
    $("qnTerbitAllBtn").disabled = true;
    let n = lastNumber(), ok = 0, failed = "";
    for (const id of ids) {
      n += 1;
      const no = "QRB-" + String(n).padStart(3, "0");
      const { error } = await c.client.from("qurban_penerima")
        .update({ kupon_no: no, kupon_token: newToken(), kupon_terbit_at: new Date().toISOString() })
        .eq("id", id).is("kupon_no", null);
      if (error) { failed = error.code === "23505" ? "Nomor kupon bentrok, coba lagi." : "Gagal menerbitkan kupon: " + error.message; break; }
      ok += 1;
    }
    await loadPenerima(true);
    if (failed) { setMsg("qnMsg", failed); toast(failed); }
    else setMsg("qnMsg", `${ok} kupon diterbitkan.`, true);
  }

  async function kuponPdf(list, mode, fileLabel) {
    const c = ctx();
    const rows = list.filter((r) => r.kupon_no);
    if (!rows.length) { toast("Belum ada kupon yang diterbitkan."); return; }
    if (!window.jspdf?.jsPDF) { toast("Komponen PDF belum termuat. Muat ulang aplikasi."); return; }
    if (!(await ensureLib("qrcode"))) { toast("Komponen QR gagal dimuat. Periksa koneksi internet lalu coba lagi."); return; }
    if (rows.some((r) => !r.kupon_token)) { toast(`Kupon belum punya kode QR. Jalankan ${SQL_SCAN} di Supabase lalu muat ulang.`); return; }
    const job = c.startPdfJob ? c.startPdfJob(mode) : null;
    try {
      const { jsPDF } = window.jspdf;
      // Pratinjau satu kupon: halaman seukuran kupon saja (bukan A4). Cetak banyak kupon tetap A4.
      const single = mode === "preview" && rows.length === 1;
      const doc = single
        ? new jsPDF({ orientation: "landscape", unit: "mm", format: [98, 70] })
        : new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const th = activeYear();
      const logo = await c.loadImageAsPngDataUrl?.("logo-masjid.png", 400).catch(() => null);
      // Tulisan kepala kupon (ubah di sini bila perlu)
      const HEAD1 = "PANITIA PEMOTONGAN HEWAN QURBAN";
      const HEAD2 = "DEWAN KEMAKMURAN MASJID (DKM)";
      const HEAD3 = "MASJID JAMI' AL-IKHLAS";
      const HEAD4 = "Dsn. Pokek RW. 004 Ds. Kawunganten Kec. Cikaum Kab. Subang";
      const emailProfil = String(c.profile?.email || "").trim();
      const HEAD5 = [emailProfil ? `Email: ${emailProfil}` : "", "alikhlaspokek.my.id"].filter(Boolean).join("  |  ");
      const W = 96, H = 68, GX = 4, GY = 4, MX = single ? 1 : 7, MY = single ? 1 : 6, PER_PAGE = single ? 1 : 8, HD = 20;
      const fit = (txt, size, maxW, style) => {
        doc.setFont("helvetica", style); doc.setFontSize(size);
        while (size > 4 && doc.getTextWidth(txt) > maxW) { size -= 0.25; doc.setFontSize(size); }
      };
      rows.forEach((r, i) => {
        const pos = i % PER_PAGE;
        if (i > 0 && pos === 0) doc.addPage();
        const x = MX + (pos % 2) * (W + GX);
        const y = MY + Math.floor(pos / 2) * (H + GY);
        const mid = x + W / 2;
        doc.setDrawColor(0, 0, 0); doc.setTextColor(0, 0, 0);
        doc.setLineWidth(0.9);
        doc.rect(x, y, W, H);
        doc.line(x, y + HD, x + W, y + HD);
        // Kepala: logo kiri, teks tengah
        if (logo) doc.addImage(logo, "PNG", x + 3.5, y + 2.75, 14.5, 14.5, undefined, "FAST");
        const hx = x + 20 + (W - 24) / 2, hw = W - 26;
        fit(HEAD1, 7.2, hw, "bold"); doc.text(HEAD1, hx, y + 4.3, { align: "center" });
        fit(HEAD2, 7.2, hw, "bold"); doc.text(HEAD2, hx, y + 7.4, { align: "center" });
        fit(HEAD3, 13, hw, "bold"); doc.text(HEAD3, hx, y + 12.4, { align: "center" });
        fit(HEAD4, 5, hw, "normal"); doc.text(HEAD4, hx, y + 15.5, { align: "center" });
        // Email (dari Profil masjid) dan tautan aplikasi di kepala kupon
        fit(HEAD5, 5, hw, "normal"); doc.text(HEAD5, hx, y + 18, { align: "center" });
        // Isi kupon
        fit("KUPON PENERIMAAN DAGING QURBAN", 8.5, W - 8, "bold");
        doc.text("KUPON PENERIMAAN DAGING QURBAN", mid, y + HD + 5.2, { align: "center" });
        fit(`TAHUN ${th} H`, 8.5, W - 8, "bold");
        doc.text(`TAHUN ${th} H`, mid, y + HD + 9.2, { align: "center" });
        fit(String(r.kupon_no), 11, W - 8, "bold");
        doc.text(String(r.kupon_no), mid, y + HD + 14.4, { align: "center" });
        drawQr(doc, "QRB1:" + r.kupon_token, mid - 11, y + HD + 16, 22);
        fit(String(r.nama), 10, W - 8, "bold");
        doc.text(String(r.nama), mid, y + HD + 42, { align: "center" });
        fit(`${KELOMPOK[r.kelompok] || r.kelompok} · ${num(r.jumlah_paket)} paket`, 8.5, W - 8, "bold");
        doc.text(`${KELOMPOK[r.kelompok] || r.kelompok} · ${num(r.jumlah_paket)} paket`, mid, y + HD + 46, { align: "center" });
      });
      const fileName = `Kupon-Qurban-${fileLabel || th + "H"}.pdf`;
      if (c.deliverPdf) c.deliverPdf(doc, fileName, job); else doc.save(fileName);
    } catch (err) {
      console.error("Kupon PDF:", err);
      toast("Kupon gagal dibuat.");
    } finally {
      if (c.endPdfJob) c.endPdfJob(job);
    }
  }


  /* ---------- Sertifikat Shohibul Qurban ---------- */
  /* Font tulisan tangan untuk nama (dimuat sekali dari internet; jika gagal, pakai huruf miring biasa) */
  let scriptFont = null;   // null = belum dicoba, false = gagal, string = base64
  async function loadScriptFont() {
    if (scriptFont !== null) return scriptFont;
    const urls = [
      "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/kaushanscript/KaushanScript-Regular.ttf",
      "https://raw.githubusercontent.com/google/fonts/main/ofl/kaushanscript/KaushanScript-Regular.ttf",
      "https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/greatvibes/GreatVibes-Regular.ttf"
    ];
    for (const u of urls) {
      try {
        const res = await fetch(u);
        if (!res.ok) continue;
        const bytes = new Uint8Array(await res.arrayBuffer());
        let bin = "";
        for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
        scriptFont = btoa(bin);
        return scriptFont;
      } catch (e) { /* coba alamat berikutnya */ }
    }
    scriptFont = false;
    return false;
  }

  async function sertifikatPdf(list, mode, fileLabel) {
    const c = ctx();
    if (!list.length) { toast("Belum ada peserta untuk dibuatkan sertifikat."); return; }
    if (!window.jspdf?.jsPDF) { toast("Komponen PDF belum termuat. Muat ulang aplikasi."); return; }
    const job = c.startPdfJob ? c.startPdfJob(mode) : null;
    try {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const W = 210, H = 297, th = activeYear();
      const logo = await c.loadImageAsPngDataUrl?.("logo-masjid.png", 600).catch(() => null);
      let hasScript = false;
      try {
        const b64 = await loadScriptFont();
        if (b64) {
          doc.addFileToVFS("NamaScript.ttf", b64);
          doc.addFont("NamaScript.ttf", "NamaScript", "normal");
          hasScript = true;
        }
      } catch (e) { hasScript = false; }
      // Teks sertifikat (ubah di sini bila perlu)
      const LOKASI = "Kawunganten";   // nama desa pada baris tanggal
      const tglVal = $("qpCertTgl")?.value;
      const tglObj = tglVal ? new Date(tglVal + "T12:00:00") : new Date();
      const tanggal = tglObj.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
      const GOLD = [201, 166, 91], GREEN = [26, 87, 66];
      const fit = (txt, size, maxW, font, style) => {
        doc.setFont(font, style); doc.setFontSize(size);
        while (size > 8 && doc.getTextWidth(txt) > maxW) { size -= 0.5; doc.setFontSize(size); }
      };
      const line = (x1, y1, x2, y2, w, col = GOLD) => { doc.setDrawColor(...col); doc.setLineWidth(w); doc.line(x1, y1, x2, y2); };

      const drawPage = (r) => {
        // Latar gradasi putih -> hijau muda
        const steps = 60, hh = H / steps;
        for (let i = 0; i < steps; i++) {
          const t = Math.max(0, (i / steps - 0.3) / 0.7);
          doc.setFillColor(Math.round(251 - 90 * t), Math.round(253 - 35 * t), Math.round(251 - 62 * t));
          doc.rect(0, i * hh, W, hh + 0.4, "F");
        }
        // Watermark logo
        if (logo) {
          doc.setGState(new doc.GState({ opacity: 0.09 }));
          doc.addImage(logo, "PNG", W / 2 - 62, 105, 124, 124, undefined, "FAST");
          doc.setGState(new doc.GState({ opacity: 1 }));
        }
        // Sudut kiri atas: empat garis siku emas bersusun
        [[2.8, 6.8, 79, 76, 0.45], [7.5, 11.1, 68, 64, 0.9], [12.4, 16, 61, 63, 0.45], [17.5, 20.7, 54.5, 60, 0.8]].forEach(([x, y, yEnd, xEnd, w]) => {
          line(x, yEnd, x, y, w); line(x, y, xEnd, y, w);
        });
        // Sudut kanan bawah: cermin dari kiri atas
        [[2.8, 6.8, 79, 76, 0.45], [7.5, 11.1, 68, 64, 0.9], [12.4, 16, 61, 63, 0.45], [17.5, 20.7, 54.5, 60, 0.8]].forEach(([x, y, yEnd, xEnd, w]) => {
          line(W - x, H - yEnd, W - x, H - y, w); line(W - x, H - y, W - xEnd, H - y, w);
        });
        // Sudut kanan atas: segitiga hijau + dua garis emas sejajar
        doc.setFillColor(...GREEN); doc.triangle(W - 77, 0, W, 0, W, 31, "F");
        line(W - 92, 0, W, 36.8, 1); line(W - 106, 0, W, 42.4, 0.4);
        // Sudut kiri bawah: segitiga hijau + dua garis emas sejajar
        doc.setFillColor(...GREEN); doc.triangle(0, H - 27, 0, H, 55, H, "F");
        line(0, H - 37, 75, H, 1); line(0, H - 46, 94, H, 0.4);

        const mid = W / 2;
        // Kop
        if (logo) doc.addImage(logo, "PNG", mid - 17, 21, 34, 34, undefined, "FAST");
        doc.setTextColor(10, 10, 10);
        fit("DEWAN KEMAKMURAN MASJID (DKM)", 16, 130, "helvetica", "bold");
        doc.text("DEWAN KEMAKMURAN MASJID (DKM)", mid, 66, { align: "center" });
        fit("MASJID JAMI AL-IKHLAS", 27, 150, "helvetica", "bold");
        doc.text("MASJID JAMI AL-IKHLAS", mid, 76, { align: "center" });
        fit("Dsn. Pokek RW. 004 Ds. Kawunganten Kec. Cikaum Kab. Subang", 9, 140, "helvetica", "bold");
        doc.text("Dsn. Pokek RW. 004 Ds. Kawunganten Kec. Cikaum Kab. Subang", mid, 82.5, { align: "center" });
        line(mid - 70, 87, mid + 70, 87, 0.25);
        doc.setFillColor(...GOLD); doc.circle(mid, 87, 0.9, "F");

        // Isi
        doc.setTextColor(20, 20, 20);
        doc.setFont("times", "bold"); doc.setFontSize(15);
        doc.text("Mengucapkan terima kasih kepada :", mid, 102, { align: "center" });
        doc.setTextColor(...GOLD.map((v) => v - 18));
        const nama = String(r.nama);
        if (hasScript) {
          fit(nama, 40, 112, "NamaScript", "normal");
          doc.text(nama, mid, 126, { align: "center" });
          const nw = doc.getTextWidth(nama);
          doc.setFontSize(70);
          doc.text("(", mid - nw / 2 - 11, 128, { align: "center" });
          doc.text(")", mid + nw / 2 + 11, 128, { align: "center" });
        } else {
          fit(nama, 42, 150, "times", "bolditalic");
          doc.text(nama, mid, 124, { align: "center" });
        }
        doc.setTextColor(20, 20, 20);
        doc.setFont("times", "bold"); doc.setFontSize(15);
        doc.text("Sebagai :", mid, 142, { align: "center" });
        doc.setFont("helvetica", "bold"); doc.setFontSize(26);
        doc.text("Shohibul Qurban", mid, 156, { align: "center" });
        doc.setFontSize(17);
        doc.text(`Tahun ${th} H`, mid, 167, { align: "center" });
        doc.setFont("times", "normal"); doc.setFontSize(14);
        [
          "Kami segenap panitia mengucapkan terima kasih yang tulus",
          "kepada para shohibul qurban yang telah mempercayakan",
          "penyaluran hewan qurbannya kepada kami.",
          "Semoga Allah SWT menerima qurban ini sebagai ibadah terbaik",
          "dan membalasnya dengan keberkahan yang berlimpah."
        ].forEach((t, i) => doc.text(t, mid, 181.5 + i * 8.1, { align: "center" }));
        doc.setFontSize(13);
        doc.text(`${LOKASI}, ${tanggal}`, mid, 237, { align: "center" });
        doc.setFont("times", "bold"); doc.setFontSize(15);
        doc.text("Horkat Kami,", mid, 253.5, { align: "center" });
        doc.text("Panitia Pemotongan Hewan Qurban", mid, 262.5, { align: "center" });
        doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(...GREEN);
        doc.text("alikhlaspokek.my.id", mid, 282, { align: "center" });
      };

      list.forEach((r, i) => { if (i > 0) doc.addPage(); drawPage(r); });
      const safe = (t) => String(t).replace(/[^\w\-]+/g, "-").replace(/^-+|-+$/g, "");
      const fileName = list.length === 1
        ? `Sertifikat-Qurban-${safe(list[0].nama)}-${th}H.pdf`
        : `Sertifikat-Qurban-${fileLabel || th + "H"}.pdf`;
      if (c.deliverPdf) c.deliverPdf(doc, fileName, job); else doc.save(fileName);
    } catch (err) {
      console.error("Sertifikat PDF:", err);
      toast("Sertifikat gagal dibuat.");
    } finally {
      if (c.endPdfJob) c.endPdfJob(job);
    }
  }
  const filteredPeserta = () => {
    const q = $("qpSearch").value.trim().toLowerCase();
    const f = $("qpFilterPeriode") ? $("qpFilterPeriode").value : "all";
    return peserta.filter((r) => (!q || String(r.nama).toLowerCase().includes(q)) &&
      (f === "all" || (f === "none" ? !num(r.periode) : num(r.periode) === parseInt(f, 10))));
  };

  /* ---------- QR Code & Scan kupon ---------- */
  /* Muat library QR dengan cadangan alamat bila CDN utama gagal */
  const LIBS = {
    jsQR: ["https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js", "https://unpkg.com/jsqr@1.4.0/dist/jsQR.js", "https://cdnjs.cloudflare.com/ajax/libs/jsQR/1.4.0/jsQR.min.js"],
    qrcode: ["https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js", "https://unpkg.com/qrcode-generator@1.4.4/qrcode.js", "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"]
  };
  const loadScript = (src) => new Promise((resolve) => {
    const el = document.createElement("script");
    el.src = src; el.onload = () => resolve(true); el.onerror = () => { el.remove(); resolve(false); };
    document.head.appendChild(el);
  });
  async function ensureLib(name) {
    if (typeof window[name] === "function") return true;
    for (const src of LIBS[name]) {
      if (await loadScript(src) && typeof window[name] === "function") return true;
    }
    return false;
  }
  function newToken() {
    const a = new Uint8Array(8);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  function drawQr(doc, text, x, y, size) {
    const qr = window.qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const cell = size / (n + 4);            // 2 modul ruang kosong di tiap sisi
    doc.setFillColor(255, 255, 255);
    doc.rect(x, y, size, size, "F");
    doc.setFillColor(0, 0, 0);
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        if (qr.isDark(r, col)) doc.rect(x + (col + 2) * cell, y + (r + 2) * cell, cell + 0.02, cell + 0.02, "F");
      }
    }
  }
  const fmtWaktu = (iso) => {
    try { return new Date(iso).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); }
    catch (e) { return ""; }
  };
  function statusAmbil(r) {
    if (!r.kupon_no) return `<span class="muted">-</span>`;
    return r.diambil_at ? `<span class="qr-ok">Diambil ${esc(fmtWaktu(r.diambil_at))}</span>` : `<span class="muted">Belum</span>`;
  }

  let stream = null, scanTimer = null, scanBusy = false, lastScan = { code: "", at: 0 };
  function stopScan() {
    if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    const v = $("qsVideo");
    if (v) v.srcObject = null;
    if ($("qsCam")) $("qsCam").hidden = true;
    if ($("qsStartBtn")) { $("qsStartBtn").classList.remove("hidden"); $("qsStopBtn").classList.add("hidden"); }
  }
  async function startScan() {
    setMsg("qsCamMsg", "Menyiapkan pemindai...");
    if (!(await ensureLib("jsQR"))) { setMsg("qsCamMsg", "Pemindai QR gagal dimuat (cek koneksi internet). Sementara gunakan input nomor kupon."); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setMsg("qsCamMsg", "Browser ini tidak mendukung kamera. Gunakan input nomor kupon."); return; }
    setMsg("qsCamMsg", "Membuka kamera...");
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    } catch (err) {
      console.error("Kamera:", err);
      setMsg("qsCamMsg", "Kamera tidak bisa dibuka. Izinkan akses kamera di browser, atau ketik nomor kupon.");
      return;
    }
    const v = $("qsVideo");
    v.srcObject = stream;
    await v.play().catch(() => {});
    $("qsCam").hidden = false;
    $("qsStartBtn").classList.add("hidden");
    $("qsStopBtn").classList.remove("hidden");
    setMsg("qsCamMsg", "Arahkan kamera ke QR pada kupon.", true);
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d", { willReadFrequently: true });
    scanTimer = setInterval(() => {
      if (scanBusy || !v.videoWidth) return;
      const w = 480, h = Math.round(w * v.videoHeight / v.videoWidth);
      canvas.width = w; canvas.height = h;
      g.drawImage(v, 0, 0, w, h);
      const img = g.getImageData(0, 0, w, h);
      const hit = window.jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
      if (hit && hit.data) {
        const now = Date.now();
        if (hit.data === lastScan.code && now - lastScan.at < 4000) return;   // cegah scan ganda berturut-turut
        lastScan = { code: hit.data, at: now };
        submitKode(hit.data);
      }
    }, 250);
  }
  function showResult(kind, title, d, extra) {
    const el = $("qsResult");
    el.className = "qs-result " + kind;
    const info = d && d.nama
      ? `<p class="qs-name">${esc(d.nama)}</p><p>${esc(KELOMPOK[d.kelompok] || d.kelompok || "")} · ${nf.format(num(d.jumlah_paket))} paket · ${esc(d.kupon_no || "")}</p>`
      : "";
    el.innerHTML = `<b class="qs-status">${esc(title)}</b>${info}${extra ? `<p>${esc(extra)}</p>` : ""}`;
    if (navigator.vibrate) navigator.vibrate(kind === "ok" ? 120 : [80, 60, 80]);
  }
  async function submitKode(kode) {
    const c = ctx();
    if (!c.canQurban || !c.client || scanBusy) return;
    kode = String(kode || "").trim();
    if (!kode) return;
    scanBusy = true;
    try {
      const { data, error } = await c.client.rpc("qurban_scan_kupon", { p_kode: kode, p_tahun: activeYear() });
      if (error) throw error;
      const d = data || {};
      if (d.status === "ok") showResult("ok", "✔ Tercatat: daging diserahkan", d, "Diambil " + fmtWaktu(d.diambil_at));
      else if (d.status === "sudah") showResult("warn", "Kupon SUDAH dipakai", d, "Sudah diambil pada " + fmtWaktu(d.diambil_at) + ". Jangan serahkan lagi.");
      else if (d.status === "beda_tahun") showResult("bad", "Kupon tahun lain", d, `Kupon ini untuk tahun ${d.tahun_hijriah} H, bukan ${activeYear()} H.`);
      else if (d.status === "ditolak") showResult("bad", "Akses ditolak", null, "Hanya pengurus yang dapat mencatat pengambilan.");
      else showResult("bad", "Kupon tidak ditemukan", null, "Kode tidak dikenal. Pastikan kupon asli dan tahun periode sudah benar.");
      if (d.status === "ok") { $("qsManual").value = ""; await loadPenerima(true); }
    } catch (err) {
      console.error("Scan kupon:", err);
      showResult("bad", "Gagal memproses", null, `Pastikan ${SQL_SCAN} sudah dijalankan di Supabase. (${err.message || err})`);
    } finally {
      scanBusy = false;
    }
  }
  async function batalAmbil(id) {
    const r = penerima.find((x) => x.id === id);
    if (!r || !window.confirm(`Batalkan catatan pengambilan ${r.nama}?`)) return;
    const { error } = await ctx().client.from("qurban_penerima").update({ diambil_at: null, diambil_oleh: null }).eq("id", id);
    if (error) { toast("Gagal membatalkan: " + error.message); return; }
    await loadPenerima(true);
  }
  // Urutkan menurut nomor kupon dari yang terkecil (QRB-001, QRB-002, ... QRB-010).
  const nomorKupon = (r) => { const m = /(\d+)\s*$/.exec(r.kupon_no || ""); return m ? parseInt(m[1], 10) : Infinity; };
  const urutKupon = (a, b) => nomorKupon(a) - nomorKupon(b) || String(a.kupon_no || "").localeCompare(String(b.kupon_no || ""));

  function renderScan() {
    if (!$("qsList")) return;
    $("qsListTitle").textContent = `Rekap Penerimaan Daging Qurban Tahun ${activeYear()} H`;
    const issued = penerima.filter((r) => r.kupon_no);
    const done = issued.filter((r) => r.diambil_at);
    $("qsDone").textContent = nf.format(done.length);
    $("qsPending").textContent = nf.format(issued.length - done.length);
    $("qsPaket").textContent = nf.format(done.reduce((t, r) => t + num(r.jumlah_paket), 0)) + " / " + nf.format(issued.reduce((t, r) => t + num(r.jumlah_paket), 0));
    const f = $("qsFilter").value;
    let list = f === "done" ? done : f === "pending" ? issued.filter((r) => !r.diambil_at) : issued;
    list = [...list].sort(urutKupon);
    if (!list.length) {
      $("qsList").innerHTML = `<p class="empty-state">${issued.length ? "Tidak ada data." : "Belum ada kupon yang diterbitkan."}</p>`;
      return;
    }
    const pg = Pager.view("qsList", list, [f, activeYear()].join("|"), renderScan, 10);
    const body = pg.rows.map((r, i) => `<tr><td>${pg.offset + i + 1}</td><td>${esc(r.nama)}</td><td data-label="Kelompok">${KELOMPOK[r.kelompok] || esc(r.kelompok)}</td>
      <td class="qr-num" data-label="Paket">${nf.format(num(r.jumlah_paket))}</td><td data-label="Kupon"><span class="qr-no">${esc(r.kupon_no)}</span></td><td data-label="Status">${statusAmbil(r)}</td>
      <td>${r.diambil_at ? `<button class="btn btn-muted" type="button" data-sbatal="${r.id}">Batalkan</button>` : ""}</td></tr>`).join("");
    $("qsList").innerHTML = `<div class="upz-pub-scroll"><table class="upz-pub-table qr-table qr-cards"><thead><tr><th>No</th><th>Nama</th><th>Kelompok</th><th class="qr-num">Paket</th><th>Kupon</th><th>Status</th><th></th></tr></thead><tbody>${body}</tbody></table></div>${pg.html}`;
  }

  /* ---------- Laporan Qurban (PDF) ---------- */
  const KETUA_KEY = "qurban_ketua_panitia";
  const loadKetua = () => { try { return localStorage.getItem(KETUA_KEY) || ""; } catch (e) { return ""; } };
  const saveKetua = (v) => { try { localStorage.setItem(KETUA_KEY, v); } catch (e) { /* abaikan */ } };

  const LAPORAN = { R: "Ringkasan", P: "Peserta", N: "Penerima", S: "Kupon" };
  async function laporanPdf(mode, key) {
    const ql = (suffix) => $("ql" + key + suffix);
    const c = ctx();
    if (!c.canQurban || !c.client) return;
    if (!window.jspdf?.jsPDF) { toast("Komponen PDF belum termuat. Muat ulang aplikasi."); return; }
    const secR = key === "R", secP = key === "P", secN = key === "N", secS = key === "S";
    if (!ql("Tgl").value) { setMsg("ql" + key + "Msg", "Pilih tanggal cetak terlebih dahulu."); return; }
    const th = activeYear();
    setMsg("ql" + key + "Msg", "Menyiapkan laporan...");
    [ql("PdfBtn"), ql("CetakBtn"), ql("PreviewBtn")].forEach((b) => { if (b) b.disabled = true; });
    const job = c.startPdfJob ? c.startPdfJob(mode) : null;
    try {
      const [rp1, rp2] = await Promise.all([
        c.client.from("qurban_peserta").select("*").eq("tahun_hijriah", th).order("created_at", { ascending: true }),
        c.client.from("qurban_penerima").select("*").eq("tahun_hijriah", th).order("created_at", { ascending: true })
      ]);
      if (rp1.error) throw rp1.error;
      if (rp2.error) throw rp2.error;
      const P = rp1.data || [], N = rp2.data || [];

      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
      const margin = 10, cw = pw - margin * 2;

      // Kop surat DKM (kop.jpeg 1600x350) dengan baris pertama diganti.
      const kop = await c.loadImageAsPngDataUrl("kop.jpeg", 1800);
      // kop.jpeg punya ruang putih 104px di bagian atas, jadi dikurangkan.
      const hw = cw, hh = hw * (350 / 1600), hy = MARGIN_ATAS_LAPORAN - hw * (104 / 1600);
      if (kop) {
        doc.addImage(kop, "PNG", margin, hy, hw, hh, undefined, "FAST");
        const px = hw / 1600;
        const L1 = "PANITIA PEMOTONGAN HEWAN QURBAN";
        doc.setFillColor(255, 255, 255);
        doc.rect(margin + 300 * px, hy + 104 * px, 1035 * px, 60 * px, "F");
        doc.setTextColor(0, 0, 0);
        doc.setFont("helvetica", "bold");
        let sz = 49 * px * 72 / 25.4;
        doc.setFontSize(sz);
        while (sz > 6 && doc.getTextWidth(L1) > 984 * px) { sz -= 0.2; doc.setFontSize(sz); }
        doc.text(L1, margin + 812 * px, hy + 147 * px, { align: "center" });
      } else {
        doc.setTextColor(0, 0, 0);
        doc.setFont("helvetica", "bold"); doc.setFontSize(11);
        doc.text("PANITIA PEMOTONGAN HEWAN QURBAN", pw / 2, 16 + MARGIN_ATAS_TAMBAHAN, { align: "center" });
        doc.setFontSize(13);
        doc.text("MASJID JAMI' AL-IKHLAS DUSUN POKEK", pw / 2, 23 + MARGIN_ATAS_TAMBAHAN, { align: "center" });
        doc.setFont("helvetica", "normal"); doc.setFontSize(8);
        doc.text("Dusun Pokek RT 016/004 Desa Kawunganten, Kec. Cikaum - Subang - Jawa Barat 41266", pw / 2, 29 + MARGIN_ATAS_TAMBAHAN, { align: "center", maxWidth: cw });
        doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.6); doc.line(margin, 34 + MARGIN_ATAS_TAMBAHAN, pw - margin, 34 + MARGIN_ATAS_TAMBAHAN);
      }
      let y = (kop ? hy + hh : 34 + MARGIN_ATAS_TAMBAHAN) + 7;

      // Judul
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "bold"); doc.setFontSize(12);
      doc.text("LAPORAN PELAKSANAAN QURBAN", pw / 2, y, { align: "center" });
      doc.text("MASJID JAMI' AL-IKHLAS DUSUN POKEK", pw / 2, y + 5.5, { align: "center" });
      doc.setFont("helvetica", "normal"); doc.setFontSize(10);
      doc.text(`Rekap ${LAPORAN[key]} · Tahun ${th} H`, pw / 2, y + 11, { align: "center" });
      y += 17;

      const line = { lineColor: [0, 0, 0], lineWidth: 0.2 };
      const grid = {
        theme: "grid",
        styles: { font: "helvetica", fontSize: 8.5, textColor: [0, 0, 0], cellPadding: 1.8, valign: "middle", overflow: "linebreak", fillColor: [255, 255, 255], ...line },
        headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: "bold", halign: "center", ...line },
        bodyStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], ...line },
        footStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: "bold", ...line },
        margin: { left: margin, right: margin, top: MARGIN_ATAS_LAPORAN, bottom: 18 }
      };
      let letter = 0;
      const heading = (text) => {
        if (y > ph - 40) { doc.addPage(); y = MARGIN_ATAS_LAPORAN + 6; }
        doc.setFont("helvetica", "bold"); doc.setFontSize(9.5); doc.setTextColor(0, 0, 0);
        doc.text(text, margin, y);
        y += 2.5;
      };
      const after = () => { y = doc.lastAutoTable.finalY + 7; };

      const masuk = P.reduce((t, r) => t + num(r.masuk), 0);
      const target = P.reduce((t, r) => t + num(r.harga), 0);
      const sisa = P.reduce((t, r) => t + sisaOf(r), 0);
      const sapi = P.filter((r) => r.jenis_hewan === "SAPI").length;
      const domba = P.filter((r) => r.jenis_hewan === "DOMBA").length;
      const kam = P.length - sapi - domba;
      const pen = N.length, paket = N.reduce((t, r) => t + num(r.jumlah_paket), 0);
      const ambil = N.filter((r) => r.diambil_at).reduce((t, r) => t + num(r.jumlah_paket), 0);

      if (secR) {
        heading("Ringkasan");
        const pct = target > 0 ? ` (${Math.round(masuk / target * 100)}%)` : "";
        doc.autoTable({
          ...grid, startY: y, body: [
            ["Jumlah peserta", `${nf.format(P.length)} orang`],
            ["Hewan qurban", hewanText(sapi, kam, domba, " · ")],
            ["Target biaya", rp(target)],
            ["Uang masuk", rp(masuk) + pct],
            ["Sisa tagihan", rp(sisa)],
            ["Penerima daging", `${nf.format(pen)} penerima · ${nf.format(paket)} paket`],
            ["Paket sudah diambil", `${nf.format(ambil)} dari ${nf.format(paket)} paket`]
          ],
          columnStyles: { 0: { cellWidth: 60 } }
        });
        after();
      }
      if (secP) {
        // Satu tabel: No, Nama Peserta, Jenis Hewan Qurban, Periode Pemotongan, Ket.
        doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(0, 0, 0);
        doc.text("Rekap Peserta Qurban", margin + 4, y);
        y += 4;
        const urut = [...P].sort((a, b) => periodeUrut(a.periode) - periodeUrut(b.periode));
        const periodeTxt = (r) => (periodeLabel(r.periode) || "-");
        doc.autoTable({
          ...grid, startY: y,
          styles: { ...grid.styles, fontSize: 9.5, cellPadding: 2.6, minCellHeight: 8, halign: "left" },
          head: [["No.", "Nama Peserta", "Jenis Hewan Qurban", "Periode Pemotongan", "Ket"]],
          body: urut.length ? urut.map((r, i) => [i + 1, r.nama, HEWAN[r.jenis_hewan] || r.jenis_hewan, periodeTxt(r), ""])
            : [[{ content: "Belum ada peserta qurban.", colSpan: 5, styles: { halign: "center" } }]],
          columnStyles: { 0: { cellWidth: 14, halign: "center" }, 2: { cellWidth: 40, halign: "center" }, 3: { cellWidth: 44, halign: "center" }, 4: { cellWidth: 24 } }
        });
        after();
      }
      if (secN) {
        heading("Rekap Penerima Daging Qurban");
        const keys = [...Object.keys(KELOMPOK).filter((k) => N.some((r) => r.kelompok === k)), ...[...new Set(N.map((r) => r.kelompok))].filter((k) => !KELOMPOK[k])];
        const rows = keys.map((k, i) => {
          const g = N.filter((r) => r.kelompok === k);
          return [i + 1, KELOMPOK[k] || k, g.length, g.reduce((t, r) => t + num(r.jumlah_paket), 0), g.filter((r) => r.diambil_at).reduce((t, r) => t + num(r.jumlah_paket), 0)];
        });
        doc.autoTable({
          ...grid, startY: y,
          head: [["No", "Kelompok", "Penerima", "Paket", "Sudah Diambil"]],
          body: rows.length ? rows : [[{ content: "Belum ada data penerima.", colSpan: 5, styles: { halign: "center" } }]],
          foot: rows.length ? [[{ content: "Jumlah", colSpan: 2, styles: { halign: "center" } }, { content: nf.format(pen), styles: { halign: "center" } }, { content: nf.format(paket), styles: { halign: "center" } }, { content: nf.format(ambil), styles: { halign: "center" } }]] : undefined,
          columnStyles: { 0: { cellWidth: 10, halign: "center" }, 2: { halign: "center" }, 3: { halign: "center" }, 4: { halign: "center" } }
        });
        after();
      }

      if (secS) {
        const K = N.filter((r) => r.kupon_no);
        const sudahK = K.filter((r) => r.diambil_at).sort(urutKupon);
        const belumK = K.filter((r) => !r.diambil_at).sort(urutKupon);
        const pkt = (a) => a.reduce((t, r) => t + num(r.jumlah_paket), 0);
        const namaKel = (k) => KELOMPOK[k] || k;
        // Lebar kolom seragam untuk kedua daftar kupon (sudah & belum diambil)
        const kolomKupon = {
          0: { cellWidth: 10, halign: "center" },
          1: { cellWidth: 52 },
          2: { cellWidth: 38 },
          3: { cellWidth: 32, halign: "center" },
          4: { cellWidth: 20, halign: "center" }
        };
        heading("Ringkasan Kupon");
        doc.autoTable({
          ...grid, startY: y, body: [
            ["Kupon diterbitkan", `${nf.format(K.length)} kupon · ${nf.format(pkt(K))} paket`],
            ["Sudah diambil", `${nf.format(sudahK.length)} kupon · ${nf.format(pkt(sudahK))} paket`],
            ["Belum diambil", `${nf.format(belumK.length)} kupon · ${nf.format(pkt(belumK))} paket`]
          ],
          columnStyles: { 0: { cellWidth: 60 } }
        });
        after();

        heading("Rekap per Kelompok");
        const kelKeys = [...new Set(K.map((r) => r.kelompok))].sort((a, b) => {
          const ia = Object.keys(KELOMPOK).indexOf(a), ib = Object.keys(KELOMPOK).indexOf(b);
          return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
        });
        const kelRows = kelKeys.map((k, i) => {
          const g = K.filter((r) => r.kelompok === k), d = g.filter((r) => r.diambil_at);
          return [i + 1, namaKel(k), g.length, d.length, g.length - d.length, pkt(d)];
        });
        doc.autoTable({
          ...grid, startY: y,
          head: [["No", "Kelompok", "Kupon", "Sudah Diambil", "Belum Diambil", "Paket Tersalurkan"]],
          body: kelRows.length ? kelRows : [[{ content: "Belum ada kupon yang diterbitkan.", colSpan: 6, styles: { halign: "center" } }]],
          foot: kelRows.length ? [[{ content: "Jumlah", colSpan: 2, styles: { halign: "center" } }, ...[K.length, sudahK.length, belumK.length, pkt(sudahK)].map((v) => ({ content: nf.format(v), styles: { halign: "center" } }))]] : undefined,
          columnStyles: { 0: { cellWidth: 10, halign: "center" }, 2: { halign: "center" }, 3: { halign: "center" }, 4: { halign: "center" }, 5: { halign: "center" } }
        });
        after();

        heading(`Daftar Kupon Sudah Diambil (${sudahK.length})`);
        doc.autoTable({
          ...grid, startY: y,
          head: [["No", "Nama", "Kelompok", "No Kupon", "Paket", "Waktu Diambil"]],
          body: sudahK.length ? sudahK.map((r, i) => [i + 1, r.nama, namaKel(r.kelompok), r.kupon_no, nf.format(num(r.jumlah_paket)), fmtWaktu(r.diambil_at)])
            : [[{ content: "Belum ada kupon yang diambil.", colSpan: 6, styles: { halign: "center", fontStyle: "italic" } }]],
          columnStyles: kolomKupon
        });
        after();

        heading(`Daftar Kupon Belum Diambil (${belumK.length})`);
        doc.autoTable({
          ...grid, startY: y,
          head: [["No", "Nama", "Kelompok", "No Kupon", "Paket"]],
          body: belumK.length ? belumK.map((r, i) => [i + 1, r.nama, namaKel(r.kelompok), r.kupon_no, nf.format(num(r.jumlah_paket))])
            : [[{ content: "Semua kupon sudah diambil.", colSpan: 5, styles: { halign: "center", fontStyle: "italic" } }]],
          columnStyles: kolomKupon
        });
        after();
      }

      // Titimangsa dan tanda tangan
      const [yy, mm, dd] = ql("Tgl").value.split("-").map(Number);
      const tglCetak = new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(yy, mm - 1, dd)));
      const desa = String(c.profile?.village || "Kawunganten").replace(/^desa\s+/i, "").trim() || "Kawunganten";
      if (y + 47 > ph - 15) { doc.addPage(); y = MARGIN_ATAS_LAPORAN + 6; }
      const lc = pw * 0.27, rc = pw * 0.73, ry = y + 8;
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
      doc.text("Mengetahui,", lc, ry, { align: "center" });
      doc.text(`${desa}, ${tglCetak}`, rc, y, { align: "center", maxWidth: 75 });
      doc.text("Panitia Qurban,", rc, ry, { align: "center" });
      doc.setFont("helvetica", "bold"); doc.setFontSize(9);
      doc.text("Ketua DKM", lc, ry + 5, { align: "center" });
      doc.text("Ketua Panitia", rc, ry + 5, { align: "center" });
      doc.setFont("helvetica", "normal"); doc.setFontSize(11);
      const ketuaDkm = c.officerName ? c.officerName("ketua") : "";
      const ketuaPan = ql("Ketua").value.trim();
      if (ketuaDkm) doc.text(ketuaDkm, lc, ry + 29, { align: "center", maxWidth: 62 });
      if (ketuaPan) doc.text(ketuaPan, rc, ry + 29, { align: "center", maxWidth: 62 });
      doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.25);
      doc.line(lc - 24, ry + 31, lc + 24, ry + 31);
      doc.line(rc - 24, ry + 31, rc + 24, ry + 31);

      // Footer tiap halaman
      const pages = doc.getNumberOfPages();
      for (let p = 1; p <= pages; p++) {
        doc.setPage(p);
        doc.setDrawColor(0, 0, 0); doc.setLineWidth(0.15);
        doc.line(margin, ph - 9, pw - margin, ph - 9);
        doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(0, 0, 0);
        doc.text("DKM Masjid Jami Al-Ikhlas · Laporan Qurban " + LAPORAN[key] + " " + th + " H", margin, ph - 5);
        doc.text(`Halaman ${p} dari ${pages}`, pw - margin, ph - 5, { align: "right" });
        doc.text("alikhlaspokek.my.id", pw / 2, ph - 5, { align: "center" });
      }
      const fileName = `Laporan-Qurban-${LAPORAN[key]}-${th}H.pdf`;
      if (c.deliverPdf) c.deliverPdf(doc, fileName, job); else doc.save(fileName);
      setMsg("ql" + key + "Msg", "");
    } catch (err) {
      console.error("Laporan Qurban:", err);
      setMsg("ql" + key + "Msg", "Laporan gagal dibuat: " + (err.message || err));
    } finally {
      if (c.endPdfJob) c.endPdfJob(job);
      [ql("PdfBtn"), ql("CetakBtn"), ql("PreviewBtn")].forEach((b) => { if (b) b.disabled = false; });
    }
  }

  /* ---------- Pemasangan ---------- */
  function fillYearSelects() {
    const now = currentHijriYear(), cur = activeYear();
    const from = Math.min(now - 3, cur), to = Math.max(now + 3, cur);
    let html = "";
    for (let y = to; y >= from; y--) html += `<option value="${y}">${y} H</option>`;
    ["qpTahun", "qnTahun", "qsTahun", "qpFormTahun"].forEach((id) => {
      const el = $(id);
      if (!el) return;
      const rebuilt = el.options.length !== to - from + 1 || el.options[0].value !== String(to);
      if (rebuilt) el.innerHTML = html;
      // Isian tahun pada form tidak ditimpa saat pengurus sedang memilih / mengedit.
      if (id === "qpFormTahun" && !rebuilt && el.value && ($("qpId").value || el.dataset.touched)) return;
      el.value = String(cur);
    });
  }
  function changeYear(y) {
    if (!y || y < 1400 || y > 1700 || y === activeYear()) { fillYearSelects(); return; }
    tahun = y;
    loadedKey.peserta = loadedKey.penerima = null;
    peserta = []; penerima = [];
    stopScan();
    resetPesertaForm();
    resetPenerimaForm();
    if ($("qrTahun")) $("qrTahun").value = y;
    fillYearSelects();
    refresh(true);
  }

  /* ---------- Akun petugas qurban (khusus admin) ---------- */
  let staffList = [];
  let staffBusy = false;
  const shortName = (em) => {
    const dom = "@" + (ctx().usernameDomain || "");
    return String(em || "").endsWith(dom) ? String(em).slice(0, -dom.length) : em;
  };
  async function loadStaff() {
    const c = ctx();
    if (!c.client || !c.isAdmin) return;
    const box = $("qfList");
    try {
      const { data, error } = await c.client.rpc("qurban_staff_daftar");
      if (error) throw error;
      staffList = data || [];
      box.innerHTML = staffList.length
        ? `<div class="table-wrap qr-staff-wrap"><table class="qr-table qr-staff-table"><thead><tr><th>Username / Email</th><th>Ditambahkan</th><th>Aksi</th></tr></thead><tbody>${staffList.map((r) =>
            `<tr><td data-label="Username / Email">${esc(shortName(r.email))}</td><td data-label="Ditambahkan">${esc(String(r.created_at || "").slice(0, 10))}</td><td data-label="Aksi"><div class="qr-act"><button class="btn btn-muted" type="button" data-fdel="${esc(r.user_id)}">Hapus Akses</button></div></td></tr>`).join("")}</tbody></table></div>`
        : `<p class="empty-state">Belum ada petugas qurban.</p>`;
    } catch (err) {
      console.error("Daftar petugas:", err);
      box.innerHTML = `<p class="empty-state">Daftar belum dapat dimuat. Pastikan supabase-migration-qurban-petugas.sql sudah dijalankan.</p>`;
    }
  }
  async function addStaff(e) {
    e.preventDefault();
    const c = ctx();
    if (!c.isAdmin || !c.client || staffBusy) return;
    const raw = $("qfEmail").value.trim().toLowerCase();
    const pass = $("qfPass").value;
    if (!raw.includes("@") && !/^[a-z0-9._-]{3,30}$/.test(raw)) { setMsg("qfMsg", "Username 3-30 karakter: huruf kecil, angka, titik, garis bawah, atau strip."); return; }
    const email = c.toLoginEmail(raw);
    if (!raw || pass.length < 6) { setMsg("qfMsg", "Isi username dan kata sandi (minimal 6 karakter)."); return; }
    staffBusy = true;
    $("qfSaveBtn").disabled = true;
    setMsg("qfMsg", "Memproses...");
    try {
      // Klien kedua tanpa sesi agar login admin tidak tergantikan akun baru.
      const cfg = window.APP_CONFIG || {};
      const tmp = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "qurban-staff-tmp" }
      });
      const { error: suErr } = await tmp.auth.signUp({ email, password: pass });
      if (suErr && !/already|registered|exists/i.test(suErr.message || "")) {
        const m = /not allowed|disabled/i.test(suErr.message || "")
          ? "Pendaftaran akun dinonaktifkan di Supabase. Aktifkan 'Allow new users to sign up' di Authentication > Sign In / Providers."
          : suErr.message;
        throw new Error(m);
      }
      const { data, error } = await c.client.rpc("qurban_staff_tambah", { p_email: email });
      if (error) throw error;
      const d = data || {};
      if (d.status !== "ok") throw new Error(d.pesan || "Gagal mendaftarkan petugas.");
      const baru = !suErr;
      setMsg("qfMsg", baru ? "Akun petugas dibuat. Petugas dapat login dengan username dan kata sandi tersebut." : "Username/email sudah punya akun; akses petugas qurban ditambahkan (kata sandi lama tetap berlaku).", true);
      $("qfForm").reset();
      await loadStaff();
    } catch (err) {
      console.error("Tambah petugas:", err);
      setMsg("qfMsg", err.message || String(err));
    } finally {
      staffBusy = false;
      $("qfSaveBtn").disabled = false;
    }
  }
  async function delStaff(id) {
    const r = staffList.find((x) => x.user_id === id);
    if (!r || !window.confirm(`Cabut akses petugas qurban untuk ${shortName(r.email)}? Akunnya tidak dihapus, hanya aksesnya.`)) return;
    const { error } = await ctx().client.rpc("qurban_staff_hapus", { p_user_id: id });
    if (error) { toast("Gagal mencabut akses: " + error.message); return; }
    await loadStaff();
  }

  function refresh(force = false) {
    applyVisibility();
    fillYearSelects();
    const p = page();
    if (p === "qurban-ringkasan") loadSummary();
    else if (p === "profil") loadStaff();   // Akun Petugas Qurban kini di menu Profil
    else if (p === "qurban-peserta") loadPeserta(force);
    else if (p === "qurban-penerima" || p === "qurban-scan") loadPenerima(force);
    if (p !== "qurban-scan") stopScan();
  }

  function bind() {
    $("qfForm").addEventListener("submit", addStaff);
    $("qfList").addEventListener("click", (e) => {
      const b = e.target.closest("[data-fdel]");
      if (b) delStaff(b.dataset.fdel);
    });
    $("qpForm").addEventListener("submit", savePeserta);
    $("qpCancelBtn").addEventListener("click", resetPesertaForm);
    fillPeriodeControls();
    $("qpSearch").addEventListener("input", renderPeserta);
    if ($("qpFilterPeriode")) $("qpFilterPeriode").addEventListener("change", renderPeserta);
    $("qpList").addEventListener("change", (e) => {
      const s = e.target.closest("[data-pperiode]");
      if (s) setPeriode(s.dataset.pperiode, s.value);
    });
    $("qpHewan").addEventListener("change", suggestHarga);
    if ($("qpFormTahun")) $("qpFormTahun").addEventListener("change", () => { $("qpFormTahun").dataset.touched = "1"; });
    if ($("qpCertTgl") && !$("qpCertTgl").value) {
      const d = new Date();
      $("qpCertTgl").value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
    $("qpCertAllBtn").addEventListener("click", () => sertifikatPdf(filteredPeserta(), "save"));
    ["qpHarga", "qpMasuk"].forEach((i) => $(i).addEventListener("input", updateSisa));
    $("qpList").addEventListener("click", (e) => {
      const ed = e.target.closest("[data-pedit]");
      const del = e.target.closest("[data-pdel]");
      const cert = e.target.closest("[data-pcert]");
      if (cert) { const r = peserta.find((x) => x.id === cert.dataset.pcert); if (r) sertifikatPdf([r], "preview"); }
      if (ed) beginEditPeserta(ed.dataset.pedit);
      if (del) deletePeserta(del.dataset.pdel);
    });

    $("qnForm").addEventListener("submit", savePenerima);
    $("qnCancelBtn").addEventListener("click", resetPenerimaForm);
    $("qnSearch").addEventListener("input", renderPenerima);
    $("qnFilter").addEventListener("change", renderPenerima);
    $("qnImportBtn").addEventListener("click", () => $("qnImportFile").click());
    $("qnImportFile").addEventListener("change", (e) => importPenerima(e.target.files[0]));
    $("qnTemplateBtn").addEventListener("click", downloadTemplatePenerima);
    $("qnTerbitAllBtn").addEventListener("click", () => terbitkan(penerima.filter((r) => !r.kupon_no).map((r) => r.id)));
    $("qnPdfBtn").addEventListener("click", () => kuponPdf(filteredPenerima(), "save"));
    $("qnCetakBtn").addEventListener("click", () => kuponPdf(filteredPenerima(), "print"));
    $("qnList").addEventListener("click", (e) => {
      const ed = e.target.closest("[data-nedit]");
      const del = e.target.closest("[data-ndel]");
      const terbit = e.target.closest("[data-nterbit]");
      const cetak = e.target.closest("[data-ncetak]");
      if (ed) beginEditPenerima(ed.dataset.nedit);
      if (del) deletePenerima(del.dataset.ndel);
      if (terbit) terbitkan([terbit.dataset.nterbit]);
      if (cetak) {
        const r = penerima.find((x) => x.id === cetak.dataset.ncetak);
        if (r) kuponPdf([r], "preview", r.kupon_no);
      }
    });

    const hariIni = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })();
    Object.keys(LAPORAN).forEach((k) => {
      if (!$("ql" + k + "Panel")) return;
      $("ql" + k + "Ketua").value = loadKetua();
      $("ql" + k + "Ketua").addEventListener("input", () => {
        const v = $("ql" + k + "Ketua").value.trim();
        saveKetua(v);
        Object.keys(LAPORAN).forEach((o) => { if (o !== k && $("ql" + o + "Ketua")) $("ql" + o + "Ketua").value = $("ql" + k + "Ketua").value; });
      });
      if (!$("ql" + k + "Tgl").value) $("ql" + k + "Tgl").value = hariIni;
      $("ql" + k + "PreviewBtn").addEventListener("click", () => laporanPdf("preview", k));
      $("ql" + k + "PdfBtn")?.addEventListener("click", () => laporanPdf("save", k));
      $("ql" + k + "CetakBtn")?.addEventListener("click", () => laporanPdf("print", k));
    });

    $("qrTahun").addEventListener("change", () => {
      const y = parseInt($("qrTahun").value, 10);
      if (!y || y < 1400 || y > 1700) { $("qrTahun").value = activeYear(); return; }
      changeYear(y);
    });
    ["qpTahun", "qnTahun", "qsTahun"].forEach((id) => $(id).addEventListener("change", () => changeYear(parseInt($(id).value, 10))));

    $("qsStartBtn").addEventListener("click", startScan);
    $("qsStopBtn").addEventListener("click", () => { stopScan(); setMsg("qsCamMsg", ""); });
    $("qsManualBtn").addEventListener("click", () => submitKode($("qsManual").value));
    $("qsManual").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submitKode($("qsManual").value); } });
    $("qsFilter").addEventListener("change", renderScan);
    $("qsList").addEventListener("click", (e) => {
      const b = e.target.closest("[data-sbatal]");
      if (b) batalAmbil(b.dataset.sbatal);
    });
    window.addEventListener("pagehide", stopScan);

    document.addEventListener("kas:auth", () => {
      if (!ctx().canQurban) { peserta = []; penerima = []; }
      loadedKey.peserta = loadedKey.penerima = null;
      refresh(true);
    });
    document.addEventListener("kas:page", () => refresh());
    resetPesertaForm();
    resetPenerimaForm();
    applyVisibility();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();
