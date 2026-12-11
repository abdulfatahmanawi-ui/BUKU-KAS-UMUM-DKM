/* Pembagi halaman (bawaan 10 baris per halaman; bisa diubah per daftar lewat argumen ke-5 `size`) untuk daftar Qurban dan UPZ.
 * Pemakaian: var pg = Pager.view(kunci, daftar, tandaFilter, fungsiRender);
 *   pg.rows = baris halaman ini, pg.offset = jumlah baris sebelumnya (untuk nomor urut),
 *   pg.html = tombol halaman (kosong jika hanya 1 halaman); taruh di dalam wadah daftar.
 * Halaman kembali ke 1 otomatis jika tandaFilter berubah. */
(function () {
  var SIZE = 10, state = {}, renderers = {};
  var nf = new Intl.NumberFormat("id-ID");

  function windowOf(cur, total) {
    if (total <= 7) return Array.from({ length: total }, function (_, i) { return i + 1; });
    var set = {}; [1, total, cur - 1, cur, cur + 1].forEach(function (p) { set[p] = 1; });
    if (cur <= 3) [2, 3, 4].forEach(function (p) { set[p] = 1; });
    if (cur >= total - 2) [total - 3, total - 2, total - 1].forEach(function (p) { set[p] = 1; });
    var list = Object.keys(set).map(Number).filter(function (p) { return p >= 1 && p <= total; }).sort(function (a, b) { return a - b; });
    var out = [];
    list.forEach(function (p, i) { if (i && p - list[i - 1] > 1) out.push("…"); out.push(p); });
    return out;
  }

  function nav(key, page, total, count, offset, size) {
    if (total <= 1) return "";
    var btn = function (p, label, cls, dis, extra) {
      return '<button type="button" class="pager-btn ' + (cls || "") + '" data-pg-key="' + key + '" data-pg-page="' + p + '"' + (dis ? " disabled" : "") + (extra || "") + ">" + label + "</button>";
    };
    var mid = windowOf(page, total).map(function (p) {
      return p === "…" ? '<span class="pager-gap">…</span>' : btn(p, p, p === page ? "active" : "", false, p === page ? ' aria-current="page"' : "");
    }).join("");
    return '<div class="pager"><span class="pager-info">Menampilkan ' + nf.format(offset + 1) + "–" + nf.format(Math.min(offset + size, count)) + " dari " + nf.format(count) + " data · Halaman " + page + " dari " + total + "</span>" +
      '<nav class="pager-nav" aria-label="Halaman daftar">' +
      btn(page - 1, '‹<span class="pager-text"> Sebelumnya</span>', "", page === 1, ' aria-label="Halaman sebelumnya"') + mid +
      btn(page + 1, '<span class="pager-text">Berikutnya </span>›', "", page === total, ' aria-label="Halaman berikutnya"') + "</nav></div>";
  }

  function view(key, items, sig, rerender, size) {
    size = size || SIZE;
    var s = state[key] || (state[key] = { page: 1, sig: "" });
    if (s.sig !== sig) { s.sig = sig; s.page = 1; }
    if (rerender) renderers[key] = rerender;
    var total = Math.max(1, Math.ceil(items.length / size));
    if (s.page > total) s.page = total;
    var offset = (s.page - 1) * size;
    return { rows: items.slice(offset, offset + size), offset: offset, html: nav(key, s.page, total, items.length, offset, size) };
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-pg-key]") : null;
    if (!b || b.disabled) return;
    var key = b.getAttribute("data-pg-key"), host = b.closest(".pager").parentElement;
    state[key].page = parseInt(b.getAttribute("data-pg-page"), 10) || 1;
    if (renderers[key]) renderers[key]();
    if (host && host.isConnected) { host.style.scrollMarginTop = "90px"; host.scrollIntoView({ behavior: "smooth", block: "start" }); }
  });

  window.Pager = { view: view, SIZE: SIZE };
})();
