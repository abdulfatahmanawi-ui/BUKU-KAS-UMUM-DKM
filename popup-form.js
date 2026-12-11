/* Pop up form: memindahkan semua form isian ke dalam jendela pop up (modal).
   Tidak mengubah logika simpan/edit di app.js, upz.js, dan qurban.js. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };

  var CONFIG = [
    { form: "transactionForm", cancel: "cancelEditBtn", title: "formTitle", msg: "formMessage", heading: "Catat Transaksi", viaClass: true, noTrigger: true, appToast: true },
    { form: "qpForm", cancel: "qpCancelBtn", title: "qpFormTitle", msg: "qpMsg", heading: "Data Peserta Qurban", add: "＋ Tambah Peserta" },
    { form: "qnForm", cancel: "qnCancelBtn", title: "qnFormTitle", msg: "qnMsg", heading: "Data Penerima Daging", add: "＋ Tambah Penerima" },
    { form: "upzForm", cancel: "upzCancelBtn", title: "upzFormTitle", msg: "upzMsg", heading: "Data Muzaki (Form A)", add: "＋ Tambah Muzaki" },
    { form: "distForm", cancel: "distCancelBtn", title: "distFormTitle", msg: "distMsg", heading: "Data Mustahik (Form B)", add: "＋ Tambah Mustahik" },
    { form: "qfForm", msg: "qfMsg", dtitle: "Buat Akun Petugas", add: "＋ Buat Akun Petugas", resetForm: true },
    { form: "categoryForm", msg: "categoryMessage", dtitle: "Tambah Kategori Transaksi", add: "＋ Tambah Kategori", eyebrow: "PENGATURAN KATEGORI", clear: ["newCategoryName"] },
    { form: "profileForm", msg: "profileMessage", dtitle: "Ubah Profil Masjid", add: "Ubah Profil Masjid", eyebrow: "IDENTITAS DAN KOP LAPORAN", settings: true, wide: true },
    { form: "officersForm", msg: "officersMessage", dtitle: "Ubah Susunan Pengurus", add: "Ubah Susunan Pengurus", eyebrow: "PENGELOLAAN PENGURUS", settings: true, wide: true, appToast: true },
    { form: "jjForm", cancel: "jjCancel", msg: "jjMsg", dtitle: "Tambah Jadwal Jumat", dtitleEdit: "Ubah Jadwal Jumat", add: "＋ Tambah Jadwal Jumat", eyebrow: "KHUSUS PENGURUS", appToast: true },
    { form: "kgForm", cancel: "kgCancel", msg: "kgMsg", dtitle: "Tambah Kegiatan", dtitleEdit: "Ubah Kegiatan", add: "＋ Tambah Kegiatan", eyebrow: "KHUSUS PENGURUS", appToast: true },
    { form: "upzSettingsForm", msg: "upzSettingsMsg", dtitle: "Ubah Data Kop UPZ", add: "Ubah Data Kop UPZ", eyebrow: "IDENTITAS FORM A DAN FORM B", settings: true }
  ];

  var toastTimer;
  function toast(text) {
    var el = $("toast");
    if (!el || !text) return;
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 3200);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  var summaries = [];

  function build(cfg) {
    var form = $(cfg.form);
    if (!form || form.dataset.pf) return;
    form.dataset.pf = "1";

    var titleEl = cfg.title ? $(cfg.title) : null;
    var msgEl = cfg.msg ? $(cfg.msg) : null;
    var cancel = cfg.cancel ? $(cfg.cancel) : null;
    var st = { saved: false, snap: null };

    /* ---- kerangka pop up ---- */
    var dlg = document.createElement("dialog");
    dlg.className = "pf-dialog" + (cfg.wide ? " pf-wide" : "");
    var head = document.createElement("div");
    head.className = "pf-head";
    var hl = document.createElement("div");
    var eb = document.createElement("p");
    eb.className = "eyebrow green";
    var wrap = null;
    var oldEb = titleEl && titleEl.parentElement ? titleEl.parentElement.querySelector(".eyebrow") : null;
    eb.textContent = oldEb ? oldEb.textContent : (cfg.eyebrow || "INPUT DATA");
    hl.appendChild(eb);

    var bar, dynHead = null;
    if (titleEl) {
      wrap = titleEl.parentElement;
      bar = wrap.parentElement;
      hl.appendChild(titleEl);                       // judul asli (Tambah/Edit ...) pindah ke pop up
      var stat = document.createElement(titleEl.tagName);
      stat.textContent = cfg.heading;
      wrap.appendChild(stat);
      dlg.setAttribute("aria-labelledby", titleEl.id);
    } else {
      var h = document.createElement("h3");
      dynHead = h;
      h.id = cfg.form + "PfTitle";
      h.textContent = cfg.dtitle;
      hl.appendChild(h);
      dlg.setAttribute("aria-labelledby", h.id);
      var sec = form.closest("section") || form.parentNode;
      bar = sec.querySelector(".upz-head, .section-heading");
    }
    var x = document.createElement("button");
    x.type = "button"; x.className = "pf-x"; x.setAttribute("aria-label", "Tutup"); x.textContent = "×";
    head.appendChild(hl); head.appendChild(x);

    var body = document.createElement("div");
    body.className = "pf-body";

    /* ---- tombol pembuka / ringkasan di halaman ---- */
    var trigger = null, sum = null;
    if (!cfg.noTrigger) {
      trigger = document.createElement("button");
      trigger.type = "button"; trigger.className = "btn btn-primary pf-open"; trigger.textContent = cfg.add;
      if (cfg.settings) {
        sum = document.createElement("div");
        sum.className = "pf-summary";
        sum.innerHTML = '<dl class="pf-sum-list"></dl>';
        sum.appendChild(trigger);
        form.parentNode.insertBefore(sum, form);
        summaries.push({ form: form, sum: sum, last: "" });
      } else if (bar) {
        bar.classList.add("pf-bar");
        bar.appendChild(trigger);
      }
    }

    var help = form.nextElementSibling;
    var moveHelp = help && help.classList && help.classList.contains("help-text") ? help : null;
    if (moveHelp) body.appendChild(moveHelp);       // catatan penjelasan tampil di atas kolom
    body.appendChild(form);

    /* pesan galat yang letaknya di luar form dicerminkan ke dalam pop up */
    var mirror = null;
    if (msgEl && !form.contains(msgEl)) {
      mirror = document.createElement("p");
      mirror.className = "form-message pf-mirror";
      mirror.setAttribute("role", "status");
      body.appendChild(mirror);
    }
    dlg.appendChild(head); dlg.appendChild(body);
    document.body.appendChild(dlg);

    if (cancel) cancel.textContent = "Batal";

    /* ---- buka / tutup ---- */
    function snapshot() {
      st.snap = [].map.call(form.querySelectorAll("input,select,textarea"), function (e) {
        return e.type === "checkbox" ? e.checked : (e.type === "file" ? null : e.value);
      });
    }
    function restore() {
      var els = form.querySelectorAll("input,select,textarea");
      if (!st.snap || els.length !== st.snap.length) return;
      [].forEach.call(els, function (e, i) {
        if (e.type === "file") {
          if (e.value) { e.value = ""; e.dispatchEvent(new Event("change", { bubbles: true })); }
        } else if (e.type === "checkbox") {
          if (e.checked !== st.snap[i]) { e.checked = st.snap[i]; e.dispatchEvent(new Event("change", { bubbles: true })); }
        } else { e.value = st.snap[i]; }
      });
    }
    function clearMsg() {
      if (msgEl) { msgEl.textContent = ""; msgEl.classList.remove("success"); }
      if (mirror) { mirror.textContent = ""; mirror.classList.remove("success"); }
    }
    function show() {
      if (dlg.open) return;
      if (cfg.settings) snapshot();
      if (typeof dynHead !== "undefined" && dynHead && cfg.dtitleEdit && cancel) {
        dynHead.textContent = cancel.classList.contains("hidden") ? cfg.dtitle : cfg.dtitleEdit;
      }
      clearMsg();
      dlg.showModal();
      if (!window.matchMedia("(max-width:560px)").matches) {
        var f = form.querySelector("input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([readonly]):not([disabled]),select:not([disabled])");
        if (f) f.focus();
      }
    }
    function hide() { if (dlg.open) dlg.close(); }
    function revert() {
      if (cancel) cancel.click();                    // pakai fungsi reset bawaan aplikasi
      else if (cfg.settings) restore();
      else {
        if (cfg.resetForm) form.reset();
        (cfg.clear || []).forEach(function (id) { if ($(id)) $(id).value = ""; });
      }
    }

    dlg.addEventListener("close", function () {
      if (!st.saved) revert();
      st.saved = false;
      if (cfg.settings) setTimeout(refreshSummaries, 500);
    });
    x.addEventListener("click", hide);
    var downOnBackdrop = false;
    dlg.addEventListener("mousedown", function (e) { downOnBackdrop = e.target === dlg; });
    dlg.addEventListener("click", function (e) { if (e.target === dlg && downOnBackdrop) hide(); });

    if (trigger) {
      trigger.addEventListener("click", function () {
        if (cancel && !cancel.classList.contains("hidden")) { cancel.click(); setTimeout(show, 0); return; }
        if (!cancel) {
          if (cfg.resetForm) form.reset();
          (cfg.clear || []).forEach(function (id) { if ($(id)) $(id).value = ""; });
        }
        show();
      });
    }

    /* buka otomatis saat aplikasi masuk mode edit / membuka form */
    function watchClass(el, visibleWhenHidden) {
      new MutationObserver(function () {
        var visible = visibleWhenHidden ? !el.classList.contains("hidden") : !el.classList.contains("hidden");
        if (visible) show();
        else if (dlg.open) { st.saved = true; hide(); }
      }).observe(el, { attributes: true, attributeFilter: ["class"] });
    }
    if (cfg.viaClass) {
      watchClass(form);
      if (!form.classList.contains("hidden")) form.classList.add("hidden");
    } else if (cancel) {
      watchClass(cancel);
    }

    /* tutup otomatis saat berhasil disimpan; tampilkan pesan galat di dalam pop up */
    if (msgEl) {
      new MutationObserver(function () {
        var t = (msgEl.textContent || "").trim();
        var ok = msgEl.classList.contains("success");
        if (mirror) { mirror.textContent = t; mirror.classList.toggle("success", ok); }
        if (dlg.open && ok && t) {
          st.saved = true; hide();
          if (!cfg.appToast) toast(t);
        }
      }).observe(msgEl, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });
    }
  }

  /* ---- ringkasan data untuk form pengaturan ---- */
  function collect(form) {
    var out = [];
    [].forEach.call(form.querySelectorAll("label"), function (l) {
      var f = l.querySelector("input,select,textarea");
      if (!f || f.type === "file" || f.type === "checkbox" || f.type === "hidden") return;
      var c = l.cloneNode(true);
      [].forEach.call(c.querySelectorAll("input,select,textarea,small"), function (n) { n.remove(); });
      var v = f.tagName === "SELECT" ? (f.selectedOptions[0] ? f.selectedOptions[0].text : "") : f.value;
      out.push('<div><dt>' + esc(c.textContent.trim()) + '</dt><dd>' + (v ? esc(v) : "—") + '</dd></div>');
    });
    return out.join("");
  }
  function refreshSummaries() {
    summaries.forEach(function (s) {
      if (!s.sum.offsetParent) return;
      var html = collect(s.form);
      if (html !== s.last) { s.last = html; s.sum.querySelector(".pf-sum-list").innerHTML = html; }
    });
  }

  function init() {
    CONFIG.forEach(build);
    refreshSummaries();
    setInterval(refreshSummaries, 1500);
    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-profile-tab]")) setTimeout(refreshSummaries, 50);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
