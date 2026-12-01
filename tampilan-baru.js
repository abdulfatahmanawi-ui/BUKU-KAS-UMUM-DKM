/* Tampilan baru: kartu total saldo + tooltip grafik.
   Hanya membaca isi halaman; tidak mengubah data atau logika app.js. */
(function () {
  "use strict";
  var FUNDS = ["DKM", "PEMBANGUNAN", "PHBI"];
  var rp = function (n) { return "Rp " + Math.round(n).toLocaleString("id-ID"); };
  var el = function (id) { return document.getElementById(id); };

  function parse(node) {
    if (!node) return null;
    var t = node.textContent || "";
    var d = t.replace(/[^0-9]/g, "");
    if (!d) return null;
    var v = parseInt(d, 10);
    return /[-−]/.test(t) ? -v : v;
  }

  var hero, shown = 0, raf = 0;

  function buildHero() {
    var anchor = document.querySelector('#dashboard section[aria-label="Rincian kas"]');
    if (el("heroTotal")) { hero = el("heroTotal"); return true; }
    if (!anchor) return false;
    hero = document.createElement("section");
    hero.id = "heroTotal";
    hero.className = "hero-total is-loading";
    hero.setAttribute("aria-label", "Total saldo seluruh kas");
    hero.innerHTML =
      '<div><small>Total saldo seluruh kas</small><div class="hero-value" id="heroValue">—</div></div>' +
      '<div class="hero-flow"><div><small>Total pemasukan</small><b class="hero-in" id="heroIn">—</b></div>' +
      '<div><small>Total pengeluaran</small><b class="hero-out" id="heroOut">—</b></div></div>';
    anchor.parentNode.insertBefore(hero, anchor);
    return true;
  }

  function animateTo(target) {
    var node = el("heroValue"), from = shown, start = performance.now();
    cancelAnimationFrame(raf);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { node.textContent = rp(target); shown = target; return; }
    (function step(now) {
      var p = Math.min(1, (now - start) / 800), e = 1 - Math.pow(1 - p, 3);
      node.textContent = rp(from + (target - from) * e);
      if (p < 1) raf = requestAnimationFrame(step); else shown = target;
    })(start);
  }

  function update() {
    if (!buildHero()) return;
    var bal = 0, inc = 0, exp = 0, ok = false;
    FUNDS.forEach(function (f) {
      var b = parse(el(f + "Balance")), i = parse(el(f + "Income")), x = parse(el(f + "Expense"));
      if (b !== null) { bal += b; ok = true; }
      if (i !== null) inc += i;
      if (x !== null) exp += x;
    });
    if (!ok) return;
    hero.classList.remove("is-loading");
    el("heroIn").textContent = rp(inc);
    el("heroOut").textContent = rp(exp);
    if (bal !== shown) animateTo(bal);
  }

  function watch() {
    var timer;
    var mo = new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(update, 60); });
    FUNDS.forEach(function (f) {
      ["Balance", "Income", "Expense"].forEach(function (k) {
        var n = el(f + k);
        if (n) mo.observe(n, { childList: true, characterData: true, subtree: true });
      });
    });
    update();
  }

  /* Tooltip grafik (memakai teks title bawaan grafik) */
  function chartTip() {
    var chart = el("dashboardChart"), tip;
    if (!chart) return;
    function hide() { if (tip) { tip.remove(); tip = null; } }
    function show(month) {
      var inc = month.querySelector(".income-bar"), exp = month.querySelector(".expense-bar");
      if (!inc || !exp) return;
      [inc, exp].forEach(function (b) {
        if (b.hasAttribute("title")) { b.dataset.t = b.getAttribute("title"); b.removeAttribute("title"); }
      });
      var label = month.querySelector(".chart-month-label");
      hide();
      tip = document.createElement("div");
      tip.className = "ui-tip";
      var strong = document.createElement("b");
      strong.textContent = label ? label.textContent : "";
      tip.appendChild(strong);
      [inc.dataset.t, exp.dataset.t].forEach(function (t) {
        tip.appendChild(document.createElement("br"));
        tip.appendChild(document.createTextNode(t || ""));
      });
      document.body.appendChild(tip);
      var r = month.getBoundingClientRect(), w = tip.offsetWidth;
      tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
      tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + "px";
    }
    chart.addEventListener("mouseover", function (e) { var m = e.target.closest(".chart-month"); if (m) show(m); });
    chart.addEventListener("mouseout", function (e) { if (!e.relatedTarget || !e.relatedTarget.closest || !e.relatedTarget.closest(".chart-month")) hide(); });
    window.addEventListener("scroll", hide, { passive: true });
  }

  /* Kas: warna halaman mengikuti kas + ringkasan sesuai filter */
  var FUND_ROUTE = { "kas-dkm": "DKM", "kas-pembangunan": "PEMBANGUNAN", "kas-phbi": "PHBI", "kas-phbi-maulid": "PHBI", "kas-phbi-isro": "PHBI" };
  function kasFund() {
    var t = el("transaksi"), f = FUND_ROUTE[location.hash.slice(1)];
    if (t && f) t.dataset.fund = f;
  }
  function kasSummary() {
    var tb = el("transactionTableBody"), page = el("transaksi");
    if (!tb || !page) return;
    var box = el("uiKasSum");
    if (!box) {
      var anchor = page.querySelector(".filters");
      if (!anchor) return;
      box = document.createElement("div");
      box.id = "uiKasSum";
      box.className = "ui-kas-sum";
      box.innerHTML = '<div><span>Total pemasukan</span><b class="k-in" id="uiKasIn">Rp 0</b></div>' +
        '<div><span>Total pengeluaran</span><b class="k-out" id="uiKasOut">Rp 0</b></div>' +
        '<div><span>Selisih (sesuai filter)</span><b id="uiKasNet">Rp 0</b></div>';
      anchor.parentNode.insertBefore(box, anchor);
    }
    var inc = 0, out = 0;
    tb.querySelectorAll("tr").forEach(function (tr) {
      var a = tr.querySelector("td.amount-in, td.amount-out");
      if (!a) return;
      var v = parseInt((a.textContent || "").replace(/[^0-9]/g, ""), 10) || 0;
      if (a.classList.contains("amount-in")) inc += v; else out += v;
    });
    el("uiKasIn").textContent = rp(inc);
    el("uiKasOut").textContent = rp(out);
    el("uiKasNet").textContent = (inc - out < 0 ? "− " : "") + rp(Math.abs(inc - out));
    var phbi = el("phbiSummary");
    box.style.display = (phbi && !phbi.classList.contains("hidden")) ? "none" : "";
  }
  function watchKas() {
    var tb = el("transactionTableBody"), timer;
    kasFund();
    window.addEventListener("hashchange", kasFund);
    if (!tb) return;
    new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(kasSummary, 60); })
      .observe(tb, { childList: true });
    kasSummary();
  }

  /* Jadwal Sholat: redupkan waktu yang sudah lewat (waktu Jakarta) */
  function markPrayer() {
    var grid = el("prayerTimesGrid");
    if (!grid) return;
    var now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jakarta" }));
    var nowMin = now.getHours() * 60 + now.getMinutes();
    grid.querySelectorAll(".prayer-time-card").forEach(function (c) {
      var v = c.querySelector(".prayer-time-value"), m = v && /(\d{1,2})[:.](\d{2})/.exec(v.textContent || "");
      if (!m) return;
      c.classList.toggle("is-past", parseInt(m[1], 10) * 60 + parseInt(m[2], 10) <= nowMin);
    });
  }
  function watchPrayer() {
    var grid = el("prayerTimesGrid");
    if (!grid) return;
    new MutationObserver(markPrayer).observe(grid, { childList: true });
    markPrayer();
    setInterval(markPrayer, 60000);
  }

  function init() { watch(); chartTip(); watchKas(); watchPrayer(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
