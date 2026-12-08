(() => {
  const $ = id => document.getElementById(id);
  const client = window.pvSupabase;
  let games = [];
  const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const cover = g => g.cover_url ? `<img src="${safe(g.cover_url)}" alt="${safe(g.title)}" loading="lazy">` : `<span>PLAYVAULT</span>`;
  function card(g) {
    return `<article class="game-card" data-id="${g.id}"><div class="game-cover">${cover(g)}</div><div class="game-info"><h3>${safe(g.title)}</h3><div class="game-meta"><span class="pill">${safe(g.platform)}</span><span>★ ${Number(g.rating || 0).toFixed(1)}</span></div></div></article>`;
  }
  function render() {
    const q = $("searchInput").value.toLowerCase().trim(), platform = $("platformFilter").value, sort = $("sortSelect").value;
    let list = games.filter(g => (!q || g.title.toLowerCase().includes(q) || (g.genre || "").toLowerCase().includes(q)) && (!platform || g.platform === platform));
    if (sort === "rating") list.sort((a,b) => (b.rating||0)-(a.rating||0));
    else if (sort === "name") list.sort((a,b) => a.title.localeCompare(b.title));
    else list.sort((a,b) => new Date(b.created_at)-new Date(a.created_at));
    $("gameGrid").innerHTML = list.length ? list.map(card).join("") : "";
    $("emptyState").classList.toggle("hidden", !!list.length);
    $("gameCount").textContent = `${list.length} game`;
  }
  async function loadGames() {
    if (!client) { $("gameGrid").innerHTML = `<div class="empty">Supabase belum dikonfigurasi. Isi URL dan anon key pada <b>js/config.js</b>, lalu jalankan SQL pada <b>supabase/schema.sql</b>.</div>`; $("gameCount").textContent = "Belum terhubung"; return; }
    const { data, error } = await client.from("games").select("id,title,slug,platform,genre,year,rating,file_size,file_format,cover_url,description,instructions,is_featured,created_at,download_links(id,label,link_type,url)").eq("is_published", true).order("created_at", {ascending:false});
    if (error) { $("gameGrid").innerHTML = `<div class="empty">Gagal memuat katalog: ${safe(error.message)}</div>`; return; }
    games = data || []; render();
  }
  async function showGame(id) {
    const g = games.find(x => String(x.id) === String(id)); if (!g) return;
    const links = (g.download_links || []).filter(x => x.url);
    $("modalBody").innerHTML = `<div class="detail-cover">${cover(g)}</div><span class="eyebrow">${safe(g.platform)} · ${safe(g.genre || "Game")}</span><h2 id="modalTitle">${safe(g.title)}</h2><div class="detail-meta"><span class="pill">${safe(g.year || "Tahun tidak tersedia")}</span><span class="pill">${safe(g.file_size || "Ukuran tidak tersedia")}</span><span class="pill">${safe(g.file_format || "Format tidak tersedia")}</span><span class="pill">★ ${Number(g.rating||0).toFixed(1)}</span></div><p>${safe(g.description || "Belum ada deskripsi.")}</p>${g.instructions ? `<h3>Catatan / Panduan</h3><p>${safe(g.instructions)}</p>` : ""}<h3>Unduhan resmi / berizin</h3><div class="download-list">${links.length ? links.map(l=>`<div class="download-item"><div><b>${safe(l.label)}</b><small>${l.link_type === "direct" ? "Direct download" : "Halaman eksternal"}</small></div><button class="btn primary small" data-download="${l.id}" data-url="${encodeURIComponent(l.url)}">Buka tautan ↗</button></div>`).join("") : `<p class="muted">Belum ada tautan download.</p>`}</div>`;
    $("gameModal").classList.remove("hidden");
  }
  async function trackAndOpen(linkId, url) {
    try { await client.rpc("record_download", { p_link_id: linkId }); } catch(e) { console.warn("Statistik download tidak tercatat", e); }
    window.open(url, "_blank", "noopener,noreferrer");
  }
  document.addEventListener("click", e => {
    const c = e.target.closest("[data-close]"); if (c) $("gameModal").classList.add("hidden");
    const cardEl = e.target.closest(".game-card"); if (cardEl) showGame(cardEl.dataset.id);
    const dl = e.target.closest("[data-download]"); if (dl) trackAndOpen(dl.dataset.download, decodeURIComponent(dl.dataset.url));
  });
  ["searchInput","platformFilter","sortSelect"].forEach(id => $(id).addEventListener(id === "searchInput" ? "input" : "change", render));
  $("menuToggle").addEventListener("click", () => $("mainNav").classList.toggle("open"));
  $("year").textContent = new Date().getFullYear();
  loadGames();
})();