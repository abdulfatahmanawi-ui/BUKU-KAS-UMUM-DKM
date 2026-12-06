/* Tombol tampilkan/sembunyikan password pada dialog login */
(function () {
  var btn = document.getElementById("loginTogglePw");
  var input = document.getElementById("loginPassword");
  var dlg = document.getElementById("loginDialog");
  if (!btn || !input) return;
  function setShown(show) {
    input.type = show ? "text" : "password";
    btn.classList.toggle("is-shown", show);
    btn.setAttribute("aria-pressed", show ? "true" : "false");
    btn.setAttribute("aria-label", show ? "Sembunyikan password" : "Tampilkan password");
  }
  btn.addEventListener("click", function () { setShown(input.type === "password"); input.focus(); });
  if (dlg) dlg.addEventListener("close", function () { setShown(false); });
})();
