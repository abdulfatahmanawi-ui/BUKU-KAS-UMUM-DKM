(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const config = window.APP_CONFIG || {};
  const configured =
    config.SUPABASE_URL &&
    config.SUPABASE_ANON_KEY &&
    !config.SUPABASE_URL.includes("YOUR-PROJECT-ID") &&
    !config.SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");

  let client = null;
  let transactions = [];
  let fundsReady = false;
  let reportDataReady = false;
  const fundNames = {"DKM":"Kas DKM","PEMBANGUNAN":"Kas Pembangunan","PHBI":"Kas PHBI"};
  // Baris pertama KOP laporan mengikuti kas yang dicetak.
  const fundLetterheadTitles = {
    DKM: "DEWAN KEMAKMURAN MASJID (DKM)",
    PEMBANGUNAN: "PANITIA PEMBANGUNAN MASJID",
    PHBI: "PANITIA PERINGATAN HARI BESAR ISLAM"
  };
  // Kegiatan PHBI yang dapat dipilih untuk judul laporan (transaksi tetap satu Kas PHBI).
  const phbiEventNames = { MAULID_NABI: "Maulid Nabi", ISRO_MIRAJ: "Isro' Mi'raj" };
  const phbiRoutes = { "kas-phbi-maulid": "MAULID_NABI", "kas-phbi-isro": "ISRO_MIRAJ" };
  // Tanggal kegiatan PHBI yang tampil di judul laporan (1 tanggal, beberapa tanggal, atau rentang).
  function formatEventDates(dates) {
    const unique = [...new Set(dates.filter(Boolean))].sort();
    if (!unique.length) return "";
    const fmt = (value, withYear) => {
      const [y, m, d] = value.split("-").map(Number);
      return new Intl.DateTimeFormat("id-ID", {
        day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC"
      }).format(new Date(Date.UTC(y, m - 1, d)));
    };
    if (unique.length === 1) return fmt(unique[0], true);
    if (unique.length <= 3) return unique.map((v, i) => fmt(v, i === unique.length - 1)).join(unique.length === 2 ? " & " : ", ").replace(/, ([^,]+)$/, " & $1");
    return fmt(unique[0], true) + " s.d. " + fmt(unique[unique.length - 1], true);
  }
  // Khusus Kas PHBI (Maulid Nabi / Isro' Mi'raj) periode mengikuti tanggal kegiatan;
  // kas lain tetap memakai tanggal transaksi. Transaksi lama tanpa tanggal kegiatan memakai tanggal transaksi.
  const periodDate = (item) => item.fund === "PHBI" && item.phbi_event_date ? item.phbi_event_date : item.transaction_date;
  const fundLabel = (fund) => fund === "PHBI" ? "Kas PHBI - " + phbiEventNames[activePhbiEvent] : (fundNames[fund] || "Kas");
  let activePhbiEvent = "MAULID_NABI";
  let phbiEventReady = false;
  let phbiEventDateReady = false;
  const defaultCategories = {
    MASUK: ["Infak", "Sedekah", "Donasi Jamaah", "Wakaf", "Sumbangan", "Lainnya"],
    KELUAR: ["Operasional", "Listrik dan Air", "Kebersihan", "Pembangunan", "Kegiatan Masjid", "Perlengkapan", "Lainnya"]
  };
  const fundIds = Object.keys(fundNames);
  const emptyCategoryMap = () => Object.fromEntries(fundIds.map((id) => [id, { MASUK: [], KELUAR: [] }]));
  let transactionCategories = emptyCategoryMap();
  let categoryRecords = emptyCategoryMap();
  let categoryFundReady = true;
  // Username (tanpa @) disimpan sebagai email dengan domain ini, mis. "budi" -> budi@alikhlaspokek.my.id
  const USERNAME_DOMAIN = config.USERNAME_DOMAIN || "alikhlaspokek.my.id";
  const toLoginEmail = (v) => {
    const s = String(v || "").trim().toLowerCase();
    return s && !s.includes("@") ? s + "@" + USERNAME_DOMAIN : s;
  };
  let isAdmin = false;
  let isQurbanStaff = false; // petugas qurban: hanya boleh mengelola menu Qurban
  let authChecked = false;   // true setelah status login selesai diperiksa (dipakai membatasi menu Ucapan)
  let currentUser = null;
  let toastTimer = null;
  let mosqueProfile = {
    id: 1,
    name: "Masjid Jami Al-Ikhlas",
    address: "Dusun Pokek RW 004",
    village: "Desa Kawunganten",
    district: "Kecamatan Cikaum",
    regency: "Kabupaten Subang",
    phone: "",
    email: "",
    description: "Informasi ini disediakan untuk membantu jamaah memantau pengelolaan kas masjid. Data transaksi dikelola oleh pengurus yang berwenang.",
    logo_url: null,
    logo_path: null,
    banner_url: null,
    banner_path: null
  };
  const PROFILE_BUCKET = "mosque-assets";
  let bannerColumnsReady = true;
  const officerDefaults = [
    { id: "pelindung", role: "Pelindung", group: "Pengurus Inti", sort: 1 },
    { id: "penasehat", role: "Penasehat", group: "Pengurus Inti", sort: 2 },
    { id: "ketua", role: "Ketua", group: "Pengurus Inti", sort: 3 },
    { id: "wakil_ketua", role: "Wakil Ketua", group: "Pengurus Inti", sort: 4 },
    { id: "sekretaris", role: "Sekretaris", group: "Pengurus Inti", sort: 5 },
    { id: "bendahara", role: "Bendahara", group: "Pengurus Inti", sort: 6 },
    { id: "bidang_manajemen", role: "Bidang Manajemen dan Administrasi", group: "Bidang-bidang", sort: 7 },
    { id: "bidang_sdm", role: "Bidang Pengembangan SDM", group: "Bidang-bidang", sort: 8 },
    { id: "bidang_sarana", role: "Bidang Pemeliharaan dan Sarana", group: "Bidang-bidang", sort: 9 },
    { id: "bidang_remaja", role: "Bidang Pembinaan Remaja Masjid", group: "Bidang-bidang", sort: 10 },
    { id: "bidang_humas", role: "Bidang Hubungan Masyarakat dan Pendanaan", group: "Bidang-bidang", sort: 11 }
  ];
  let officers = officerDefaults.map((item) => ({ ...item, name: "" }));

  // Tambahan margin atas (mm) untuk semua cetakan: laporan kas dan kwitansi. Ubah angka ini bila perlu.
  const MARGIN_ATAS_TAMBAHAN = 8;
  const MARGIN_ATAS_LAPORAN = 10; // jarak (mm) tepi atas kertas ke isi laporan kas

  const rupiah = (value) => new Intl.NumberFormat("id-ID", {
    style: "currency", currency: "IDR", maximumFractionDigits: 0
  }).format(Number(value || 0));

  const formatDate = (value) => {
    if (!value) return "-";
    const date = new Date(`${value}T00:00:00`);
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit", month: "short", year: "numeric"
    }).format(date);
  };

  function getJakartaDateInputValue() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }

  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);

  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
  }

  function kindToType(kind) {
    const value = String(kind || "").toLowerCase();
    if (["in", "income", "masuk"].includes(value)) return "MASUK";
    if (["out", "expense", "keluar", "pengeluaran"].includes(value)) return "KELUAR";
    return "UNKNOWN";
  }

  function typeToKind(type) {
    return type === "MASUK" ? "in" : "out";
  }

  function updatePartyNameLabel() {
    const incoming = $("transactionType").value === "MASUK";
    $("partyNameLabel").textContent = incoming ? "Nama penyetor" : "Nama penerima";
    $("transactionPartyName").placeholder = incoming
      ? "Nama orang yang menyetorkan uang"
      : "Nama orang yang menerima uang";
  }

  function setConnection(text, status) {
    const el = $("connectionStatus");
    el.textContent = text;
    el.className = `status-pill status-${status}`;
  }

  function setFormMessage(message, success = false) {
    const el = $("formMessage");
    el.textContent = message;
    el.classList.toggle("success", success);
  }

  function setLoginMessage(message) {
    $("loginMessage").textContent = message;
  }

  function updateAdminUI() {
    $("adminPanel").classList.toggle("hidden", !isAdmin);
    $("adminBadge").classList.toggle("hidden", !isAdmin && !isQurbanStaff);
    $("adminBadge").textContent = isAdmin ? "Mode Pengurus Aktif" : "Mode Petugas Qurban";
    $("jamaahBadge").classList.toggle("hidden", isAdmin || isQurbanStaff);
    $("loginOpenBtn").classList.toggle("hidden", Boolean(currentUser));
    $("logoutBtn").classList.toggle("hidden", !currentUser);
    if ($("actionHeader")) $("actionHeader").classList.toggle("hidden", !isAdmin);
    if ($("reportActions")) $("reportActions").classList.toggle("hidden", !isAdmin);   // pratinjau laporan hanya untuk pengurus
    $("profilePanel").classList.toggle("hidden", !isAdmin);
    $("officersAdminPanel").classList.toggle("hidden", !isAdmin);
    $("profileSubnav").classList.toggle("hidden", !isAdmin);
    document.querySelectorAll("[data-profile-section]").forEach((panel) => panel.classList.add("hidden"));
    // Menu Ucapan hanya untuk admin: sembunyikan semua tautannya bagi pengunjung & petugas qurban.
    document.querySelectorAll('a[href="#jadwal-ucapan"]').forEach((a) => a.classList.toggle("hidden", !isAdmin));
    if (window.location.hash === "#jadwal-ucapan") renderPage();
    document.dispatchEvent(new CustomEvent("kas:auth"));
  }

  // ===== Logout otomatis setelah 10 menit tanpa aktivitas =====
  const IDLE_LIMIT_MS = 10 * 60 * 1000;
  const IDLE_KEY = "kas:lastActivity";
  let idleTimer = null;
  let lastIdleMark = 0;

  function readLastActivity() {
    try { return Number(localStorage.getItem(IDLE_KEY)) || 0; } catch (e) { return 0; }
  }
  function writeLastActivity(value) {
    try {
      if (value) localStorage.setItem(IDLE_KEY, String(value));
      else localStorage.removeItem(IDLE_KEY);
    } catch (e) { /* penyimpanan tidak tersedia */ }
  }
  function scheduleIdleCheck(delay) {
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(checkIdle, Math.max(delay, 1000));
  }
  function markActivity() {
    if (!currentUser) return;
    const now = Date.now();
    if (now - lastIdleMark < 1000) return;
    lastIdleMark = now;
    writeLastActivity(now);
  }
  function checkIdle() {
    if (!currentUser) return;
    const last = readLastActivity() || Date.now();
    const remaining = IDLE_LIMIT_MS - (Date.now() - last);
    if (remaining <= 0) idleLogout();
    else scheduleIdleCheck(remaining + 200);
  }
  async function idleLogout() {
    if (!client || !currentUser) return;
    await client.auth.signOut({ scope: "local" });
    await verifyAdmin(null);
    resetTransactionForm();
    renderTable();
    showToast("Sesi berakhir karena tidak ada aktivitas selama 10 menit. Silakan login kembali.");
  }
  function startIdleWatch() {
    if (!readLastActivity()) writeLastActivity(Date.now());
    scheduleIdleCheck(IDLE_LIMIT_MS);
    checkIdle();
  }
  function stopIdleWatch() {
    window.clearTimeout(idleTimer);
    idleTimer = null;
    writeLastActivity(0);
  }
  function initIdleWatch() {
    ["pointerdown", "mousemove", "keydown", "touchstart", "wheel", "scroll", "click"].forEach((name) => {
      window.addEventListener(name, markActivity, { passive: true, capture: true });
    });
    // Timer bisa tertahan saat tab/HP di latar belakang, jadi cek ulang saat kembali.
    document.addEventListener("visibilitychange", () => { if (!document.hidden) checkIdle(); });
    window.addEventListener("focus", checkIdle);
    window.addEventListener("pageshow", checkIdle);
  }

  // ===== Ingat halaman terakhir agar reload tidak kembali ke dashboard =====
  const LAST_PAGE_KEY = "kas:lastPage";
  const RESTORABLE_PAGES = /^(profil|jadwal-sholat|jadwal-jumat|jadwal-kegiatan|jadwal-ucapan|kas-dkm|kas-pembangunan|kas-phbi-maulid|kas-phbi-isro|qurban-(ringkasan|peserta|penerima|scan)|upz-(perhimpunan|pendistribusian|laporan))$/;
  function rememberPage(page) {
    try {
      if (RESTORABLE_PAGES.test(page)) localStorage.setItem(LAST_PAGE_KEY, page);
      else if (page === "dashboard") localStorage.removeItem(LAST_PAGE_KEY);
    } catch (e) { /* abaikan */ }
  }
  function restoreLastPage() {
    if (window.location.hash.slice(1)) return;
    try {
      const saved = localStorage.getItem(LAST_PAGE_KEY);
      if (saved && RESTORABLE_PAGES.test(saved)) window.history.replaceState(null, "", "#" + saved);
    } catch (e) { /* abaikan */ }
  }

  async function verifyAdmin(user) {
    authChecked = true;
    if (!user) {
      currentUser = null;
      isAdmin = false;
      isQurbanStaff = false;
      stopIdleWatch();
      updateAdminUI();
      return;
    }
    currentUser = user;
    startIdleWatch();
    try {
      const { data, error } = await client
        .from("admin_users")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) throw error;
      isAdmin = Boolean(data);
      isQurbanStaff = false;
      if (!isAdmin) {
        // Bukan admin kas: cek apakah petugas qurban (tabel qurban_staff).
        const staff = await client.from("qurban_staff").select("user_id").eq("user_id", user.id).maybeSingle();
        isQurbanStaff = Boolean(staff.data);
      }
      updateAdminUI();

      if (isQurbanStaff) {
        showToast("Login sebagai Petugas Qurban. Anda dapat mengelola menu Qurban.");
      } else if (!isAdmin) {
        showToast("Akun berhasil login, tetapi belum terdaftar sebagai administrator.");
      }
    } catch (error) {
      isAdmin = false;
      updateAdminUI();
      console.error("Verifikasi admin:", error);
      showToast("Tidak dapat memverifikasi hak administrator.");
    }
  }

  function profileAddressLine(profile = mosqueProfile, separator = " · ") {
    return [profile.address, profile.village, profile.district, profile.regency]
      .map((value) => String(value || "").trim())
      .filter(Boolean)
      .join(separator);
  }

  function renderMosqueProfile() {
    $("brandName").textContent = mosqueProfile.name || "Masjid";
    $("brandSubtitle").textContent = profileAddressLine(mosqueProfile);
    $("publicProfileName").textContent = mosqueProfile.name || "Masjid";
    $("publicProfileAddress").textContent = profileAddressLine(mosqueProfile) || "Alamat belum tersedia";
    for (const [id, value] of [
      ["publicProfilePhone", mosqueProfile.phone],
      ["publicProfileEmail", mosqueProfile.email]
    ]) {
      $(id).textContent = value || "";
      $(id + "Row").hidden = !value;
    }
    $("footerBrandName").textContent = mosqueProfile.name || "Masjid";
    $("publicDescription").textContent = mosqueProfile.description ||
      "Informasi kas masjid disediakan untuk membantu jamaah memantau pengelolaan keuangan.";
    document.title = `Kas DKM | ${mosqueProfile.name || "Masjid"}`;

    const mark = $("brandMark");
    mark.replaceChildren();
    if (mosqueProfile.logo_url) {
      const image = document.createElement("img");
      // Logo header memakai PNG transparan lokal; jika gagal dimuat, pakai logo dari profil.
      image.src = "logo-masjid.png";
      image.onerror = () => { image.onerror = null; image.src = mosqueProfile.logo_url; };
      image.alt = `Logo ${mosqueProfile.name || "masjid"}`;
      mark.appendChild(image);
      mark.classList.add("has-logo");
    } else {
      mark.textContent = "DKM";
      mark.classList.remove("has-logo");
    }
    renderGreeting();
    populateProfileForm();
  }

  function greetingByHour(date = new Date()) {
    const hour = date.getHours();
    if (hour >= 4 && hour < 11) return "Selamat pagi";
    if (hour >= 11 && hour < 15) return "Selamat siang";
    if (hour >= 15 && hour < 18) return "Selamat sore";
    return "Selamat malam";
  }

  function renderGreeting() {
    const banner = $("greetingBanner");
    if (!banner) return;
    const name = mosqueProfile.name || "Masjid";
    const today = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
    $("greetingTime").textContent = `${greetingByHour()} · ${today}`;
    $("greetingTitle").textContent = "Assalamu'alaikum Warahmatullahi Wabarakatuh";
    $("greetingSub").textContent = `Selamat datang di Dashboard Keuangan ${name}. Transparansi, amanah, dan akuntabilitas keuangan masjid.`;
    if (mosqueProfile.banner_url) {
      banner.style.setProperty("--banner-image", `url("${String(mosqueProfile.banner_url).replace(/"/g, "%22")}")`);
      banner.classList.add("has-photo");
    } else {
      banner.style.removeProperty("--banner-image");
      banner.classList.remove("has-photo");
    }
  }

  function populateProfileForm() {
    if (!$("profileForm")) return;
    $("profileName").value = mosqueProfile.name || "";
    $("profileAddress").value = mosqueProfile.address || "";
    $("profileVillage").value = mosqueProfile.village || "";
    $("profileDistrict").value = mosqueProfile.district || "";
    $("profileRegency").value = mosqueProfile.regency || "";
    $("profilePhone").value = mosqueProfile.phone || "";
    $("profileEmail").value = mosqueProfile.email || "";
    $("profileDescription").value = mosqueProfile.description || "";
    $("profileLogoFile").value = "";
    $("removeProfileLogo").checked = false;
    renderProfileLogoPreview(mosqueProfile.logo_url);
    if ($("profileBannerFile")) {
      $("profileBannerFile").value = "";
      $("removeProfileBanner").checked = false;
      renderProfileBannerPreview(mosqueProfile.banner_url);
    }
  }

  function renderProfileBannerPreview(url) {
    const image = $("profileBannerPreview");
    const placeholder = $("profileBannerPlaceholder");
    if (url) {
      image.src = url;
      image.classList.remove("hidden");
      placeholder.classList.add("hidden");
    } else {
      image.removeAttribute("src");
      image.classList.add("hidden");
      placeholder.classList.remove("hidden");
    }
  }

  function renderProfileLogoPreview(url) {
    const image = $("profileLogoPreview");
    const placeholder = $("profileLogoPlaceholder");
    if (url) {
      image.src = url;
      image.classList.remove("hidden");
      placeholder.classList.add("hidden");
    } else {
      image.removeAttribute("src");
      image.classList.add("hidden");
      placeholder.classList.remove("hidden");
    }
  }

  async function loadMosqueProfile() {
    if (!client) return;
    const baseColumns = "id, name, address, village, district, regency, phone, email, description, logo_url, logo_path";
    let { data, error } = await client
      .from("mosque_profile")
      .select(`${baseColumns}, banner_url, banner_path`)
      .eq("id", 1)
      .maybeSingle();
    if (error) {
      // Kolom banner belum ada (SQL banner belum dijalankan): muat profil tanpa banner.
      bannerColumnsReady = false;
      ({ data, error } = await client
        .from("mosque_profile")
        .select(baseColumns)
        .eq("id", 1)
        .maybeSingle());
    }

    if (error) {
      console.error("Memuat profil masjid:", error);
      showToast("Profil masjid belum tersedia. Jalankan SQL pembaruan profil di Supabase.");
      renderMosqueProfile();
      return;
    }
    if (data) mosqueProfile = { ...mosqueProfile, ...data };
    renderMosqueProfile();
  }

  function renderOfficers() {
    const publicTarget = $("publicOfficers");
    if (publicTarget) {
      const groups = ["Pengurus Inti", "Bidang-bidang"];
      publicTarget.innerHTML = groups.map((group) => {
        const items = officers.filter((item) => item.group === group).sort((a,b) => a.sort-b.sort);
        return `<div class="officer-group"><h3>${escapeHtml(group)}</h3><dl class="officer-list">${items.map((item) => `<div><dt>${escapeHtml(item.role)}</dt><dd>${escapeHtml(item.name || "—")}</dd></div>`).join("")}</dl></div>`;
      }).join("");
    }
    const editor = $("officersEditor");
    if (editor) {
      const groups = ["Pengurus Inti", "Bidang-bidang"];
      editor.innerHTML = groups.map((group) => `<div class="officer-group"><h3>${escapeHtml(group)}</h3><div class="officer-input-grid">${officers.filter((item) => item.group === group).sort((a,b) => a.sort-b.sort).map((item) => `<label>${escapeHtml(item.role)}<input type="text" maxlength="120" data-officer-id="${escapeHtml(item.id)}" value="${escapeHtml(item.name || "")}" placeholder="Masukkan nama ${escapeHtml(item.role.toLowerCase())}"></label>`).join("")}</div></div>`).join("");
    }
  }

  async function loadOfficers() {
    if (!client) return;
    const { data, error } = await client.from("dkm_officers").select("officer_id, role_name, group_name, person_name, sort_order").order("sort_order", { ascending: true });
    if (error) {
      console.error("Memuat susunan pengurus:", error);
      if ($("officersMessage")) $("officersMessage").textContent = "Jalankan SQL migration susunan pengurus terlebih dahulu.";
      renderOfficers();
      return;
    }
    const byId = new Map((data || []).map((row) => [row.officer_id, row]));
    officers = officerDefaults.map((item) => {
      const row = byId.get(item.id);
      return { ...item, name: row?.person_name || "" };
    });
    renderOfficers();
  }

  async function saveOfficers(event) {
    event.preventDefault();
    if (!isAdmin) return;
    const button = $("saveOfficersBtn");
    button.disabled = true; button.textContent = "Menyimpan...";
    try {
      const values = [...document.querySelectorAll("[data-officer-id]")];
      const rows = officers.map((item) => ({
        officer_id: item.id, role_name: item.role, group_name: item.group,
        person_name: values.find((input) => input.dataset.officerId === item.id)?.value.trim() || "",
        sort_order: item.sort
      }));
      const { error } = await client.from("dkm_officers").upsert(rows, { onConflict: "officer_id" });
      if (error) throw error;
      officers = officers.map((item) => ({ ...item, name: rows.find((row) => row.officer_id === item.id)?.person_name || "" }));
      renderOfficers();
      $("officersMessage").textContent = "Susunan pengurus berhasil disimpan.";
      $("officersMessage").classList.add("success");
      showToast("Susunan pengurus berhasil diperbarui.");
    } catch (error) {
      console.error("Menyimpan susunan pengurus:", error);
      $("officersMessage").textContent = `Gagal menyimpan: ${error.message || "Periksa izin database."}`;
      $("officersMessage").classList.remove("success");
    } finally { button.disabled = false; button.textContent = "Simpan Susunan Pengurus"; }
  }

  function officerName(id) {
    return officers.find((item) => item.id === id)?.name?.trim() || "";
  }

  function setProfileMessage(message, success = false) {
    const element = $("profileMessage");
    element.textContent = message;
    element.classList.toggle("success", success);
  }

  function safeFileName(name) {
    return String(name || "logo-masjid").replace(/[^a-z0-9._-]/gi, "_").slice(-90);
  }

  async function saveMosqueProfile(event) {
    event.preventDefault();
    if (!isAdmin) return;

    const file = $("profileLogoFile").files[0] || null;
    const removeLogo = $("removeProfileLogo").checked;
    if (file) {
      const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
      if (!allowedTypes.includes(file.type)) {
        setProfileMessage("Gunakan file PNG, JPG, atau WebP.");
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        setProfileMessage("Ukuran foto maksimal 2 MB.");
        return;
      }
    }

    const bannerFile = ($("profileBannerFile") && $("profileBannerFile").files[0]) || null;
    const removeBanner = Boolean($("removeProfileBanner") && $("removeProfileBanner").checked);
    if (bannerFile) {
      if (!["image/png", "image/jpeg", "image/webp"].includes(bannerFile.type)) {
        setProfileMessage("Foto banner: gunakan file PNG, JPG, atau WebP.");
        return;
      }
      if (bannerFile.size > 2 * 1024 * 1024) {
        setProfileMessage("Foto banner maksimal 2 MB.");
        return;
      }
      if (!bannerColumnsReady) {
        setProfileMessage("Fitur banner belum aktif: jalankan supabase-migration-banner.sql di Supabase terlebih dahulu.");
        return;
      }
    }

    const name = $("profileName").value.trim();
    if (!name) {
      setProfileMessage("Nama masjid wajib diisi.");
      return;
    }

    const saveButton = $("saveProfileBtn");
    saveButton.disabled = true;
    saveButton.textContent = "Menyimpan...";
    setProfileMessage("");

    const previousLogoPath = mosqueProfile.logo_path;
    let nextLogoPath = mosqueProfile.logo_path;
    let nextLogoUrl = mosqueProfile.logo_url;
    let uploadedPath = null;
    const previousBannerPath = mosqueProfile.banner_path;
    let nextBannerPath = mosqueProfile.banner_path;
    let nextBannerUrl = mosqueProfile.banner_url;
    let uploadedBannerPath = null;

    try {
      if (bannerFile) {
        uploadedBannerPath = `banner/${Date.now()}-${safeFileName(bannerFile.name)}`;
        const { error: bannerUploadError } = await client.storage
          .from(PROFILE_BUCKET)
          .upload(uploadedBannerPath, bannerFile, { cacheControl: "3600", contentType: bannerFile.type, upsert: false });
        if (bannerUploadError) throw bannerUploadError;
        nextBannerPath = uploadedBannerPath;
        nextBannerUrl = client.storage.from(PROFILE_BUCKET).getPublicUrl(uploadedBannerPath).data.publicUrl;
      } else if (removeBanner) {
        nextBannerPath = null;
        nextBannerUrl = null;
      }

      if (file) {
        const uniqueName = `${Date.now()}-${safeFileName(file.name)}`;
        uploadedPath = `logo/${uniqueName}`;
        const { error: uploadError } = await client.storage
          .from(PROFILE_BUCKET)
          .upload(uploadedPath, file, {
            cacheControl: "3600",
            contentType: file.type,
            upsert: false
          });
        if (uploadError) throw uploadError;
        nextLogoPath = uploadedPath;
        nextLogoUrl = client.storage.from(PROFILE_BUCKET).getPublicUrl(uploadedPath).data.publicUrl;
      } else if (removeLogo) {
        nextLogoPath = null;
        nextLogoUrl = null;
      }

      const payload = {
        id: 1,
        name,
        address: $("profileAddress").value.trim(),
        village: $("profileVillage").value.trim(),
        district: $("profileDistrict").value.trim(),
        regency: $("profileRegency").value.trim(),
        phone: $("profilePhone").value.trim(),
        email: $("profileEmail").value.trim(),
        description: $("profileDescription").value.trim(),
        logo_url: nextLogoUrl,
        logo_path: nextLogoPath,
        updated_by: currentUser.id
      };
      if (bannerColumnsReady) {
        payload.banner_url = nextBannerUrl;
        payload.banner_path = nextBannerPath;
      }

      const { error: saveError } = await client
        .from("mosque_profile")
        .upsert(payload, { onConflict: "id" });
      if (saveError) throw saveError;

      if (previousLogoPath && previousLogoPath !== nextLogoPath) {
        const { error: removeError } = await client.storage
          .from(PROFILE_BUCKET)
          .remove([previousLogoPath]);
        if (removeError) console.warn("Logo lama tidak terhapus:", removeError);
      }
      if (bannerColumnsReady && previousBannerPath && previousBannerPath !== nextBannerPath) {
        const { error: removeBannerError } = await client.storage
          .from(PROFILE_BUCKET)
          .remove([previousBannerPath]);
        if (removeBannerError) console.warn("Foto banner lama tidak terhapus:", removeBannerError);
      }

      mosqueProfile = { ...mosqueProfile, ...payload };
      renderMosqueProfile();
      setProfileMessage("Profil masjid berhasil diperbarui.", true);
      showToast("Profil masjid berhasil diperbarui.");
    } catch (error) {
      console.error("Menyimpan profil masjid:", error);
      if (uploadedPath) await client.storage.from(PROFILE_BUCKET).remove([uploadedPath]);
      if (uploadedBannerPath) await client.storage.from(PROFILE_BUCKET).remove([uploadedBannerPath]);
      setProfileMessage(`Gagal menyimpan profil: ${error.message || "Periksa koneksi dan izin Supabase."}`);
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "Simpan Profil Masjid";
    }
  }

  function loadImageAsPngDataUrl(url, maxDimension = 600) {
    if (!url) return Promise.resolve(null);
    return new Promise((resolve) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
          canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
          const context = canvas.getContext("2d");
          context.clearRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/png"));
        } catch (error) {
          console.warn("Logo tidak dapat dimasukkan ke PDF:", error);
          resolve(null);
        }
      };
      image.onerror = () => resolve(null);
      image.src = url;
    });
  }

  function setCategoryMessage(message, success = false) {
    const el = $("categoryMessage");
    if (!el) return;
    el.textContent = message;
    el.classList.toggle("success", success);
  }

  function currentCategoryFund() {
    const select = $("categoryFund");
    return select && fundIds.includes(select.value) ? select.value : "DKM";
  }

  function categoriesFor(type, fund = $("transactionFund").value || "DKM") {
    return (transactionCategories[fund] || {})[type] || defaultCategories[type] || [];
  }

  function renderCategoryOptions(selected = "") {
    const type = $("transactionType").value || "MASUK";
    const fund = $("transactionFund").value || "DKM";
    const categories = [...categoriesFor(type, fund)];
    if (selected && !categories.includes(selected)) categories.unshift(selected);
    $("transactionCategory").innerHTML = categories.length
      ? categories.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("")
      : '<option value="">Belum ada kategori — tambahkan melalui Kelola Kategori</option>';
    if (selected) $("transactionCategory").value = selected;
  }

  function renderCategoryLists() {
    const fund = currentCategoryFund();
    const fundLabel = fundNames[fund];
    const render = (type, targetId) => {
      const target = $(targetId);
      const rows = (categoryRecords[fund] && categoryRecords[fund][type]) || [];
      target.innerHTML = rows.length ? rows.map((row) => `
        <div class="category-item"><span>${escapeHtml(row.name)}</span>
          <div class="category-actions">
            <button type="button" class="mini-btn" data-category-edit="${escapeHtml(row.id)}" data-category-type="${type}" aria-label="Edit kategori ${escapeHtml(row.name)}">Edit</button>
            <button type="button" class="mini-btn delete" data-category-delete="${escapeHtml(row.id)}" data-category-type="${type}" data-category-name="${escapeHtml(row.name)}" aria-label="Hapus kategori ${escapeHtml(row.name)}">Hapus</button>
          </div>
        </div>`).join("") : '<p class="help-text">Belum ada kategori.</p>';
    };
    render("MASUK", "incomeCategoryList");
    render("KELUAR", "expenseCategoryList");
    const incomeTitle = $("incomeCategoryTitle");
    const expenseTitle = $("expenseCategoryTitle");
    if (incomeTitle) incomeTitle.textContent = "Kategori Pemasukan " + fundLabel;
    if (expenseTitle) expenseTitle.textContent = "Kategori Pengeluaran " + fundLabel;
  }

  async function loadCategories() {
    if (!client) return;
    let result = await client.from("transaction_categories")
      .select("id, category_type, name, fund").order("name", { ascending: true });
    categoryFundReady = true;
    // Jika kolom fund belum ada (migrasi per kas belum dijalankan), kategori lama
    // dipakai bersama oleh semua kas agar aplikasi tetap berjalan.
    if (result.error && ["42703", "PGRST204"].includes(result.error.code)) {
      categoryFundReady = false;
      result = await client.from("transaction_categories")
        .select("id, category_type, name").order("name", { ascending: true });
    }
    const { data, error } = result;
    transactionCategories = emptyCategoryMap();
    categoryRecords = emptyCategoryMap();
    if (error) {
      console.error("Memuat kategori:", error);
      fundIds.forEach((id) => { transactionCategories[id] = { MASUK: [...defaultCategories.MASUK], KELUAR: [...defaultCategories.KELUAR] }; });
      setCategoryMessage("Tabel kategori belum tersedia. Jalankan supabase-migration-kategori-transaksi.sql di Supabase.");
    } else {
      (data || []).forEach((row) => {
        const type = row.category_type === "in" ? "MASUK" : row.category_type === "out" ? "KELUAR" : "";
        if (!type) return;
        const targets = categoryFundReady ? [row.fund] : fundIds;
        targets.filter((id) => categoryRecords[id]).forEach((id) => {
          transactionCategories[id][type].push(row.name);
          categoryRecords[id][type].push(row);
        });
      });
      if (!categoryFundReady) setCategoryMessage("Jalankan supabase-migration-kategori-per-kas.sql di Supabase agar tiap kas punya kategori sendiri.");
    }
    renderCategoryOptions($("transactionCategory").value);
    renderCategoryLists();
  }

  async function addCategory(event) {
    event.preventDefault();
    if (!isAdmin) return;
    const fund = currentCategoryFund();
    const type = $("categoryType").value;
    const name = $("newCategoryName").value.trim();
    if (!name) return;
    if (!categoryFundReady) {
      setCategoryMessage("Jalankan supabase-migration-kategori-per-kas.sql di Supabase terlebih dahulu.");
      return;
    }
    if (categoriesFor(type, fund).some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setCategoryMessage(`Kategori tersebut sudah ada di ${fundNames[fund]}.`);
      return;
    }
    const { error } = await client.from("transaction_categories").insert({
      fund, category_type: type === "MASUK" ? "in" : "out", name
    });
    if (error) {
      setCategoryMessage(`Gagal menambahkan kategori: ${error.message}`);
      return;
    }
    $("newCategoryName").value = "";
    await loadCategories();
    renderCategoryOptions();
    setCategoryMessage(`Kategori berhasil ditambahkan ke ${fundNames[fund]}.`, true);
  }

  async function editCategory(type, id) {
    if (!isAdmin) return;
    const fund = currentCategoryFund();
    const row = ((categoryRecords[fund] || {})[type] || []).find((item) => String(item.id) === String(id));
    if (!row) return;
    const nextName = window.prompt(`Ubah nama kategori (${fundNames[fund]}):`, row.name);
    if (nextName === null) return;
    const name = nextName.trim();
    if (!name) { setCategoryMessage("Nama kategori tidak boleh kosong."); return; }
    if (name.length > 80) { setCategoryMessage("Nama kategori maksimal 80 karakter."); return; }
    if (name.toLocaleLowerCase() !== row.name.toLocaleLowerCase() && categoriesFor(type, fund).some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      setCategoryMessage("Kategori dengan nama tersebut sudah ada."); return;
    }
    // Perbarui nama kategori pada transaksi lama di kas ini saja, agar riwayat,
    // laporan, pencarian, dan ekspor menampilkan nama kategori terbaru.
    const transactionKind = type === "MASUK" ? "in" : "out";
    let historyQuery = client.from("transactions")
      .update({ category: name })
      .eq("category", row.name)
      .eq("kind", transactionKind);
    if (fundsReady) historyQuery = historyQuery.eq("fund", fund);
    const { error: historyError } = await historyQuery;
    if (historyError) {
      setCategoryMessage(`Gagal memperbarui kategori pada riwayat transaksi: ${historyError.message}`);
      return;
    }

    const { error } = await client.from("transaction_categories").update({ name }).eq("id", id);
    if (error) {
      setCategoryMessage(`Riwayat transaksi sudah diperbarui, tetapi daftar kategori gagal diubah: ${error.message}. Silakan coba edit kembali.`);
      return;
    }
    await Promise.all([loadCategories(), loadTransactions()]);
    renderCategoryOptions();
    setCategoryMessage(`Kategori berhasil diubah menjadi "${name}". Nama kategori pada riwayat ${fundNames[fund]} juga sudah diperbarui.`, true);
  }

  async function deleteCategory(type, name, id) {
    const fund = currentCategoryFund();
    if (!isAdmin || !window.confirm(`Hapus kategori "${name}" dari daftar ${type === "MASUK" ? "pemasukan" : "pengeluaran"} ${fundNames[fund]}? Transaksi lama tetap tersimpan.`)) return;
    const { error } = await client.from("transaction_categories").delete().eq("id", id);
    if (error) {
      setCategoryMessage(`Gagal menghapus kategori: ${error.message}`);
      return;
    }
    await loadCategories();
    renderCategoryOptions();
    setCategoryMessage("Kategori berhasil dihapus. Riwayat transaksi lama tidak berubah.", true);
  }

  async function loadTransactions() {
    if (!client) return;
    reportDataReady = false;
    setConnection("Memuat data...", "wait");
    const columns = "id, date, description, category, kind, amount, created_at";
    const query = async (fields) => {
      const rows = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await client.from("transactions").select(fields)
          .order("date", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(offset, offset + 499);
        if (error) return { error };
        rows.push(...data);
        if (data.length < 500) return { data: rows };
      }
    };
    const isMissingColumn = (err) => ["42703", "PGRST204"].includes(err?.code);
    let result = await query(columns + ", fund, phbi_event, phbi_event_date");
    phbiEventDateReady = !result.error;
    if (result.error && isMissingColumn(result.error)) result = await query(columns + ", fund, phbi_event");
    phbiEventReady = !result.error;
    if (result.error && isMissingColumn(result.error)) result = await query(columns + ", fund");
    const missingFund = isMissingColumn(result.error);
    if (missingFund) result = await query(columns);
    const { data, error } = result;
    fundsReady = !error && !missingFund;
    $("transactionFund").disabled = !fundsReady;
    $("fundStatus").hidden = fundsReady;
    $("fundStatus").textContent = error ? "Data kas gagal dimuat." : "Kas Pembangunan dan Kas PHBI menunggu migrasi Supabase.";
    if (error) renderFundCards();

    if (error) {
      console.error(error);
      setConnection("Database bermasalah", "error");
      $("transactionTableBody").innerHTML =
        `<p class="empty-state">Data belum dapat dimuat. Periksa konfigurasi Supabase dan kebijakan RLS.</p>`;
      showToast("Gagal mengambil data transaksi dari Supabase.");
      return;
    }

    let receiptNames = new Map();
    if (isAdmin && data?.length) {
      const { data: receiptRows, error: receiptError } = await client
        .from("transaction_receipt_details")
        .select("transaction_id, party_name")
        .limit(5000);
      if (receiptError) {
        console.error("Data nama kwitansi:", receiptError);
        showToast(["42P01", "PGRST205"].includes(receiptError.code)
          ? "Fitur kwitansi belum aktif. Jalankan supabase-migration-kwitansi.sql di Supabase."
          : "Nama penyetor/penerima belum dapat dimuat. Periksa migrasi dan hak akses Supabase.");
      } else {
        receiptNames = new Map((receiptRows || []).map((row) => [row.transaction_id, row.party_name]));
      }
    }

    transactions = (data || []).map((row) => ({
      ...row,
      // Nama pihak kwitansi hanya diambil untuk pengurus dari tabel privat terpisah.
      party_name: receiptNames.get(row.id) || "",
      // Normalisasi skema Supabase yang sudah ada ke format internal aplikasi.
      fund: row.fund || "DKM",
      phbi_event: row.phbi_event || null,
      phbi_event_date: row.phbi_event_date || null,
      transaction_date: row.date,
      type: kindToType(row.kind)
    }));
    reportDataReady = true;
    setConnection("Database online", "online");
    populateMonthFilter();
    renderAll();
  }

  function populateMonthFilter() {
    const select = $("monthFilter");
    const current = select.value || "all";
    const onPhbi = $("fundFilter").value === "PHBI";
    const source = onPhbi ? transactions.filter((item) => item.fund === "PHBI" && (!phbiEventReady || item.phbi_event === activePhbiEvent)) : transactions;
    const dateOf = onPhbi ? periodDate : (item) => item.transaction_date;
    $("monthFilterLabel").textContent = onPhbi ? "Periode (tanggal kegiatan)" : "Periode";
    const months = [...new Set(source.map((item) => String(dateOf(item) || "").slice(0, 7)).filter(Boolean))].sort().reverse();
    const years = [...new Set(months.map((month) => month.slice(0, 4)))];
    const monthOptions = months.map((month) => {
      const [year, number] = month.split("-");
      const label = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" })
        .format(new Date(Number(year), Number(number) - 1, 1));
      return `<option value="${month}">${escapeHtml(label)}</option>`;
    }).join("");
    const yearOptions = years.map((year) => `<option value="${year}">Tahun ${year}</option>`).join("");
    const optionsHtml = `<option value="all">Semua periode</option>` +
      (years.length ? `<optgroup label="Tahunan">${yearOptions}</optgroup>` : "") +
      (months.length ? `<optgroup label="Bulanan">${monthOptions}</optgroup>` : "");
    if (select.dataset.sig !== optionsHtml) {
      select.innerHTML = optionsHtml;
      select.dataset.sig = optionsHtml;
    }
    select.value = months.includes(current) || years.includes(current) || current === "all" ? current : "all";
  }

  function getFilteredTransactions() {
    const fund = $("fundFilter").value;
    const month = $("monthFilter").value;
    const type = $("typeFilter").value;
    const search = $("searchInput").value.trim().toLowerCase();

    return transactions.filter((item) => {
      const monthMatch = month === "all" || String(fund === "PHBI" ? periodDate(item) : item.transaction_date).startsWith(month);
      const typeMatch = type === "all" || item.type === type;
      const searchMatch = !search ||
        String(item.description || "").toLowerCase().includes(search) ||
        String(item.category || "").toLowerCase().includes(search);
      const eventMatch = fund !== "PHBI" || !phbiEventReady || item.phbi_event === activePhbiEvent;
      return (fund === "all" || item.fund === fund) && eventMatch && monthMatch && typeMatch && searchMatch;
    });
  }

  function calculate(items) {
    const income = items.filter((x) => x.type === "MASUK").reduce((sum, x) => sum + Number(x.amount || 0), 0);
    const expense = items.filter((x) => x.type === "KELUAR").reduce((sum, x) => sum + Number(x.amount || 0), 0);
    return { income, expense, balance: income - expense };
  }

  function renderFundCards(dkmAvailable = false) {
    for (const id of ["DKM", "PEMBANGUNAN", "PHBI"]) {
      const available = fundsReady || (id === "DKM" && dkmAvailable);
      const totals = calculate(transactions.filter((item) => item.fund === id));
      $(id + "Income").textContent = available ? rupiah(totals.income) : "—";
      $(id + "Expense").textContent = available ? rupiah(totals.expense) : "—";
      $(id + "Balance").textContent = available ? rupiah(totals.balance) : "—";
    }
  }

  const TRANSACTION_PAGE_SIZE = 5;
  let transactionPage = 1;
  let transactionFilterKey = "";

  function pageWindow(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const set = new Set([1, total, current - 1, current, current + 1]);
    if (current <= 3) [2, 3, 4].forEach((p) => set.add(p));
    if (current >= total - 2) [total - 3, total - 2, total - 1].forEach((p) => set.add(p));
    const list = [...set].filter((p) => p >= 1 && p <= total).sort((x, y) => x - y);
    const out = [];
    list.forEach((p, i) => { if (i && p - list[i - 1] > 1) out.push("…"); out.push(p); });
    return out;
  }

  function renderTransactionPager(total) {
    const pager = $("transactionPager");
    if (!pager) return;
    pager.classList.toggle("hidden", total <= 1);
    if (total <= 1) { pager.innerHTML = ""; return; }
    const page = transactionPage;
    pager.innerHTML = `<span class="pager-info">Halaman ${page} dari ${total}</span>
      <nav class="pager-nav" aria-label="Halaman riwayat transaksi">
        <button type="button" class="pager-btn" data-trx-page="${page - 1}" ${page === 1 ? "disabled" : ""} aria-label="Halaman sebelumnya">‹<span class="pager-text"> Sebelumnya</span></button>
        ${pageWindow(page, total).map((p) => p === "…" ? '<span class="pager-gap">…</span>' :
          `<button type="button" class="pager-btn ${p === page ? "active" : ""}" data-trx-page="${p}" ${p === page ? 'aria-current="page"' : ""}>${p}</button>`).join("")}
        <button type="button" class="pager-btn" data-trx-page="${page + 1}" ${page === total ? "disabled" : ""} aria-label="Halaman berikutnya"><span class="pager-text">Berikutnya </span>›</button>
      </nav>`;
  }

  // Pop up rincian saat riwayat transaksi ditekan.
  function showTransactionDetail(id) {
    const item = transactions.find((x) => String(x.id) === String(id));
    if (!item) return;
    let dialog = $("trxDetailDialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "trxDetailDialog";
      dialog.className = "trx-detail";
      // Ketuk area gelap di luar kotak untuk menutup.
      dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
      document.body.appendChild(dialog);
    }
    const incoming = item.type === "MASUK";
    const typeLabel = incoming ? "Pemasukan" : item.type === "KELUAR" ? "Pengeluaran" : "Tidak dikenal";
    const date = new Date(item.transaction_date + "T12:00:00Z");
    const dateLabel = isNaN(date) ? "-" : new Intl.DateTimeFormat("id-ID",
      { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
    const rows = [
      ["Tanggal", dateLabel],
      ["Kas", fundNames[item.fund] || item.fund],
      ["Jenis", typeLabel],
      ["Kategori", item.category || "-"],
      ["Uraian", item.description || "-"]
    ];
    if (item.party_name) rows.push([incoming ? "Nama penyetor" : "Nama penerima", item.party_name]);
    if (item.fund === "PHBI" && item.phbi_event_date) rows.push(["Tanggal kegiatan", formatDate(item.phbi_event_date)]);
    dialog.innerHTML = `
      <div class="trx-detail-head ${incoming ? "in" : "out"}">
        <small>Rincian Transaksi</small>
        <b>${incoming ? "+" : "−"} ${escapeHtml(rupiah(item.amount))}</b>
      </div>
      <dl>${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl>
      <form method="dialog"><button class="btn btn-outline" type="submit">Tutup</button></form>`;
    dialog.showModal();
  }

  $("transactionTableBody").addEventListener("click", (event) => {
    const row = event.target.closest("[data-detail]");
    if (row && !event.target.closest("button")) showTransactionDetail(row.dataset.detail);
  });
  $("transactionTableBody").addEventListener("keydown", (event) => {
    if (event.key !== "Enter" || !event.target.matches("[data-detail]")) return;
    event.preventDefault();
    showTransactionDetail(event.target.dataset.detail);
  });

  function renderTable() {
    updatePhbiControls();
    populateMonthFilter();
    const items = getFilteredTransactions();
    const summary = calculate(items);
    const colspan = isAdmin ? 6 : 5;

    const filterKey = [$("fundFilter").value, $("monthFilter").value, $("typeFilter").value, $("searchInput").value, activePhbiEvent].join("|");
    if (filterKey !== transactionFilterKey) { transactionFilterKey = filterKey; transactionPage = 1; }
    const totalPages = Math.max(1, Math.ceil(items.length / TRANSACTION_PAGE_SIZE));
    if (transactionPage > totalPages) transactionPage = totalPages;
    const startIndex = (transactionPage - 1) * TRANSACTION_PAGE_SIZE;
    const pageItems = items.slice(startIndex, startIndex + TRANSACTION_PAGE_SIZE);

    $("recordCount").textContent = items.length
      ? `Menampilkan ${startIndex + 1}–${startIndex + pageItems.length} dari ${items.length} transaksi`
      : "0 transaksi";
    renderTransactionPager(totalPages);
    $("transactionTableBody").dataset.totalIn = summary.income;
    $("transactionTableBody").dataset.totalOut = summary.expense;
    $("periodSummary").textContent =
      `Periode terpilih — Masuk: ${rupiah(summary.income)} · Keluar: ${rupiah(summary.expense)} · Selisih: ${rupiah(summary.balance)}`;

    if (!items.length) {
      $("transactionTableBody").innerHTML =
        `<p class="empty-state">Belum ada transaksi untuk filter yang dipilih.</p>`;
      return;
    }

    const dayTotals = {};
    items.forEach((item) => {
      const t = dayTotals[item.transaction_date] || (dayTotals[item.transaction_date] = { in: 0, out: 0 });
      if (item.type === "MASUK") t.in += Number(item.amount || 0);
      else if (item.type === "KELUAR") t.out += Number(item.amount || 0);
    });
    const dayLabel = (iso) => {
      const d = new Date(String(iso) + "T12:00:00Z");
      return isNaN(d) ? String(iso || "Tanpa tanggal") :
        new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
    };
    let lastDay = null;
    $("transactionTableBody").innerHTML = pageItems.map((item) => {
      const incoming = item.type === "MASUK";
      const knownType = item.type === "MASUK" || item.type === "KELUAR";
      let head = "";
      if (item.transaction_date !== lastDay) {
        lastDay = item.transaction_date;
        const t = dayTotals[lastDay] || { in: 0, out: 0 };
        head = `<div class="trx-day"><b>${escapeHtml(dayLabel(lastDay))}</b>
          <small>Masuk <span class="in">${escapeHtml(rupiah(t.in))}</span> · Keluar <span class="out">${escapeHtml(rupiah(t.out))}</span></small></div>`;
      }
      const action = isAdmin ? `
        <div class="trx-act row-actions">
          <button class="mini-btn receipt" type="button" data-receipt="${escapeHtml(item.id)}">Kwitansi</button>
          <button class="mini-btn" type="button" data-edit="${escapeHtml(item.id)}">Edit</button>
          <button class="mini-btn delete" type="button" data-delete="${escapeHtml(item.id)}">Hapus</button>
        </div>` : "";
      const note = knownType ? "" : `<small class="event-date-tag">Jenis tidak dikenal (${escapeHtml(item.kind)})</small>`;
      const event = item.fund === "PHBI" && item.phbi_event_date ? `<small class="event-date-tag">Kegiatan: ${escapeHtml(formatDate(item.phbi_event_date))}</small>` : "";
      return `${head}<div class="trx${isAdmin ? " has-act" : ""}" data-detail="${escapeHtml(item.id)}" tabindex="0">
        <span class="trx-ico ${incoming ? "in" : "out"}" aria-hidden="true">${incoming ? "↙" : "↗"}</span>
        <span class="trx-cat">${escapeHtml(item.category)}</span>
        <span class="trx-desc">${escapeHtml(item.description)}${event}${note}</span>
        <span class="trx-amt ${incoming ? "amount-in" : "amount-out"}">${incoming ? "+" : "−"} ${escapeHtml(rupiah(item.amount))}</span>
        ${action}
      </div>`;
    }).join("");
  }

  function renderDashboardInsights() {
    const chart = $("dashboardChart");
    const recent = $("dashboardRecentTransactions");
    if (!chart || !recent) return;

    const now = new Date();
    const monthItems = [];
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const items = transactions.filter((item) => String(item.transaction_date || "").startsWith(key));
      monthItems.push({
        key,
        label: new Intl.DateTimeFormat("id-ID", { month: "short" }).format(date),
        income: calculate(items.filter((item) => item.type === "MASUK")).income,
        expense: calculate(items.filter((item) => item.type === "KELUAR")).expense
      });
    }
    const maxValue = Math.max(1, ...monthItems.flatMap((item) => [item.income, item.expense]));
    chart.innerHTML = monthItems.some((item) => item.income || item.expense)
      ? `<div class="chart-bars">${monthItems.map((item) => {
          const incomeHeight = item.income ? Math.max(4, item.income / maxValue * 100) : 0;
          const expenseHeight = item.expense ? Math.max(4, item.expense / maxValue * 100) : 0;
          return `<div class="chart-month" aria-label="${escapeHtml(item.label)}: pemasukan ${escapeHtml(rupiah(item.income))}, pengeluaran ${escapeHtml(rupiah(item.expense))}">
            <div class="chart-bar-pair">
              <span class="chart-bar income-bar" style="height:${incomeHeight}%" title="Pemasukan ${escapeHtml(rupiah(item.income))}"></span>
              <span class="chart-bar expense-bar" style="height:${expenseHeight}%" title="Pengeluaran ${escapeHtml(rupiah(item.expense))}"></span>
            </div><span class="chart-month-label">${escapeHtml(item.label)}</span></div>`;
        }).join("")}</div>`
      : `<p class="insight-empty">Belum ada transaksi pada enam bulan terakhir.</p>`;

    const latest = [...transactions].sort((a, b) => {
      const dateCompare = String(b.transaction_date || "").localeCompare(String(a.transaction_date || ""));
      return dateCompare || String(b.created_at || "").localeCompare(String(a.created_at || ""));
    }).slice(0, 5);
    recent.innerHTML = latest.length ? latest.map((item) => {
      const incoming = item.type === "MASUK";
      const fundName = fundNames[item.fund] || "Kas Masjid";
      return `<div class="recent-transaction-item">
        <span class="recent-transaction-icon ${incoming ? "recent-in" : "recent-out"}"><i data-lucide="${incoming ? "arrow-down-left" : "arrow-up-right"}" aria-hidden="true"></i></span>
        <div class="recent-transaction-copy"><strong>${escapeHtml(item.description || item.category || "Transaksi")}</strong><span>${escapeHtml(fundName)} · ${escapeHtml(formatDate(item.transaction_date))}</span></div>
        <strong class="recent-transaction-amount ${incoming ? "amount-in" : "amount-out"}">${incoming ? "+" : "−"}${escapeHtml(rupiah(item.amount))}</strong>
      </div>`;
    }).join("") : `<p class="insight-empty">Belum ada transaksi yang tercatat.</p>`;
    if (window.lucide) window.lucide.createIcons();
  }

  function renderAll() {
    renderFundCards(true);
    renderTable();
    renderDashboardInsights();
  }

  // Kolom Tanggal kegiatan hanya muncul (dan wajib) pada form Kas PHBI.
  function updateEventDateField() {
    const onPhbi = $("transactionFund").value === "PHBI";
    $("transactionEventDateField").classList.toggle("hidden", !onPhbi);
    $("transactionEventDate").required = onPhbi;
  }

  function resetTransactionForm() {
    $("transactionForm").reset();
    $("transactionId").value = "";
    $("transactionDate").value = new Date().toISOString().slice(0, 10);
    $("transactionEventDate").value = getJakartaDateInputValue();
    updateEventDateField();
    $("transactionType").value = "MASUK";
    renderCategoryOptions();
    $("transactionPartyName").value = "";
    updatePartyNameLabel();
    $("formTitle").textContent = "Tambah Transaksi";
    $("saveTransactionBtn").textContent = "Simpan Transaksi";
    $("cancelEditBtn").classList.add("hidden");
    setFormMessage("");
    $("transactionForm").classList.add("hidden");
  }

  function openTransactionForm(type) {
    const fund = Object.keys(fundNames).find((key) => key === $("fundFilter").value) || "DKM";
    resetTransactionForm();
    $("transactionFund").value = fund;
    updateEventDateField();
    $("transactionType").value = type;
    renderCategoryOptions();
    updatePartyNameLabel();
    $("formTitle").textContent = (type === "MASUK" ? "Tambah Pemasukan " : "Tambah Pengeluaran ") + fundLabel(fund);
    $("saveTransactionBtn").textContent = type === "MASUK" ? "Simpan Pemasukan" : "Simpan Pengeluaran";
    $("transactionForm").classList.remove("hidden");
    $("transactionForm").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function beginEdit(id) {
    const item = transactions.find((row) => row.id === id);
    if (!item) return;
    $("transactionId").value = item.id;
    $("transactionDate").value = item.transaction_date;
    $("transactionType").value = item.type === "KELUAR" ? "KELUAR" : "MASUK";
    renderCategoryOptions(item.category);
    $("transactionCategory").value = item.category;
    $("transactionFund").value = item.fund;
    $("transactionEventDate").value = item.phbi_event_date || getJakartaDateInputValue();
    updateEventDateField();
    $("transactionAmount").value = item.amount;
    $("transactionDescription").value = item.description;
    $("transactionPartyName").value = item.party_name || "";
    updatePartyNameLabel();
    $("formTitle").textContent = "Edit Transaksi " + fundLabel(item.fund);
    $("saveTransactionBtn").textContent = "Simpan Perubahan";
    $("transactionForm").classList.remove("hidden");
    $("cancelEditBtn").classList.remove("hidden");
    $("adminPanel").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function saveTransaction(event) {
    event.preventDefault();
    if (!isAdmin) return;

    const id = $("transactionId").value;
    const payload = {
      date: $("transactionDate").value,
      kind: typeToKind($("transactionType").value),
      category: $("transactionCategory").value,
      amount: Number($("transactionAmount").value),
      description: $("transactionDescription").value.trim()
    };
    if (fundsReady) payload.fund = $("transactionFund").value;
    if (payload.fund === "PHBI") {
      if (!phbiEventReady) {
        setFormMessage("Jalankan supabase-migration-phbi-kegiatan.sql di Supabase agar transaksi PHBI dapat disimpan per kegiatan.");
        return;
      }
      // Kegiatan mengikuti sub menu yang sedang dibuka (Maulid Nabi / Isro' Mi'raj).
      payload.phbi_event = activePhbiEvent;
      if (!phbiEventDateReady) {
        setFormMessage("Jalankan supabase-migration-phbi-tanggal-kegiatan.sql di Supabase agar tanggal kegiatan dapat disimpan.");
        return;
      }
      payload.phbi_event_date = $("transactionEventDate").value;
      if (!payload.phbi_event_date) {
        setFormMessage("Pilih tanggal kegiatan terlebih dahulu.");
        $("transactionEventDate").focus();
        return;
      }
    }
    const partyName = $("transactionPartyName").value.trim();

    if (!payload.date || !payload.description || !payload.category || !partyName || !Number.isFinite(payload.amount) || payload.amount <= 0) {
      setFormMessage("Lengkapi tanggal, keterangan, nama penyetor/penerima, dan nominal dengan benar.");
      return;
    }

    $("saveTransactionBtn").disabled = true;
    $("saveTransactionBtn").textContent = "Menyimpan...";
    setFormMessage("");

    let result;
    let savedTransactionId = id;
    if (id) {
      result = await client.from("transactions").update(payload).eq("id", id);
    } else {
      result = await client.from("transactions").insert(payload).select("id").single();
      if (!result.error) savedTransactionId = result.data.id;
    }

    if (result.error) {
      console.error(result.error);
      $("saveTransactionBtn").disabled = false;
      $("saveTransactionBtn").textContent = id ? "Simpan Perubahan" : "Simpan Transaksi";
      setFormMessage(`Gagal menyimpan: ${result.error.message}`);
      return;
    }

    const { error: receiptError } = await client
      .from("transaction_receipt_details")
      .upsert({ transaction_id: savedTransactionId, party_name: partyName }, { onConflict: "transaction_id" });

    $("saveTransactionBtn").disabled = false;
    $("saveTransactionBtn").textContent = id ? "Simpan Perubahan" : "Simpan Transaksi";

    if (receiptError) {
      console.error("Gagal menyimpan nama kwitansi:", receiptError);
      // Jika transaksi baru gagal memiliki detail kwitansi, batalkan insert agar data tidak setengah tersimpan.
      if (!id && savedTransactionId) {
        await client.from("transactions").delete().eq("id", savedTransactionId);
      }
      setFormMessage(["42P01", "PGRST205"].includes(receiptError.code)
        ? "Fitur kwitansi belum aktif. Jalankan supabase-migration-kwitansi.sql di Supabase."
        : `Gagal menyimpan nama penyetor/penerima: ${receiptError.message}`);
      return;
    }

    resetTransactionForm();
    await loadTransactions();
    showToast(id ? "Transaksi berhasil diperbarui." : "Transaksi berhasil ditambahkan.");
  }

  async function deleteTransaction(id) {
    if (!isAdmin || !confirm("Hapus transaksi ini? Tindakan ini tidak dapat dibatalkan.")) return;
    const { error } = await client.from("transactions").delete().eq("id", id);
    if (error) {
      console.error(error);
      showToast(`Gagal menghapus transaksi: ${error.message}`);
      return;
    }
    await loadTransactions();
    showToast("Transaksi berhasil dihapus.");
  }

  function terbilangAngka(value) {
    const n = Math.floor(Math.abs(Number(value) || 0));
    const satuan = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan"];
    if (n === 0) return "nol";
    if (n < 10) return satuan[n];
    if (n === 10) return "sepuluh";
    if (n === 11) return "sebelas";
    if (n < 20) return `${terbilangAngka(n - 10)} belas`;
    if (n < 100) return `${terbilangAngka(Math.floor(n / 10))} puluh${n % 10 ? ` ${terbilangAngka(n % 10)}` : ""}`;
    if (n < 200) return `seratus${n - 100 ? ` ${terbilangAngka(n - 100)}` : ""}`;
    if (n < 1000) return `${terbilangAngka(Math.floor(n / 100))} ratus${n % 100 ? ` ${terbilangAngka(n % 100)}` : ""}`;
    if (n < 2000) return `seribu${n - 1000 ? ` ${terbilangAngka(n - 1000)}` : ""}`;
    if (n < 1000000) return `${terbilangAngka(Math.floor(n / 1000))} ribu${n % 1000 ? ` ${terbilangAngka(n % 1000)}` : ""}`;
    if (n < 1000000000) return `${terbilangAngka(Math.floor(n / 1000000))} juta${n % 1000000 ? ` ${terbilangAngka(n % 1000000)}` : ""}`;
    if (n < 1000000000000) return `${terbilangAngka(Math.floor(n / 1000000000))} miliar${n % 1000000000 ? ` ${terbilangAngka(n % 1000000000)}` : ""}`;
    return `${terbilangAngka(Math.floor(n / 1000000000000))} triliun${n % 1000000000000 ? ` ${terbilangAngka(n % 1000000000000)}` : ""}`;
  }

  function terbilangRupiah(value) {
    return `${terbilangAngka(value)} rupiah`;
  }

  
  // ===== Unduh / Cetak PDF =====
  // Mode "print": PDF dibuka di tab baru dan dialog cetak muncul otomatis.
  // Tab dibuka saat tombol diklik (sebelum PDF selesai dibuat) agar tidak diblokir browser.
  function startPdfJob(mode) {
    const job = { mode: mode === "print" ? "print" : mode === "preview" ? "preview" : "save", win: null, sent: false };
    if (job.mode === "print") {
      try {
        job.win = window.open("", "_blank");
        if (job.win) job.win.document.write('<!doctype html><meta charset="utf-8"><title>Menyiapkan cetak</title><p style="font:16px sans-serif;padding:24px">Menyiapkan dokumen untuk dicetak...</p>');
      } catch (err) { job.win = null; }
    }
    return job;
  }
  function endPdfJob(job) {
    if (job && job.win && !job.sent) { try { job.win.close(); } catch (err) { /* abaikan */ } }
  }
  function deliverPdf(doc, filename, job) {
    if (job && job.mode === "preview") { showPdfPreview(doc, filename, { share: Boolean(job.share) }); return; }
    if (!job || job.mode !== "print") { doc.save(filename); return; }
    job.sent = true;
    try { doc.setProperties({ title: filename.replace(/\.pdf$/i, "") }); } catch (err) { /* abaikan */ }
    const keepMs = 5 * 60 * 1000;
    if (job.win && !job.win.closed) {
      doc.autoPrint();
      const url = URL.createObjectURL(doc.output("blob"));
      job.win.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), keepMs);
      return;
    }
    // Tab baru diblokir browser: cetak lewat frame tersembunyi.
    const url = URL.createObjectURL(doc.output("blob"));
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
    frame.onload = () => {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); }
      catch (err) { window.open(url, "_blank"); }
    };
    frame.src = url;
    document.body.appendChild(frame);
    setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, keepMs);
  }

  // ===== Pratinjau PDF =====
  // Mode "preview": PDF ditampilkan dalam jendela pratinjau (per halaman) dengan tombol Unduh, Cetak, Share (kwitansi), dan Tutup.
  const PDFJS_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
  const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  function ensurePdfJs() {
    if (window.pdfjsLib) return Promise.resolve(true);
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = PDFJS_URL;
      s.onload = () => {
        if (!window.pdfjsLib) { resolve(false); return; }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
        resolve(true);
      };
      s.onerror = () => { s.remove(); resolve(false); };
      document.head.appendChild(s);
    });
  }
  function ensurePreviewStyle() {
    if (document.getElementById("pdfPreviewStyle")) return;
    const st = document.createElement("style");
    st.id = "pdfPreviewStyle";
    st.textContent = `
      .pv-overlay{position:fixed;inset:0;z-index:9999;background:rgba(10,24,18,.72);display:flex;flex-direction:column;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)}
      .pv-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 14px;background:#fff;border-bottom:1px solid #d5e0d8}
      .pv-bar b{flex:1 1 160px;font-size:14px;color:#16231c;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .pv-bar .btn{min-height:0;padding:8px 14px;font-size:13px}
      .pv-body{flex:1;overflow:auto;padding:14px 12px;-webkit-overflow-scrolling:touch}
      .pv-body canvas{display:block;margin:0 auto 14px;background:#fff;box-shadow:0 3px 16px rgba(0,0,0,.3)}
      .pv-body iframe{display:block;width:100%;height:100%;min-height:70vh;border:0;background:#fff}
      .pv-msg{color:#fff;text-align:center;padding:24px;font-size:14px}`;
    document.head.appendChild(st);
  }
  // Teks yang menyertai kwitansi saat dibagikan.
  const RECEIPT_SHARE_TEXT = "Alhamdulillahirabbil'alamin, terima kasih kepada seluruh Bapak/Ibu/Saudara/i yang telah menyisihkan rezekinya untuk Masjid Jami Al Ikhlas. Semoga Allah membalas dengan pahala berlipat ganda dan keberkahan yang luas.";

  // Ubah PDF menjadi gambar PNG (satu gambar per halaman) lewat pdf.js.
  async function pdfToImageFiles(doc, filename) {
    if (!(await ensurePdfJs())) throw new Error("pdfjs");
    const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(doc.output("arraybuffer")) }).promise;
    const base = filename.replace(/\.pdf$/i, "");
    const files = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const first = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 1600 / first.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("canvas");
      files.push(new File([blob], pdf.numPages > 1 ? `${base}_${i}.png` : `${base}.png`, { type: "image/png" }));
    }
    return files;
  }
  function downloadFile(file) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url; link.download = file.name;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  // Bagikan kwitansi sebagai GAMBAR lewat menu berbagi perangkat (WhatsApp, dll.) beserta teks ucapan terima kasih.
  // Jika berbagi file tidak didukung, gambar diunduh dan teks disalin ke papan klip.
  async function shareReceiptImage(doc, filename) {
    // Salin teks dulu (saat tombol baru ditekan) sebagai cadangan: sebagian aplikasi tujuan mengabaikan teks yang menyertai gambar.
    let copied = false;
    try { await navigator.clipboard.writeText(RECEIPT_SHARE_TEXT); copied = true; } catch (err) { /* abaikan */ }
    let files = [];
    try {
      files = await pdfToImageFiles(doc, filename);
      if (navigator.canShare && navigator.canShare({ files })) {
        await navigator.share({ files, text: RECEIPT_SHARE_TEXT });
        if (copied) showToast("Teks ucapan terima kasih sudah disalin. Jika belum muncul di keterangan, tempel (paste) secara manual.");
        return;
      }
    } catch (err) {
      if (err && err.name === "AbortError") return; // dibatalkan pengguna
    }
    if (!files.length) {
      showToast("Gambar kwitansi gagal dibuat. Silakan coba lagi.");
      return;
    }
    files.forEach(downloadFile);
    showToast(copied
      ? "Perangkat ini belum mendukung berbagi file langsung. Gambar diunduh dan teks ucapan sudah disalin, silakan kirim lewat WhatsApp."
      : "Perangkat ini belum mendukung berbagi file langsung. Gambar kwitansi diunduh, silakan kirim lewat WhatsApp.");
  }
  async function showPdfPreview(doc, filename, opts = {}) {
    ensurePreviewStyle();
    const old = document.getElementById("pdfPreviewModal");
    if (old) old.remove();
    const wrap = document.createElement("div");
    wrap.id = "pdfPreviewModal";
    wrap.className = "pv-overlay";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute("aria-label", "Pratinjau dokumen");
    const title = document.createElement("b");
    title.textContent = "Pratinjau · " + filename.replace(/\.pdf$/i, "");
    const bar = document.createElement("div");
    bar.className = "pv-bar";
    const mk = (text, cls, fn) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "btn " + cls; b.textContent = text;
      b.addEventListener("click", fn);
      return b;
    };
    const body = document.createElement("div");
    body.className = "pv-body";
    body.innerHTML = '<p class="pv-msg">Menyiapkan pratinjau...</p>';
    let blobUrl = null;
    const onKey = (e) => { if (e.key === "Escape") close(); };
    function close() {
      document.removeEventListener("keydown", onKey);
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      wrap.remove();
    }
    bar.append(
      title,
      mk("Unduh PDF", "btn-primary", () => doc.save(filename)),
      mk("Cetak", "btn-primary", () => deliverPdf(doc, filename, startPdfJob("print"))),
      ...(opts.share ? [mk("Share", "btn-primary", () => shareReceiptImage(doc, filename))] : []),
      mk("Tutup", "btn-outline", close)
    );
    wrap.append(bar, body);
    document.body.appendChild(wrap);
    document.addEventListener("keydown", onKey);
    try {
      if (!(await ensurePdfJs())) throw new Error("pdfjs");
      const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(doc.output("arraybuffer")) }).promise;
      body.innerHTML = "";
      const width = Math.min(900, Math.max(260, body.clientWidth - 24));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: (width / base.width) * dpr });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
        canvas.style.width = width + "px";
        canvas.style.height = Math.floor(vp.height / dpr) + "px";
        body.appendChild(canvas);
        await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
      }
    } catch (err) {
      // Cadangan: tampilkan PDF langsung lewat frame (komponen pratinjau gagal dimuat).
      blobUrl = URL.createObjectURL(doc.output("blob"));
      body.innerHTML = "";
      const frame = document.createElement("iframe");
      frame.src = blobUrl;
      frame.title = "Pratinjau dokumen";
      body.appendChild(frame);
    }
  }

  async function printReceipt(id, mode) {
    const job = startPdfJob(mode);
    job.share = true;
    try { await printReceiptCore(id, job); } finally { endPdfJob(job); }
  }
  async function exportPdf(mode) {
    if (!isAdmin) return;
    const job = startPdfJob(mode);
    try { await exportPdfCore(job); } finally { endPdfJob(job); }
  }

  async function printReceiptCore(id, job) {
      if (!isAdmin) return;
      const item = transactions.find((row) => row.id === id);
      if (!item) {
        showToast("Data transaksi tidak ditemukan.");
        return;
      }
      if (!String(item.party_name || "").trim()) {
        showToast("Nama penyetor/penerima belum diisi. Klik Edit pada transaksi tersebut terlebih dahulu.");
        return;
      }
      if (!window.jspdf || !window.jspdf.jsPDF) {
        showToast("Library PDF belum termuat. Periksa koneksi internet lalu coba lagi.");
        return;
      }

      const { jsPDF } = window.jspdf;
      // Format landscape khusus agar kwitansi tetap lebar dan mudah dibaca.
      // Halaman dibuat lebih tinggi sebesar margin atas tambahan, lalu seluruh isi digeser ke bawah.
      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: [260, 162 + MARGIN_ATAS_TAMBAHAN] });
      doc.internal.write("1 0 0 1 0 " + (-MARGIN_ATAS_TAMBAHAN * doc.internal.scaleFactor).toFixed(3) + " cm");
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = 162;
      const incoming = item.type === "MASUK";
      const receiptDate = String(item.transaction_date || "").replace(/-/g, "");
      const idSuffix = String(item.id || "").replace(/-/g, "").slice(-8).toUpperCase();
      const receiptNumber = `KWT-${incoming ? "IN" : "OUT"}-${receiptDate}-${idSuffix}`;
      const partyName = String(item.party_name || "").trim();
      const partyLabel = incoming ? "Telah Diterima Dari" : "Telah Dibayarkan Kepada";
      const partyCaption = incoming ? "Penyetor / Donatur" : "Penerima";
      const amountWords = terbilangRupiah(item.amount);
      const capitalizedWords = amountWords.charAt(0).toUpperCase() + amountWords.slice(1);
      const description = String(item.description || "-").trim();
      const category = String(item.category || "-").trim();
      const villageName = String(mosqueProfile.village || "Kawunganten")
        .replace(/^desa\s+/i, "").trim() || "Kawunganten";
      const receiptPlaceDate = `${villageName}, ${formatDate(item.transaction_date)}`;
      const mosqueName = String(mosqueProfile.name || "Masjid Jami' Al-Ikhlas")
        .replace(/^DKM\s*/i, "").toUpperCase();

      const labelX = 12;
      const colonX = 63;

      // Helper agar teks panjang mengecil secara proporsional dan tidak menabrak elemen lain.
      const drawFitText = (text, x, y, maxWidth, size, minSize, style = "normal", align = "left", baseline = "alphabetic") => {
        doc.setFont("helvetica", style);
        let fontSize = size;
        doc.setFontSize(fontSize);
        while (fontSize > minSize && doc.getTextWidth(String(text)) > maxWidth) {
          fontSize -= 0.2;
          doc.setFontSize(fontSize);
        }
        const textOptions = { baseline };
        if (align !== "left") textOptions.align = align;
        doc.text(String(text), x, y, textOptions);
      };

      // Label kolom keterangan: ukuran besar, otomatis mengecil jika terlalu panjang untuk kolomnya.
      const drawLabel = (text, y) => {
        doc.setTextColor(70, 80, 88);
        drawFitText(text, labelX, y, colonX - labelX - 3, 12.5, 9, "normal");
      };

      // Bingkai kwitansi dengan warna identitas DKM.
      doc.setFillColor(255, 255, 255);
      doc.rect(0, 0, pageWidth, pageHeight, "F");
      doc.setDrawColor(0, 91, 64);
      doc.setLineWidth(1.1);
      doc.rect(4, 4, pageWidth - 8, pageHeight - 8);
      doc.setLineWidth(0.35);
      doc.rect(6.5, 6.5, pageWidth - 13, pageHeight - 13);

      // Logo masjid.
      let logoData = null;
      if (mosqueProfile.logo_url) {
        logoData = await loadImageAsPngDataUrl(mosqueProfile.logo_url, 600);
      }
      if (!logoData) {
        logoData = await loadImageAsPngDataUrl("kwitansi-logo.png", 600);
      }
      if (logoData) {
        doc.addImage(logoData, "PNG", 12, 10.25, 22, 22, undefined, "FAST");
      }

      // Kop identitas masjid: rata kiri, rapat, dan tidak melewati area judul.
      const headerTextX = 39;
      const headerMaxWidth = 136;
      doc.setTextColor(0, 0, 0);
      drawFitText("DEWAN KEMAKMURAN MASJID (DKM)", headerTextX, 14.9, headerMaxWidth, 10, 8.5, "bold");
      drawFitText(mosqueName, headerTextX, 20.9, headerMaxWidth, 15, 10.5, "bold");
      drawFitText(profileAddressLine(mosqueProfile, " "), headerTextX, 25.8, headerMaxWidth, 8.2, 6.8, "italic");
      // Email (dari Profil masjid) dan tautan aplikasi berada di kop, tepat di bawah alamat.
      doc.setTextColor(0, 91, 64);
      const headerContact = [mosqueProfile.email ? `Email: ${String(mosqueProfile.email).trim()}` : "", "alikhlaspokek.my.id"].filter(Boolean).join("  |  ");
      drawFitText(headerContact, headerTextX, 30.1, headerMaxWidth, 8, 6.5, "normal");
      doc.setTextColor(0, 0, 0);

      // Judul kwitansi membedakan transaksi masuk dan keluar.
      const titleX = 181;
      const titleW = 68;
      doc.setFillColor(0, 91, 34);
      doc.roundedRect(titleX, 12, titleW, 12, 1.2, 1.2, "F");
      doc.setTextColor(255, 255, 255);
      drawFitText(
        incoming ? "KWITANSI PEMASUKAN" : "BUKTI PENGELUARAN",
        titleX + titleW / 2, 18, titleW - 5, 10.5, 8.2, "bold", "center", "middle"
      );
      doc.setTextColor(65, 75, 82);
      // Nomor kwitansi diposisikan tepat di bawah kotak judul dan rata tengah.
      drawFitText(`No. ${receiptNumber}`, titleX + titleW / 2, 29.3, titleW, 7.8, 6.8, "bold", "center", "middle");

      // Garis kop.
      doc.setDrawColor(0, 91, 64);
      doc.setLineWidth(0.7);
      doc.line(11, 36, pageWidth - 11, 36);

      // Area isi menggunakan kolom label dan nilai yang konsisten.
      // (labelX dan colonX dideklarasikan di atas agar bisa dipakai drawLabel)
      const valueX = 68;
      const valueRight = pageWidth - 12;
      const valueWidth = valueRight - valueX;

      drawLabel(partyLabel, 48.5);
      doc.setTextColor(0, 0, 0);
      doc.text(":", colonX, 48.5);
      drawFitText(partyName, valueX, 48.5, valueWidth, 14.5, 10, "bold");
      doc.setDrawColor(190, 202, 196);
      doc.setLineWidth(0.2);
      for (let x = valueX; x < valueRight; x += 2.3) {
        doc.line(x, 53.5, Math.min(x + 0.95, valueRight), 53.5);
      }

      // Terbilang pada bidang hijau dengan ruang yang cukup.
      drawLabel("Uang Sejumlah", 64.8);
      doc.setTextColor(0, 0, 0);
      doc.text(":", colonX, 64.8);
      doc.setFillColor(91, 151, 61);
      doc.roundedRect(valueX, 57.5, valueWidth, 14, 1, 1, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      let wordFontSize = 13.5;
      doc.setFontSize(wordFontSize);
      let wordLines = doc.splitTextToSize(capitalizedWords, valueWidth - 8);
      while (wordLines.length > 2 && wordFontSize > 9.5) {
        wordFontSize -= 0.2;
        doc.setFontSize(wordFontSize);
        wordLines = doc.splitTextToSize(capitalizedWords, valueWidth - 8);
      }
      doc.text(wordLines.slice(0, 2), valueX + 4, wordLines.length > 1 ? 62.3 : 66.1, {
        maxWidth: valueWidth - 8
      });

      // Keterangan pembayaran dan kategori.
      drawLabel("Untuk Pembayaran", 82);
      doc.setTextColor(0, 0, 0);
      doc.text(":", colonX, 82);
      drawFitText(description, valueX, 82, valueWidth, 14, 9.5, "normal");
      doc.setDrawColor(190, 202, 196);
      doc.setLineWidth(0.2);
      for (let x = valueX; x < valueRight; x += 2.3) {
        doc.line(x, 86.5, Math.min(x + 0.95, valueRight), 86.5);
      }

      drawLabel("Pos / Kategori Kas", 97);
      doc.setTextColor(0, 0, 0);
      doc.text(":", colonX, 97);
      drawFitText(category, valueX, 97, valueWidth, 14, 9.5, "normal");

      doc.setDrawColor(0, 91, 64);
      doc.setLineWidth(0.45);
      doc.line(11, 106, pageWidth - 11, 106);

      // Nominal transaksi dibuat paling menonjol di bagian bawah kiri.
      doc.setTextColor(70, 80, 88);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text("JUMLAH NOMINAL", 12, 114);
      doc.setFillColor(0, 91, 34);
      doc.setDrawColor(220, 174, 28);
      doc.setLineWidth(0.75);
      doc.roundedRect(11, 116, 86, 19, 1, 1, "FD");
      doc.setTextColor(255, 255, 255);
      drawFitText(rupiah(item.amount), 54, 129.6, 78, 20, 11, "bold", "center");
      doc.setTextColor(0, 91, 64);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.text("Bukti transaksi tercatat", 12, 141);

      // Tanda tangan penyetor/penerima dan bendahara.
      const leftCenter = 151;
      const rightCenter = 218;
      doc.setTextColor(75, 85, 94);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(11.5);
      doc.text(partyCaption, leftCenter, 114, { align: "center" });
      drawFitText(receiptPlaceDate, rightCenter, 114, 66, 11.5, 8, "normal", "center");

      doc.setDrawColor(145, 154, 160);
      doc.setLineWidth(0.3);
      doc.line(leftCenter - 25, 137, leftCenter + 25, 137);
      doc.line(rightCenter - 25, 137, rightCenter + 25, 137);

      doc.setTextColor(32, 42, 50);
      drawFitText(partyName, leftCenter, 143, 58, 11.5, 8, "bold", "center");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11.5);
      doc.text("Bendahara DKM", rightCenter, 143, { align: "center" });
      if (officerName("bendahara")) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        drawFitText(officerName("bendahara"), rightCenter, 148.5, 58, 10, 7.5, "normal", "center");
      }
      doc.setTextColor(115, 125, 133);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      if (!officerName("bendahara")) doc.text("Pengurus DKM", rightCenter, 148.5, { align: "center" });

      // Catatan kaki tetap berada di dalam bingkai.
      doc.setTextColor(145, 154, 160);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text("* Kwitansi ini merupakan bukti pencatatan resmi sistem kas DKM Al-Ikhlas", 12, 153.6);

      const safeName = String(mosqueProfile.name || "Masjid").replace(/[^a-z0-9-]/gi, "_");
      deliverPdf(doc, `Kwitansi_${incoming ? "Pemasukan" : "Pengeluaran"}_${safeName}_${receiptDate}.pdf`, job);
    }
  function updatePhbiControls() {
    const onPhbi = $("fundFilter").value === "PHBI" && /^kas-phbi/.test(window.location.hash.slice(1));
    const name = phbiEventNames[activePhbiEvent];
    ["phbiTabs", "phbiSubLinks"].forEach((id) => $(id).classList.toggle("hidden", !onPhbi));
    $("phbiSummary").classList.toggle("hidden", !onPhbi || !phbiEventReady);
    if (onPhbi && phbiEventReady) {
      const totals = calculate(transactions.filter((item) => item.fund === "PHBI" && item.phbi_event === activePhbiEvent));
      $("phbiSumIncomeLabel").textContent = "Pemasukan " + name;
      $("phbiSumExpenseLabel").textContent = "Pengeluaran " + name;
      $("phbiSumBalanceLabel").textContent = "Saldo " + name;
      $("phbiSumIncome").textContent = rupiah(totals.income);
      $("phbiSumExpense").textContent = rupiah(totals.expense);
      $("phbiSumBalance").textContent = rupiah(totals.balance);
    }
    const legacy = transactions.filter((item) => item.fund === "PHBI" && !item.phbi_event).length;
    const showNotice = onPhbi && phbiEventReady && isAdmin && legacy > 0;
    $("phbiNotice").classList.toggle("hidden", !showNotice);
    if (showNotice) $("phbiNoticeText").textContent = `${legacy} transaksi PHBI lama belum punya kegiatan, sehingga belum tampil di Maulid Nabi maupun Isro' Mi'raj.`;
  }

  async function assignLegacyPhbi(eventKey) {
    const legacy = transactions.filter((item) => item.fund === "PHBI" && !item.phbi_event);
    if (!isAdmin || !legacy.length) return;
    if (!window.confirm(`Masukkan ${legacy.length} transaksi PHBI lama ke kegiatan ${phbiEventNames[eventKey]}?`)) return;
    const { error } = await client.from("transactions").update({ phbi_event: eventKey }).eq("fund", "PHBI").is("phbi_event", null);
    if (error) { showToast("Gagal memperbarui transaksi: " + error.message); return; }
    showToast("Transaksi PHBI lama dimasukkan ke " + phbiEventNames[eventKey] + ".");
    await loadTransactions();
  }

  async function exportPdfCore(job) {
    const fund = $("fundFilter").value;
    if (!Object.hasOwn(fundNames, fund)) {
      showToast("Pilih Kas DKM, Kas Pembangunan, atau Kas PHBI pada filter Kas.");
      $("fundFilter").focus();
      return;
    }
    if (!reportDataReady || (!fundsReady && fund !== "DKM")) {
      showToast("Data kas belum tersedia untuk mencetak laporan.");
      return;
    }
    const fundName = fundNames[fund];
    let phbiEventLine = "";
    if (fund === "PHBI") {
      if (!phbiEventReady) {
        showToast("Jalankan supabase-migration-phbi-kegiatan.sql di Supabase terlebih dahulu.");
        return;
      }
    }
    const monthValue = $("monthFilter").value;
    if (monthValue === "all") {
      showToast("Pilih satu bulan atau satu tahun pada filter Periode sebelum mengunduh laporan.");
      $("monthFilter").focus();
      return;
    }

    const selectedPrintDate = $("reportPrintDate").value;
    if (!selectedPrintDate) {
      showToast("Pilih tanggal cetak laporan terlebih dahulu.");
      $("reportPrintDate").focus();
      return;
    }

    if (!window.jspdf || !window.jspdf.jsPDF) {
      showToast("Komponen PDF belum termuat. Silakan muat ulang aplikasi.");
      return;
    }

    // Periode bisa bulanan (YYYY-MM) atau tahunan (YYYY).
    const isYearly = /^\d{4}$/.test(monthValue);
    const [year, month] = monthValue.split("-").map(Number);
    const monthStart = isYearly ? `${year}-01-01` : `${monthValue}-01`;
    const monthEndDay = isYearly ? 31 : new Date(year, month, 0).getDate();
    const monthEnd = isYearly ? `${year}-12-31` : `${monthValue}-${String(monthEndDay).padStart(2, "0")}`;
    const fundItems = transactions.filter((item) => item.fund === fund && (fund !== "PHBI" || item.phbi_event === activePhbiEvent));
    const reportDate = (item) => fund === "PHBI" ? periodDate(item) : item.transaction_date;
    const monthItems = fundItems.filter((item) => {
      const date = String(reportDate(item) || "");
      return date >= monthStart && date <= monthEnd;
    }).sort((a, b) => {
      const dateOrder = String(a.transaction_date || "").localeCompare(String(b.transaction_date || ""));
      if (dateOrder !== 0) return dateOrder;
      return String(a.created_at || "").localeCompare(String(b.created_at || ""));
    });

    // Kas PHBI: judul laporan memuat kegiatan beserta tanggal kegiatan yang dipilih pada transaksi.
    const eventDates = [...new Set(monthItems.map((item) => item.phbi_event_date).filter(Boolean))].sort();
    if (fund === "PHBI") {
      const eventDateText = formatEventDates(eventDates);
      phbiEventLine = (phbiEventNames[activePhbiEvent] + (eventDateText ? " - " + eventDateText : "")).toUpperCase();
    }
    // Bila ada lebih dari satu tanggal kegiatan, setiap baris diberi keterangan tanggalnya.
    const detailText = (item) => {
      const base = item.description || "";
      return fund === "PHBI" && eventDates.length > 1 && item.phbi_event_date
        ? base + " (Kegiatan: " + formatNumericDate(item.phbi_event_date) + ")"
        : base;
    };

    if (typeof window.jspdf.jsPDF !== "function") {
      showToast("Library PDF belum siap. Silakan muat ulang aplikasi.");
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 10;
    const contentWidth = pageWidth - margin * 2;
    const totals = calculate(monthItems);

    const period = isYearly
      ? `Tahun ${year}`
      : new Intl.DateTimeFormat("id-ID", {
        month: "long", year: "numeric", timeZone: "Asia/Jakarta"
      }).format(new Date(year, month - 1, 1));

    const [printYear, printMonth, printDay] = selectedPrintDate.split("-").map(Number);
    const printDateValue = new Date(Date.UTC(printYear, printMonth - 1, printDay));
    const printDate = new Intl.DateTimeFormat("id-ID", {
      day: "2-digit", month: "long", year: "numeric", timeZone: "UTC"
    }).format(printDateValue);
    const villageName = String(mosqueProfile.village || "Kawunganten")
      .replace(/^desa\s+/i, "")
      .trim() || "Kawunganten";
    const placeAndDate = `${villageName}, ${printDate}`;

    // Kembalikan kop surat resmi DKM (logo, identitas, alamat, dan QR code).
    // File kop.jpeg tersedia di folder utama aplikasi.
    const letterheadData = await loadImageAsPngDataUrl("kop.jpeg", 1800);
    const headerWidth = contentWidth;
    // kop.jpeg punya ruang putih 104px di bagian atas (dari 1600px lebar), jadi dikurangkan.
    const headerY = MARGIN_ATAS_LAPORAN - headerWidth * (104 / 1600);
    const headerHeight = headerWidth * (350 / 1600);

    if (letterheadData) {
      doc.addImage(
        letterheadData,
        "PNG",
        margin,
        headerY,
        headerWidth,
        headerHeight,
        undefined,
        "FAST"
      );
    } else {
      // Fallback apabila kop.jpeg tidak tersedia saat laporan dicetak.
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(fundLetterheadTitles[fund] || fundLetterheadTitles.DKM, pageWidth / 2, 16 + MARGIN_ATAS_TAMBAHAN, { align: "center" });
      doc.setFontSize(13);
      doc.text("MASJID JAMI' AL-IKHLAS DUSUN POKEK", pageWidth / 2, 23 + MARGIN_ATAS_TAMBAHAN, { align: "center" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text("Dusun Pokek RT 016/004 Desa Kawunganten, Kec. Cikaum - Subang - Jawa Barat 41266", pageWidth / 2, 29 + MARGIN_ATAS_TAMBAHAN, {
        align: "center",
        maxWidth: contentWidth
      });
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.6);
      doc.line(margin, 34 + MARGIN_ATAS_TAMBAHAN, pageWidth - margin, 34 + MARGIN_ATAS_TAMBAHAN);
    }

    const letterheadTitle = fundLetterheadTitles[fund] || fundLetterheadTitles.DKM;
    if (letterheadData) {
      // kop.jpeg berukuran 1600x350 px: tutup baris pertama lalu tulis ulang sesuai kas.
      const px = headerWidth / 1600;
      doc.setFillColor(255, 255, 255);
      doc.rect(margin + 300 * px, headerY + 104 * px, 1035 * px, 60 * px, "F");
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "bold");
      let titleSize = 49 * px * 72 / 25.4;
      doc.setFontSize(titleSize);
      while (titleSize > 6 && doc.getTextWidth(letterheadTitle) > 984 * px) {
        titleSize -= 0.2;
        doc.setFontSize(titleSize);
      }
      doc.text(letterheadTitle, margin + 812 * px, headerY + 147 * px, { align: "center" });
    }

    const headerBottomY = headerY + headerHeight;

    const mosqueName = String(mosqueProfile.name || "Masjid Jami Al-Ikhlas").trim();
    const mosqueLocation = String(mosqueProfile.address || "Dusun Pokek")
      .replace(/\s+RW\s*\d+.*$/i, "")
      .trim();
    const reportNameLine = `${mosqueName} ${mosqueLocation}`.toUpperCase();

    // Saldo awal hanya memakai transaksi kas yang dipilih sebelum bulan laporan.
    // Filter jenis dan pencarian di halaman tidak mengurangi isi laporan bulanan maupun tahunan.
    const openingBalance = fundItems.reduce((balance, item) => {
      const date = reportDate(item);
      if (!date || date >= monthStart) return balance;
      const amount = Number(item.amount || 0);
      if (item.type === "MASUK") return balance + amount;
      if (item.type === "KELUAR") return balance - amount;
      return balance;
    }, 0);

    let runningBalance = openingBalance;
    const formatNumericDate = (value) => {
      const parts = String(value || "").split("-");
      if (parts.length !== 3) return "-";
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    };

    const rows = [[
      1,
      formatNumericDate(monthStart),
      "",
      isYearly ? "Sisa Saldo Tahun Lalu" : "Sisa Saldo Bulan Lalu",
      "",
      "",
      rupiah(openingBalance)
    ]];

    monthItems.forEach((item) => {
      const amount = Number(item.amount || 0);
      if (item.type === "MASUK") runningBalance += amount;
      else if (item.type === "KELUAR") runningBalance -= amount;

      rows.push([
        rows.length + 1,
        formatNumericDate(item.transaction_date),
        item.category || "",
        detailText(item),
        item.type === "MASUK" ? rupiah(amount) : "",
        item.type === "KELUAR" ? rupiah(amount) : "",
        rupiah(runningBalance)
      ]);
    });

    const closingBalance = runningBalance;

    // Judul tiga baris ditempatkan tepat di bawah kop surat.
    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("LAPORAN " + fundName.toUpperCase(), pageWidth / 2, headerBottomY + 7, { align: "center" });
    // Kas PHBI: kegiatan dan tanggalnya tampil tepat di bawah judul laporan.
    const eventOffset = phbiEventLine ? 6.5 : 0;
    if (phbiEventLine) {
      doc.text(phbiEventLine, pageWidth / 2, headerBottomY + 13.5, { align: "center", maxWidth: contentWidth });
    }
    doc.text(reportNameLine, pageWidth / 2, headerBottomY + 13.5 + eventOffset, {
      align: "center",
      maxWidth: contentWidth
    });
    doc.text(`PERIODE ${period.toUpperCase()}`, pageWidth / 2, headerBottomY + 20 + eventOffset, { align: "center" });

    const tableStartY = headerBottomY + 26 + eventOffset;
    const reportFormat = ($("reportFormat") && $("reportFormat").value) || "buku";
    if (reportFormat === "pisah") {
      // Format 2: pemasukan dan pengeluaran dipisah, ditutup rekapitulasi.
      if (typeof doc.autoTable !== "function") {
        showToast("Komponen tabel PDF tidak tersedia. Silakan muat ulang aplikasi.");
        return;
      }
      const line = { lineColor: [0, 0, 0], lineWidth: 0.2 };
      const gridStyle = {
        theme: "grid",
        styles: { font: "helvetica", fontSize: 7.5, textColor: [0, 0, 0], cellPadding: 1.8, valign: "middle", overflow: "linebreak", fillColor: [255, 255, 255], ...line },
        headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: "bold", fontSize: 8, halign: "center", ...line },
        bodyStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], ...line },
        footStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: "bold", halign: "right", ...line }
      };
      const tableMargin = { left: margin, right: margin, top: MARGIN_ATAS_LAPORAN, bottom: 18 };
      const toRows = (type) => monthItems
        .filter((item) => item.type === type)
        .map((item, index) => [index + 1, formatNumericDate(item.transaction_date), item.category || "", detailText(item), rupiah(Number(item.amount || 0))]);
      const sectionTitle = (text, y) => {
        doc.setTextColor(0, 0, 0);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(text, margin, y);
      };
      const sectionColumns = {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 24, halign: "center" },
        2: { cellWidth: 32 },
        3: { cellWidth: 78, halign: "left" },
        4: { cellWidth: 46, halign: "right" }
      };
      let sectionY = tableStartY;
      const drawSection = (title, rowsData, footLabel, footValue) => {
        if (sectionY + 26 > pageHeight - 18) {
          doc.addPage();
          sectionY = MARGIN_ATAS_LAPORAN + 6;
        }
        sectionTitle(title, sectionY);
        doc.autoTable({
          startY: sectionY + 2,
          margin: tableMargin,
          tableWidth: contentWidth,
          head: [["No.", "Tanggal", "Kategori", "Uraian", "Jumlah"]],
          body: rowsData.length ? rowsData : [[{ content: "Tidak ada transaksi pada periode ini", colSpan: 5, styles: { halign: "center", fontStyle: "italic" } }]],
          foot: [[
            { content: footLabel, colSpan: 4, styles: { halign: "right", fontStyle: "bold" } },
            { content: rupiah(footValue), styles: { halign: "right" } }
          ]],
          showHead: "everyPage",
          showFoot: "lastPage",
          rowPageBreak: "avoid",
          columnStyles: sectionColumns,
          ...gridStyle
        });
        sectionY = doc.lastAutoTable.finalY + 7;
      };
      drawSection("A. PEMASUKAN", toRows("MASUK"), "Total Pemasukan", totals.income);
      drawSection("B. PENGELUARAN", toRows("KELUAR"), "Total Pengeluaran", totals.expense);
      if (sectionY + 34 > pageHeight - 18) {
        doc.addPage();
        sectionY = MARGIN_ATAS_LAPORAN + 6;
      }
      sectionTitle("C. REKAPITULASI", sectionY);
      doc.autoTable({
        startY: sectionY + 2,
        margin: tableMargin,
        tableWidth: contentWidth,
        body: [
          [isYearly ? "Sisa Saldo Tahun Lalu" : "Sisa Saldo Bulan Lalu", rupiah(openingBalance)],
          ["Total Pemasukan", rupiah(totals.income)],
          ["Total Pengeluaran", "(" + rupiah(totals.expense) + ")"],
          [{ content: "Saldo Akhir", styles: { fontStyle: "bold" } }, { content: rupiah(closingBalance), styles: { fontStyle: "bold", halign: "right" } }]
        ],
        columnStyles: { 0: { cellWidth: contentWidth - 46, halign: "left" }, 1: { cellWidth: 46, halign: "right" } },
        ...gridStyle
      });
    } else if (typeof doc.autoTable === "function") {
      doc.autoTable({
        startY: tableStartY,
        margin: { left: margin, right: margin, top: MARGIN_ATAS_LAPORAN, bottom: 18 },
        tableWidth: contentWidth,
        head: [["No.", "Tanggal", "Kategori", "Uraian", "Pemasukan", "Pengeluaran", "Sisa"]],
        body: rows,
        foot: [[
          { content: "Jumlah", colSpan: 4, styles: { halign: "right", fontStyle: "bold" } },
          { content: rupiah(totals.income), styles: { halign: "right" } },
          { content: rupiah(totals.expense), styles: { halign: "right" } },
          { content: rupiah(closingBalance), styles: { halign: "right" } }
        ]],
        showHead: "everyPage",
        showFoot: "lastPage",
        rowPageBreak: "avoid",
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: 7.5,
          textColor: [0, 0, 0],
          cellPadding: 1.8,
          lineColor: [0, 0, 0],
          lineWidth: 0.2,
          valign: "middle",
          overflow: "linebreak",
          fillColor: [255, 255, 255]
        },
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          fontStyle: "bold",
          fontSize: 8,
          halign: "center",
          lineColor: [0, 0, 0],
          lineWidth: 0.2
        },
        bodyStyles: {
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          lineColor: [0, 0, 0],
          lineWidth: 0.2
        },
        footStyles: {
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          fontStyle: "bold",
          halign: "right",
          lineColor: [0, 0, 0],
          lineWidth: 0.2
        },
        columnStyles: {
          0: { cellWidth: 8, halign: "center" },
          1: { cellWidth: 23, halign: "center" },
          2: { cellWidth: 26 },
          3: { cellWidth: 58, halign: "left" },
          4: { cellWidth: 26, halign: "right" },
          5: { cellWidth: 26, halign: "right" },
          6: { cellWidth: 23, halign: "right" }
        },
        didParseCell: (data) => {
          if (data.section === "body" && data.row.index === 0 && data.column.index === 3) {
            data.cell.styles.fontStyle = "normal";
          }
        }
      });
    } else {
      showToast("Komponen tabel PDF tidak tersedia. Silakan muat ulang aplikasi.");
      return;
    }

    // Tanda tangan tetap dipertahankan; tanggal cetak berada di atas Pengelola Kas.
    let signY = (doc.lastAutoTable && doc.lastAutoTable.finalY ? doc.lastAutoTable.finalY : tableStartY) + 11;
    const signatureBlockHeight = 47;
    if (signY + signatureBlockHeight > pageHeight - 15) {
      doc.addPage();
      signY = MARGIN_ATAS_LAPORAN + 6;
    }

    const leftCenter = pageWidth * 0.27;
    const rightCenter = pageWidth * 0.73;
    const roleY = signY + 8;

    doc.setTextColor(0, 0, 0);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text("Mengetahui,", leftCenter, roleY, { align: "center" });
    doc.text(placeAndDate, rightCenter, signY, { align: "center", maxWidth: 75 });
    doc.text("Pengelola Kas,", rightCenter, roleY, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("Ketua DKM", leftCenter, roleY + 5, { align: "center" });
    doc.text("Bendahara", rightCenter, roleY + 5, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    if (officerName("ketua")) doc.text(officerName("ketua"), leftCenter, roleY + 29, { align: "center", maxWidth: 62 });
    if (officerName("bendahara")) doc.text(officerName("bendahara"), rightCenter, roleY + 29, { align: "center", maxWidth: 62 });

    const signatureLineY = roleY + 31;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.25);
    doc.line(leftCenter - 24, signatureLineY, leftCenter + 24, signatureLineY);
    doc.line(rightCenter - 24, signatureLineY, rightCenter + 24, signatureLineY);

    const pageCount = doc.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      doc.setPage(page);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.15);
      doc.line(margin, pageHeight - 9, pageWidth - margin, pageHeight - 9);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(0, 0, 0);
      doc.text("DKM Masjid Jami Al-Ikhlas · Laporan " + fundName, margin, pageHeight - 5);
      doc.text(`Halaman ${page} dari ${pageCount}`, pageWidth - margin, pageHeight - 5, { align: "right" });
      doc.text("alikhlaspokek.my.id", pageWidth / 2, pageHeight - 5, { align: "center" });
    }

    const safePeriod = period.replace(/[^a-z0-9-]/gi, "_");
    const safeName = String(mosqueProfile.name || "Masjid").replace(/[^a-z0-9-]/gi, "_");
    const eventFileName = fund === "PHBI" ? "_" + phbiEventNames[activePhbiEvent].replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "") : "";
    deliverPdf(doc, `Laporan_${fundName.replaceAll(" ", "_")}${eventFileName}_${safeName}_${safePeriod}.pdf`, job);
  }

  async function login(event) {
    event.preventDefault();
    if (!client) return;
    const email = toLoginEmail($("loginEmail").value);
    const password = $("loginPassword").value;
    $("loginSubmitBtn").disabled = true;
    $("loginSubmitBtn").textContent = "Memeriksa...";
    setLoginMessage("");

    const { data, error } = await client.auth.signInWithPassword({ email, password });
    $("loginSubmitBtn").disabled = false;
    $("loginSubmitBtn").textContent = "Masuk";

    if (error) {
      setLoginMessage("Login gagal. Periksa email/username dan password.");
      return;
    }

    await verifyAdmin(data.user);
    if (isAdmin || isQurbanStaff) {
      $("loginDialog").close();
      $("loginForm").reset();
      setLoginMessage("");
      // Toast untuk petugas qurban sudah ditampilkan oleh verifyAdmin().
      if (isAdmin) showToast("Login administrator berhasil.");
    } else {
      // Akun valid di Supabase Auth, tetapi tidak ada di admin_users maupun qurban_staff.
      await client.auth.signOut();
      await verifyAdmin(null);
      setLoginMessage("Akun ini belum terdaftar sebagai administrator atau petugas qurban.");
    }
  }

  async function logout() {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) {
      showToast("Gagal keluar dari akun.");
      return;
    }
    await verifyAdmin(null);
    resetTransactionForm();
    renderTable();
    showToast("Anda telah keluar.");
  }


  // Jadwal salat dihitung secara lokal menggunakan koordinat masjid.
  // Tidak menggunakan iframe, API, atau data dari Kementerian Agama.
  const PRAYER_LOCATION = {
    latitude: -6.4838794,
    longitude: 107.7410055,
    timezone: 7,
    timezoneName: "Asia/Jakarta"
  };
  const PRAYER_METHOD = {
    fajrAngle: 20,
    ishaAngle: 18,
    asrShadowFactor: 1,
    dhuhaAltitude: 4.5,
    sunriseSunsetAltitude: -0.833,
    imsakOffset: 10
  };

  function getPrayerDateParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: PRAYER_LOCATION.timezoneName,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return {
      year: Number(values.year),
      month: Number(values.month),
      day: Number(values.day)
    };
  }

  function getPrayerDayOfYear({ year, month, day }) {
    const current = Date.UTC(year, month - 1, day);
    const first = Date.UTC(year, 0, 1);
    return Math.floor((current - first) / 86400000) + 1;
  }

  function getSolarParameters(dateParts) {
    const dayOfYear = getPrayerDayOfYear(dateParts);
    const daysInYear = new Date(Date.UTC(dateParts.year, 1, 29)).getUTCDate() === 29 ? 366 : 365;
    const gamma = (2 * Math.PI / daysInYear) * (dayOfYear - 1);

    const equationOfTime = 229.18 * (
      0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma)
    );

    const declination =
      0.006918 -
      0.399912 * Math.cos(gamma) +
      0.070257 * Math.sin(gamma) -
      0.006758 * Math.cos(2 * gamma) +
      0.000907 * Math.sin(2 * gamma) -
      0.002697 * Math.cos(3 * gamma) +
      0.00148 * Math.sin(3 * gamma);

    const solarNoon = 720 -
      (4 * PRAYER_LOCATION.longitude) -
      equationOfTime +
      (PRAYER_LOCATION.timezone * 60);

    return { declination, solarNoon };
  }

  function getSolarHourAngle(altitudeDegrees, latitudeRadians, declination) {
    const altitude = altitudeDegrees * Math.PI / 180;
    const cosineHourAngle = (
      Math.sin(altitude) -
      Math.sin(latitudeRadians) * Math.sin(declination)
    ) / (
      Math.cos(latitudeRadians) * Math.cos(declination)
    );

    if (cosineHourAngle < -1 || cosineHourAngle > 1) return null;
    return Math.acos(Math.max(-1, Math.min(1, cosineHourAngle))) * 180 / Math.PI;
  }

  function normalizePrayerMinutes(minutes) {
    return ((Math.round(minutes) % 1440) + 1440) % 1440;
  }

  function calculateLocalPrayerTimes(dateParts) {
    const { declination, solarNoon } = getSolarParameters(dateParts);
    const latitude = PRAYER_LOCATION.latitude * Math.PI / 180;
    const latitudeDeclinationDifference = Math.abs(latitude - declination);

    const sunriseAngle = getSolarHourAngle(
      PRAYER_METHOD.sunriseSunsetAltitude, latitude, declination
    );
    const fajrAngle = getSolarHourAngle(
      -PRAYER_METHOD.fajrAngle, latitude, declination
    );
    const ishaAngle = getSolarHourAngle(
      -PRAYER_METHOD.ishaAngle, latitude, declination
    );
    const dhuhaAngle = getSolarHourAngle(
      PRAYER_METHOD.dhuhaAltitude, latitude, declination
    );

    const asrAltitude = Math.atan(
      1 / (PRAYER_METHOD.asrShadowFactor + Math.tan(latitudeDeclinationDifference))
    ) * 180 / Math.PI;
    const asrAngle = getSolarHourAngle(asrAltitude, latitude, declination);

    if ([sunriseAngle, fajrAngle, ishaAngle, dhuhaAngle, asrAngle].some((value) => value === null)) {
      throw new Error("Posisi matahari tidak dapat dihitung untuk tanggal ini.");
    }

    const sunrise = solarNoon - (4 * sunriseAngle);
    const sunset = solarNoon + (4 * sunriseAngle);
    const fajr = solarNoon - (4 * fajrAngle);
    const isha = solarNoon + (4 * ishaAngle);
    const dhuha = solarNoon - (4 * dhuhaAngle);
    const asr = solarNoon + (4 * asrAngle);

    return {
      imsak: normalizePrayerMinutes(fajr - PRAYER_METHOD.imsakOffset),
      subuh: normalizePrayerMinutes(fajr),
      terbit: normalizePrayerMinutes(sunrise),
      duha: normalizePrayerMinutes(dhuha),
      dzuhur: normalizePrayerMinutes(solarNoon + 2),
      ashar: normalizePrayerMinutes(asr),
      maghrib: normalizePrayerMinutes(sunset + 1),
      isya: normalizePrayerMinutes(isha)
    };
  }

  function formatPrayerMinutes(minutes) {
    const hour = Math.floor(minutes / 60);
    const minute = minutes % 60;
    return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  }

  function formatPrayerDate(dateParts) {
    const date = new Date(Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day, 12));
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta"
    }).format(date);
  }

  function getJakartaClockSeconds() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: PRAYER_LOCATION.timezoneName,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
    return (values.hour * 3600) + (values.minute * 60) + values.second;
  }

  function getNextPrayerInfo(todayTimes, todayParts, nowSeconds) {
    const mainPrayers = [
      { key: "subuh", name: "Subuh" },
      { key: "dzuhur", name: "Dzuhur" },
      { key: "ashar", name: "Ashar" },
      { key: "maghrib", name: "Maghrib" },
      { key: "isya", name: "Isya" }
    ];

    for (const prayer of mainPrayers) {
      const prayerSeconds = todayTimes[prayer.key] * 60;
      if (prayerSeconds > nowSeconds) {
        return {
          ...prayer,
          minutes: todayTimes[prayer.key],
          secondsRemaining: prayerSeconds - nowSeconds,
          dayLabel: "Hari ini"
        };
      }
    }

    const tomorrowDate = new Date(Date.UTC(
      todayParts.year, todayParts.month - 1, todayParts.day + 1, 12
    ));
    const tomorrowParts = {
      year: tomorrowDate.getUTCFullYear(),
      month: tomorrowDate.getUTCMonth() + 1,
      day: tomorrowDate.getUTCDate()
    };
    const tomorrowTimes = calculateLocalPrayerTimes(tomorrowParts);
    const tomorrowFajr = tomorrowTimes.subuh * 60;

    return {
      key: "subuh",
      name: "Subuh",
      minutes: tomorrowTimes.subuh,
      secondsRemaining: (86400 - nowSeconds) + tomorrowFajr,
      dayLabel: "Besok"
    };
  }

  function formatPrayerCountdown(totalSeconds) {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  let cachedPrayerDateKey = "";
  let cachedPrayerDateParts = null;
  let cachedPrayerTimes = null;

  function renderLocalPrayerWidget() {
    const grid = $("prayerTimesGrid");
    if (!grid) return;

    try {
      const dateParts = getPrayerDateParts();
      const dateKey = `${dateParts.year}-${dateParts.month}-${dateParts.day}`;

      if (dateKey !== cachedPrayerDateKey || !cachedPrayerTimes) {
        cachedPrayerTimes = calculateLocalPrayerTimes(dateParts);
        cachedPrayerDateParts = dateParts;
        cachedPrayerDateKey = dateKey;

        const prayerItems = [
          ["Imsak", "imsak"],
          ["Subuh", "subuh"],
          ["Terbit", "terbit"],
          ["Duha", "duha"],
          ["Dzuhur", "dzuhur"],
          ["Ashar", "ashar"],
          ["Maghrib", "maghrib"],
          ["Isya", "isya"]
        ];

        // Kartu waktu sholat di kotak sapaan Dashboard (lima waktu utama; ketuk untuk membuka Jadwal Sholat)
        const gp = $("greetingPrayer");
        if (gp) gp.innerHTML = prayerItems.filter(([, key]) => ["subuh", "dzuhur", "ashar", "maghrib", "isya"].includes(key)).map(([label, key]) => `
          <a class="gp-card" href="#jadwal-sholat" data-gp="${key}" aria-label="${label} ${formatPrayerMinutes(cachedPrayerTimes[key])}">
            <span class="gp-name">${label}</span>
            <strong class="gp-time">${formatPrayerMinutes(cachedPrayerTimes[key])}</strong>
          </a>
        `).join("");

        $("prayerTodayDate").textContent = formatPrayerDate(dateParts);
        grid.innerHTML = prayerItems.map(([label, key]) => `
          <div class="prayer-time-card" data-prayer-card="${key}">
            <span class="prayer-time-name">${label}</span>
            <strong class="prayer-time-value">${formatPrayerMinutes(cachedPrayerTimes[key])}</strong>
          </div>
        `).join("");
      }

      const nowSeconds = getJakartaClockSeconds();
      const nextPrayer = getNextPrayerInfo(
        cachedPrayerTimes, cachedPrayerDateParts, nowSeconds
      );

      $("prayerNextName").textContent = nextPrayer.name;
      $("prayerNextTime").textContent = formatPrayerMinutes(nextPrayer.minutes);
      $("prayerNextDate").textContent = nextPrayer.dayLabel;
      $("prayerCountdown").textContent =
        `Menuju waktu salat · ${formatPrayerCountdown(nextPrayer.secondsRemaining)}`;

      document.querySelectorAll("#greetingPrayer [data-gp]").forEach((card) => {
        card.classList.toggle("is-next", nextPrayer.dayLabel === "Hari ini" && card.dataset.gp === nextPrayer.key);
      });

      grid.querySelectorAll("[data-prayer-card]").forEach((card) => {
        card.classList.toggle(
          "is-next",
          nextPrayer.dayLabel === "Hari ini" &&
          card.dataset.prayerCard === nextPrayer.key
        );
      });
    } catch (error) {
      grid.innerHTML = '<div class="prayer-loading">Jadwal salat belum dapat dihitung. Periksa tanggal dan pengaturan waktu perangkat.</div>';
      console.error("Gagal menghitung jadwal salat:", error);
    }
  }

  function initLocalPrayerWidget() {
    renderLocalPrayerWidget();
    window.setInterval(renderLocalPrayerWidget, 1000);
  }

  function renderPage() {
    let requested = window.location.hash.slice(1);
    if (requested === "kas") {
      requested = "kas-dkm";
      window.history.replaceState(null, "", "#kas-dkm");
    }
    if (requested === "kas-phbi") {
      requested = "kas-phbi-maulid";
      window.history.replaceState(null, "", "#kas-phbi-maulid");
    }
    // Ucapan hanya untuk admin. Setelah status login diketahui, selain admin dialihkan ke Jadwal Sholat.
    if (requested === "jadwal-ucapan" && !isAdmin && authChecked) {
      requested = "jadwal-sholat";
      window.history.replaceState(null, "", "#jadwal-sholat");
    }
    if (phbiRoutes[requested]) activePhbiEvent = phbiRoutes[requested];
    const fundRoutes = { "kas-dkm": "DKM", "kas-pembangunan": "PEMBANGUNAN", "kas-phbi-maulid": "PHBI", "kas-phbi-isro": "PHBI" };
    const activeFund = fundRoutes[requested];
    const selected = activeFund ? "transaksi" :
      (["dashboard", "jadwal-sholat", "jadwal-jumat", "jadwal-kegiatan", "jadwal-ucapan", "profil", "qurban-ringkasan", "qurban-peserta", "qurban-penerima", "qurban-scan", "upz-perhimpunan", "upz-pendistribusian", "upz-laporan"].includes(requested) ? requested : "dashboard");

    if (activeFund) {
      const label = fundLabel(activeFund);
      $("fundFilter").value = activeFund;
      if (!$("transactionId").value) $("transactionFund").value = activeFund;
      $("transactionPageTitle").textContent = "Riwayat " + label;
      if (!$("transactionId").value) $("transactionForm").classList.add("hidden");
      $("formTitle").textContent = "Tambah Transaksi " + label;
      renderTable();
    }
    if (requested !== "tv") rememberPage(selected === "transaksi" ? requested : selected);
    updatePhbiControls();
    ["kasTabs", "kasSubLinks"].forEach((id) => $(id).classList.toggle("hidden", !activeFund));
    ["qurbanTabs", "qurbanSubLinks"].forEach((id) => $(id).classList.toggle("hidden", !requested.startsWith("qurban-")));
    ["upzTabs", "upzSubLinks"].forEach((id) => $(id).classList.toggle("hidden", !requested.startsWith("upz-")));
    $("jadwalSubLinks").classList.toggle("hidden", !(requested === "jadwal-sholat" || requested === "jadwal-jumat" || requested === "jadwal-kegiatan" || requested === "jadwal-ucapan"));

    document.querySelectorAll("[data-page]").forEach((page) => {
      page.hidden = page.id !== selected || (page.id === "jadwal-ucapan" && !isAdmin);
    });
    if (selected === "profil" && isAdmin) {
      const activeTab = document.querySelector("[data-profile-tab].is-active") || document.querySelector('[data-profile-tab="profil-masjid"]');
      const target = activeTab?.dataset.profileTab || "profil-masjid";
      document.querySelectorAll("[data-profile-section]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.profileSection !== target));
    }
    document.querySelectorAll(".section-nav a, .phbi-tabs a").forEach((link) => {
      if (link.hash === "#" + requested) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
      if (link.dataset.kas === "PHBI") link.classList.toggle("is-parent", requested.startsWith("kas-phbi"));
      if (link.dataset.kasMenu) {
        link.classList.toggle("is-parent", !!activeFund);
        link.removeAttribute("aria-current");
      }
      if (link.dataset.qurban) {
        link.classList.toggle("is-parent", requested.startsWith("qurban-"));
        link.removeAttribute("aria-current");
      }
      if (link.dataset.jadwal) {
        link.classList.toggle("is-parent", requested === "jadwal-jumat" || requested === "jadwal-kegiatan" || requested === "jadwal-ucapan");
        if (requested === "jadwal-jumat" || requested === "jadwal-kegiatan" || requested === "jadwal-ucapan") link.setAttribute("aria-current", "page");
      }
      if (link.dataset.upz) {
        link.classList.toggle("is-parent", requested.startsWith("upz-"));
        link.removeAttribute("aria-current");
      }
    });
    document.dispatchEvent(new CustomEvent("kas:page", { detail: { page: selected } }));
  }

  function bindEvents() {
    window.addEventListener("hashchange", renderPage);
    $("loginOpenBtn").addEventListener("click", () => {
      setLoginMessage("");
      $("loginDialog").showModal();
    });
    $("loginCloseBtn").addEventListener("click", () => $("loginDialog").close());
    $("loginForm").addEventListener("submit", login);
    $("logoutBtn").addEventListener("click", logout);
    $("transactionForm").addEventListener("submit", saveTransaction);
    $("addIncomeBtn").addEventListener("click", () => openTransactionForm("MASUK"));
    $("addExpenseBtn").addEventListener("click", () => openTransactionForm("KELUAR"));
    $("transactionType").addEventListener("change", () => {
      updatePartyNameLabel();
      renderCategoryOptions();
    });
    $("categoryForm").addEventListener("submit", addCategory);
    $("categoryFund").addEventListener("change", renderCategoryLists);
    $("transactionFund").addEventListener("change", () => renderCategoryOptions());
    [$("incomeCategoryList"), $("expenseCategoryList")].forEach((list) => list.addEventListener("click", (event) => {
      const editButton = event.target.closest("[data-category-edit]");
      const deleteButton = event.target.closest("[data-category-delete]");
      if (editButton) editCategory(editButton.dataset.categoryType, editButton.dataset.categoryEdit);
      if (deleteButton) deleteCategory(deleteButton.dataset.categoryType, deleteButton.dataset.categoryName, deleteButton.dataset.categoryDelete);
    }));
    $("profileSubnav").addEventListener("click", (event) => {
      const button = event.target.closest("[data-profile-tab]");
      if (!button || !isAdmin) return;
      const target = button.dataset.profileTab;
      document.querySelectorAll("[data-profile-section]").forEach((panel) => {
        panel.classList.toggle("hidden", panel.dataset.profileSection !== target);
      });
      document.querySelectorAll("[data-profile-tab]").forEach((tab) => tab.classList.toggle("is-active", tab === button));
    });
    $("profileForm").addEventListener("submit", saveMosqueProfile);
    $("officersForm").addEventListener("submit", saveOfficers);
    $("profileLogoFile").addEventListener("change", () => {
      const file = $("profileLogoFile").files[0];
      $("removeProfileLogo").checked = false;
      if (!file) {
        renderProfileLogoPreview(mosqueProfile.logo_url);
        return;
      }
      const previewUrl = URL.createObjectURL(file);
      renderProfileLogoPreview(previewUrl);
    });
    $("removeProfileLogo").addEventListener("change", (event) => {
      if (event.target.checked) {
        $("profileLogoFile").value = "";
        renderProfileLogoPreview(null);
      } else {
        renderProfileLogoPreview(mosqueProfile.logo_url);
      }
    });
    $("cancelEditBtn").addEventListener("click", resetTransactionForm);
    function updateReportButton() {
      updatePhbiControls();
    }
    $("phbiNotice").addEventListener("click", (event) => {
      const button = event.target.closest("[data-phbi-assign]");
      if (button) assignLegacyPhbi(button.dataset.phbiAssign);
    });
    $("fundFilter").addEventListener("change", () => {
      updateReportButton();
      renderTable();
    });
    document.querySelectorAll("[data-kas]").forEach((link) => {
      link.addEventListener("click", () => {
        $("fundFilter").value = link.dataset.kas;
        updateReportButton();
        if (!$("transactionId").value) $("transactionFund").value = link.dataset.kas;
        renderTable();
      });
    });
    $("transactionPager").addEventListener("click", (event) => {
      const button = event.target.closest("[data-trx-page]");
      if (!button || button.disabled) return;
      transactionPage = Number(button.dataset.trxPage) || 1;
      renderTable();
      $("transactionPageTitle").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("monthFilter").addEventListener("change", renderTable);
    $("typeFilter").addEventListener("change", renderTable);
    $("searchInput").addEventListener("input", renderTable);
    $("exportPreviewBtn").addEventListener("click", () => exportPdf("preview"));

    $("transactionTableBody").addEventListener("click", (event) => {
      const editButton = event.target.closest("[data-edit]");
      const deleteButton = event.target.closest("[data-delete]");
      const receiptButton = event.target.closest("[data-receipt]");
      if (editButton) beginEdit(editButton.dataset.edit);
      if (deleteButton) deleteTransaction(deleteButton.dataset.delete);
      if (receiptButton) printReceipt(receiptButton.dataset.receipt, "preview");
    });
  }

  // Konteks yang dipakai modul tambahan (upz.js).
  window.KAS_CTX = {
    get client() { return client; },
    get isAdmin() { return isAdmin; },
    usernameDomain: USERNAME_DOMAIN,
    toLoginEmail,
    get canQurban() { return isAdmin || isQurbanStaff; },
    get profile() { return mosqueProfile; },
    showToast, rupiah, loadImageAsPngDataUrl, startPdfJob, endPdfJob, deliverPdf, officerName
  };

  async function init() {
    $("currentYear").textContent = new Date().getFullYear();
    $("transactionDate").value = getJakartaDateInputValue();
    $("reportPrintDate").value = getJakartaDateInputValue();
    $("transactionEventDate").value = getJakartaDateInputValue();
    updatePartyNameLabel();
    restoreLastPage();
    initIdleWatch();
    bindEvents();
    renderPage();
    renderMosqueProfile();
    initLocalPrayerWidget();
    if (window.ShareJadwal) {
      window.ShareJadwal.init({
        getProfile: () => mosqueProfile,
        getParts: getPrayerDateParts,
        calc: calculateLocalPrayerTimes,
        fmt: formatPrayerMinutes,
        dateLabel: formatPrayerDate,
        toast: showToast
      });
    }
    if (window.ShareJadwalBulanan) {
      window.ShareJadwalBulanan.init({
        getProfile: () => mosqueProfile,
        getParts: getPrayerDateParts,
        calc: calculateLocalPrayerTimes,
        fmt: formatPrayerMinutes,
        toast: showToast
      });
    }

    if (!configured) {
      authChecked = true;
      setConnection("Konfigurasi diperlukan", "error");
      $("fundStatus").textContent = "Konfigurasi Supabase diperlukan.";
      $("transactionTableBody").innerHTML =
        `<p class="empty-state">Isi SUPABASE_URL dan SUPABASE_ANON_KEY pada file config.js untuk menghubungkan database.</p>`;
      return;
    }

    if (!window.supabase || !window.supabase.createClient) {
      authChecked = true;
      setConnection("Library gagal dimuat", "error");
      $("fundStatus").textContent = "Data kas gagal dimuat.";
      showToast("Tidak dapat memuat Supabase. Periksa koneksi internet.");
      return;
    }

    client = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);

    let { data: { session } } = await client.auth.getSession();
    // Sesi lama yang sudah lewat 10 menit tanpa aktivitas tidak dipulihkan.
    const lastActive = readLastActivity();
    if (session?.user && lastActive && Date.now() - lastActive > IDLE_LIMIT_MS) {
      await client.auth.signOut({ scope: "local" });
      session = null;
      writeLastActivity(0);
      showToast("Sesi berakhir karena tidak ada aktivitas selama 10 menit. Silakan login kembali.");
    }
    await verifyAdmin(session?.user || null);
    await loadMosqueProfile();
    await loadOfficers();
    await loadCategories();
    await loadTransactions();

    // Jalankan proses lanjutan setelah callback auth selesai agar tidak
    // menahan lock internal Supabase saat melakukan query berikutnya.
    client.auth.onAuthStateChange((_event, sessionData) => {
      window.setTimeout(async () => {
        await verifyAdmin(sessionData?.user || null);
        await loadMosqueProfile();
        await loadOfficers();
        await loadCategories();
        await loadTransactions();
      }, 0);
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
