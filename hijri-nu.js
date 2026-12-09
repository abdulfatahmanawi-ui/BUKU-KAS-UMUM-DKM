/* Tanggal Hijriah mengikuti penetapan awal bulan LF PBNU (NU Online).
 *
 * CARA MEMPERBARUI: setiap kali LF PBNU mengumumkan awal bulan baru, tambahkan satu baris
 * di AWAL_BULAN_NU: [tahun Hijriah, nomor bulan (1=Muharram ... 12=Zulhijah), "tahun-bulan-tanggal Masehi"].
 * Sumber: https://nu.or.id (ikhbar / pengumuman Lembaga Falakiyah PBNU).
 * Jika tanggal belum tercakup tabel, aplikasi memakai perhitungan kalender Umm al-Qura seperti sebelumnya.
 */
(function () {
  var AWAL_BULAN_NU = [
    [1448, 1, "2026-06-17"],  // 1 Muharram
    [1448, 2, "2026-07-16"],  // 1 Safar
    [1448, 4, "2026-09-13"],  // 1 Rabiulakhir
    [1448, 5, "2026-10-12"],  // 1 Jumadilawal
    [1448, 6, "2026-11-11"],  // 1 Jumadilakhir
    [1448, 7, "2026-12-11"]   // 1 Rajab
  ];

  function dayNum(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / 86400000); }
  var anchors = AWAL_BULAN_NU.map(function (a) {
    var p = a[2].split("-");
    return { y: a[0], m: a[1], n: dayNum(+p[0], +p[1], +p[2]) };
  }).sort(function (a, b) { return a.n - b.n; });

  // y, m, d = tanggal Masehi. Hasil: {d, m, y} Hijriah, atau null bila di luar tabel.
  function of(y, m, d) {
    var n = dayNum(y, m, d), i = -1;
    for (var k = 0; k < anchors.length; k++) if (anchors[k].n <= n) i = k;
    if (i < 0) return null;
    var a = anchors[i], next = anchors[i + 1], diff = n - a.n;
    var nextIsFollowingMonth = next && ((next.y === a.y && next.m === a.m + 1) || (next.y === a.y + 1 && a.m === 12 && next.m === 1));
    var valid = diff <= 28 || (diff === 29 && nextIsFollowingMonth);
    return valid ? { d: diff + 1, m: a.m, y: a.y } : null;
  }

  function today() {
    var v = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date()).forEach(function (x) { v[x.type] = x.value; });
    return of(+v.year, +v.month, +v.day);
  }

  window.HijriNU = { of: of, today: today };
})();
