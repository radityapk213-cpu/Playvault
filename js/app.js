
(() => {
  const $ = id => document.getElementById(id);
  const client = window.pvSupabase;

  let games = [];

  const safe = value =>
    String(value ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  const validUrl = value => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  };

  function cover(g) {
    const url = validUrl(g.cover_url);

    return url
      ? `<img src="${safe(url)}" alt="${safe(g.title)}" loading="lazy">`
      : `<span>PLAYVAULT</span>`;
  }

  function card(g) {
    return `
      <article class="game-card" data-id="${safe(g.id)}">
        <div class="game-cover">
          ${cover(g)}
        </div>
        <div class="game-info">
          <h3>${safe(g.title)}</h3>
          <div class="game-meta">
            <span class="pill">${safe(g.platform)}</span>
            <span>★ ${Number(g.rating || 0).toFixed(1)}</span>
          </div>
        </div>
      </article>
    `;
  }

  function renderPopular() {
    const grid = $("popularGrid");
    const empty = $("popularEmpty");

    if (!grid) return;

    const featured = games
      .filter(g => g.is_featured)
      .slice(0, 8);

    grid.innerHTML = featured.length
      ? featured.map(card).join("")
      : "";

    if (empty) {
      empty.classList.toggle("hidden", featured.length > 0);
    }
  }

  function render() {
    const q = $("searchInput").value
      .toLowerCase()
      .trim();

    const platform = $("platformFilter").value;
    const sort = $("sortSelect").value;

    let list = games.filter(g => {
      const title = (g.title || "").toLowerCase();
      const genre = (g.genre || "").toLowerCase();

      return (
        (!q || title.includes(q) || genre.includes(q)) &&
        (!platform || g.platform === platform)
      );
    });

    if (sort === "rating") {
      list.sort((a, b) =>
        Number(b.rating || 0) - Number(a.rating || 0)
      );
    } else if (sort === "name") {
      list.sort((a, b) =>
        a.title.localeCompare(b.title)
      );
    } else {
      list.sort((a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
      );
    }

    $("gameGrid").innerHTML = list.length
      ? list.map(card).join("")
      : "";

    $("emptyState").classList.toggle(
      "hidden",
      list.length > 0
    );

    $("gameCount").textContent =
      `${list.length} game`;

    renderPopular();
  }

  function showError(message) {
    $("gameGrid").innerHTML = `
      <div class="empty">
        ${safe(message)}
      </div>
    `;

    $("gameCount").textContent = "Gagal memuat";
  }

  async function loadGames() {
    if (!client) {
      showError(
        "Supabase belum terhubung. Periksa js/config.js."
      );
      return;
    }

    $("gameGrid").innerHTML =
      `<div class="loading">Memuat katalog game...</div>`;

    try {
      const { data, error } = await client
        .from("games")
        .select(`
          id,
          title,
          slug,
          platform,
          genre,
          year,
          rating,
          file_size,
          file_format,
          cover_url,
          description,
          instructions,
          is_featured,
          created_at,
          download_links (
            id,
            label,
            link_type,
            url
          )
        `)
        .eq("is_published", true)
        .order("created_at", {
          ascending: false
        });

      if (error) throw error;

      games = data || [];

      render();

    } catch (error) {
      console.error("Gagal memuat game:", error);
      showError("Gagal memuat katalog: " + error.message);
    }
  }

  function showGame(id) {
    const g = games.find(
      x => String(x.id) === String(id)
    );

    if (!g) return;

    const links = (g.download_links || [])
      .filter(x => x.url && validUrl(x.url));

    $("modalBody").innerHTML = `
      <div class="detail-cover">
        ${cover(g)}
      </div>

      <span class="eyebrow">
        ${safe(g.platform)} · ${safe(g.genre || "Game")}
      </span>

      <h2 id="modalTitle">${safe(g.title)}</h2>

      <div class="detail-meta">
        <span class="pill">${safe(g.year || "Tahun tidak tersedia")}</span>
        <span class="pill">${safe(g.file_size || "Ukuran tidak tersedia")}</span>
        <span class="pill">${safe(g.file_format || "Format tidak tersedia")}</span>
        <span class="pill">★ ${Number(g.rating || 0).toFixed(1)}</span>
      </div>

      <p>${safe(g.description || "Belum ada deskripsi.")}</p>

      ${
        g.instructions
          ? `<h3>Catatan / Panduan</h3>
             <p>${safe(g.instructions)}</p>`
          : ""
      }

      <h3>Unduhan resmi / berizin</h3>

      <div class="download-list">

        ${
          links.length
            ? links.map(l => `
                <div class="download-item">
                  <div>
                    <b>${safe(l.label)}</b>
                    <small>
                      ${l.link_type === "direct"
                        ? "Direct download"
                        : "Halaman eksternal"}
                    </small>
                  </div>

                  <button
                    class="btn primary small"
                    data-download="${safe(l.id)}"
                    data-url="${encodeURIComponent(validUrl(l.url))}">
                    Buka tautan ↗
                  </button>
                </div>
              `).join("")
            : `<p class="muted">Belum ada tautan download.</p>`
        }

      </div>
    `;

    $("gameModal").classList.remove("hidden");
  }

  async function trackAndOpen(linkId, url) {
    const safeLink = validUrl(url);

    if (!safeLink) {
      alert("Tautan tidak valid.");
      return;
    }

    // Buka tab secara langsung agar tidak mudah diblokir browser.
    const newTab = window.open(
      safeLink,
      "_blank",
      "noopener,noreferrer"
    );

    if (!newTab) {
      alert("Browser memblokir tab baru. Izinkan pop-up untuk PlayVault.");
    }

    try {
      if (client) {
        const { error } = await client.rpc(
          "record_download",
          { p_link_id: linkId }
        );

        if (error) throw error;
      }
    } catch (error) {
      console.warn(
        "Statistik download tidak tercatat:",
        error
      );
    }
  }

  // Event klik
  document.addEventListener("click", e => {
    const close = e.target.closest("[data-close]");

    if (close) {
      $("gameModal").classList.add("hidden");
      return;
    }

    const download = e.target.closest("[data-download]");

    if (download) {
      let url;

      try {
        url = decodeURIComponent(download.dataset.url);
      } catch {
        alert("Tautan tidak valid.");
        return;
      }

      trackAndOpen(download.dataset.download, url);
      return;
    }

    const gameCard = e.target.closest(".game-card");

    if (gameCard) {
      showGame(gameCard.dataset.id);
    }
  });

  // Pencarian dan filter
  ["searchInput", "platformFilter", "sortSelect"]
    .forEach(id => {
      const element = $(id);

      if (element) {
        element.addEventListener(
          id === "searchInput" ? "input" : "change",
          render
        );
      }
    });

  // Menu mobile
  if ($("menuToggle") && $("mainNav")) {
    $("menuToggle").addEventListener("click", () => {
      $("mainNav").classList.toggle("open");
    });

    $("mainNav").querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        $("mainNav").classList.remove("open");
      });
    });
  }

  // Tahun footer
  if ($("year")) {
    $("year").textContent = new Date().getFullYear();
  }

  // Muat katalog
  loadGames();

})();
      
