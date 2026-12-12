
(() => {
  const $ = id => document.getElementById(id);
  const db = window.pvSupabase;

  let rows = [];
  let selectedCover = null;
  let previewUrl = null;

  const BUCKET = "game-covers";
  const MAX_SIZE = 5 * 1024 * 1024;

  const allowedTypes = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
  };

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

  function showMessage(message) {
    $("formMessage").textContent = message;
  }

  function setPreview(url) {
    const img = $("coverPreview");

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    }

    if (url) {
      img.src = url;
      img.classList.add("visible");
    } else {
      img.removeAttribute("src");
      img.classList.remove("visible");
    }
  }

  function clearCoverSelection() {
    selectedCover = null;
    $("coverFile").value = "";
  }

  function addLinkRow(link = {}) {
    const wrap = document.createElement("div");
    wrap.className = "link-row";

    wrap.innerHTML = `
      <select class="link-type">
        <option value="direct">Direct</option>
        <option value="external">External</option>
      </select>

      <input class="link-label"
        placeholder="Nama server / sumber"
        maxlength="80"
        value="${esc(link.label || "")}">

      <input class="link-url"
        type="url"
        placeholder="https://..."
        value="${esc(link.url || "")}">

      <button type="button" aria-label="Hapus tautan">
        Hapus
      </button>
    `;

    wrap.querySelector(".link-type").value =
      link.link_type || "direct";

    wrap.querySelector("button").onclick = () => wrap.remove();

    $("downloadLinks").appendChild(wrap);
  }

  function resetForm() {
    $("gameForm").reset();

    $("gameId").value = "";
    $("downloadLinks").innerHTML = "";
    $("formHeading").textContent = "Tambah Game";
    $("isPublished").checked = true;

    clearCoverSelection();
    setPreview(null);

    showMessage("");
  }

  function getLinks() {
    return [...$("downloadLinks").querySelectorAll(".link-row")]
      .map(r => ({
        link_type: r.querySelector(".link-type").value,
        label: r.querySelector(".link-label").value.trim(),
        url: r.querySelector(".link-url").value.trim()
      }))
      .filter(x => x.label && x.url);
  }

  async function guard() {
    if (!db) {
      alert("Konfigurasi Supabase belum diisi.");
      location.href = "login.html";
      return false;
    }

    const { data: { user }, error } = await db.auth.getUser();

    if (error || !user) {
      location.href = "login.html";
      return false;
    }

    const { data: admin, error: adminError } = await db
      .from("admin_users")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError || !admin) {
      await db.auth.signOut();
      location.href = "login.html";
      return false;
    }

    $("adminEmail").textContent = user.email;

    return true;
  }

  async function load() {
    const { data, error } = await db
      .from("games")
      .select("*,download_links(*)")
      .order("created_at", { ascending: false });

    if (error) {
      $("adminGameRows").innerHTML =
        `<tr><td colspan="5">${esc(error.message)}</td></tr>`;
      return;
    }

    rows = data || [];

    $("totalGames").textContent = rows.length;

    $("publishedGames").textContent =
      rows.filter(x => x.is_published).length;

    $("totalDownloads").textContent =
      rows.reduce((n, x) => n + (x.download_count || 0), 0)
        .toLocaleString("id-ID");

    renderRows();
  }

  function renderRows() {
    const q = $("adminSearch").value.toLowerCase();

    const list = rows.filter(g =>
      (g.title || "").toLowerCase().includes(q)
    );

    $("adminGameRows").innerHTML = list.length
      ? list.map(g => `
        <tr>
          <td>
            <b>${esc(g.title)}</b><br>
            <span class="muted">${esc(g.slug)}</span>
          </td>
          <td>${esc(g.platform)}</td>
          <td>${g.is_published ? "Publik" : "Draft"}</td>
          <td>${g.download_count || 0}</td>
          <td>
            <div class="table-actions">
              <button data-edit="${esc(g.id)}">Edit</button>
              <button class="delete" data-delete="${esc(g.id)}">
                Hapus
              </button>
            </div>
          </td>
        </tr>
      `).join("")
      : `<tr><td colspan="5">Belum ada game.</td></tr>`;
  }

  // Memeriksa gambar sebelum upload.
  function validateCover(file) {
    if (!file) return "Pilih gambar terlebih dahulu.";

    if (!allowedTypes[file.type]) {
      return "Format harus JPG, PNG, atau WebP.";
    }

    if (file.size > MAX_SIZE) {
      return "Ukuran gambar maksimal 5 MB.";
    }

    return null;
  }

  // Mengunggah gambar ke Supabase Storage.
  async function uploadCover(file, slug, platform) {
    const error = validateCover(file);

    if (error) throw new Error(error);

    const extension = allowedTypes[file.type];

    const folder = String(platform || "other")
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "-");

    const filename =
      `${slug}-${crypto.randomUUID()}.${extension}`;

    const path = `${folder}/${filename}`;

    const { data, error: uploadError } = await db.storage
      .from(BUCKET)
      .upload(path, file, {
        cacheControl: "3600",
        contentType: file.type,
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { data: publicData } = db.storage
      .from(BUCKET)
      .getPublicUrl(data.path);

    return {
      path: data.path,
      url: publicData.publicUrl
    };
  }

  // Mengambil path gambar milik bucket kita sendiri.
  function getCoverPath(url) {
    if (!url) return null;

    try {
      const parsed = new URL(url);
      const marker = `/storage/v1/object/public/${BUCKET}/`;

      const index = parsed.pathname.indexOf(marker);

      if (index === -1) return null;

      return decodeURIComponent(
        parsed.pathname.slice(index + marker.length)
      );
    } catch {
      return null;
    }
  }

  async function deleteCover(url) {
    const path = getCoverPath(url);

    if (!path) return;

    const { error } = await db.storage
      .from(BUCKET)
      .remove([path]);

    if (error) throw error;
  }

  async function save(e) {
    e.preventDefault();

    const message = $("formMessage");
    message.textContent = "";

    const slug = $("slug").value.trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "");

    const id = $("gameId").value;
    const oldGame = id
      ? rows.find(x => String(x.id) === String(id))
      : null;

    const payload = {
      title: $("title").value.trim(),
      slug,
      platform: $("platform").value,
      genre: $("genre").value.trim() || null,
      year: $("year").value
        ? Number($("year").value) : null,
      rating: $("rating").value
        ? Number($("rating").value) : 0,
      file_size: $("fileSize").value.trim() || null,
      file_format: $("fileFormat").value.trim() || null,
      cover_url: oldGame?.cover_url || null,
      description: $("description").value.trim() || null,
      instructions: $("instructions").value.trim() || null,
      is_published: $("isPublished").checked,
      is_featured: $("isFeatured").checked
    };

    const links = getLinks();

    if (!payload.title || !slug || !payload.platform) {
      showMessage("Lengkapi nama, slug, dan platform.");
      return;
    }

    if (links.some(l => !/^https:\/\//i.test(l.url))) {
      showMessage("Gunakan URL HTTPS untuk setiap tautan.");
      return;
    }

    if (selectedCover) {
      const validationError = validateCover(selectedCover);

      if (validationError) {
        showMessage(validationError);
        return;
      }
    }

    $("saveGameBtn").disabled = true;
    $("saveGameBtn").textContent = "Menyimpan...";

    let uploadedCover = null;

    try {
      // Upload cover baru jika admin memilih gambar.
      if (selectedCover) {
        message.textContent = "Mengunggah gambar...";

        uploadedCover = await uploadCover(
          selectedCover,
          slug,
          payload.platform
        );

        payload.cover_url = uploadedCover.url;
      }

      let gameId = id;

      // Simpan data game.
      if (id) {
        const { error } = await db
          .from("games")
          .update(payload)
          .eq("id", id);

        if (error) throw error;

      } else {
        const { data, error } = await db
          .from("games")
          .insert(payload)
          .select("id")
          .single();

        if (error) throw error;

        gameId = data.id;
      }

      // Perbarui tautan download.
      const { error: delError } = await db
        .from("download_links")
        .delete()
        .eq("game_id", gameId);

      if (delError) throw delError;

      if (links.length) {
        const { error: insError } = await db
          .from("download_links")
          .insert(
            links.map(l => ({
              ...l,
              game_id: gameId
            }))
          );

        if (insError) throw insError;
      }

      // Hapus cover lama setelah cover baru berhasil disimpan.
      let coverWarning = "";

      if (
        uploadedCover &&
        oldGame?.cover_url &&
        oldGame.cover_url !== uploadedCover.url
      ) {
        try {
          await deleteCover(oldGame.cover_url);
        } catch (err) {
          coverWarning =
            " Cover lama belum berhasil dihapus: " + err.message;
        }
      }

      // Notifikasi Telegram hanya untuk game baru yang dipublikasikan.
      let telegramNotice = "";

      if (!id && payload.is_published) {
        message.textContent = "Mengirim notifikasi Telegram...";

        const { data: telegramData, error: telegramError } =
          await db.functions.invoke("telegram-new-game", {
            body: { gameId }
          });

        if (telegramError) {
          telegramNotice =
            " Notifikasi Telegram gagal: " +
            telegramError.message;
        } else if (!telegramData?.success) {
          telegramNotice =
            " Notifikasi Telegram belum berhasil dikirim.";
        } else {
          telegramNotice =
            " Notifikasi Telegram berhasil dikirim!";
        }
      }

      showMessage(
        "Game berhasil disimpan." +
        telegramNotice +
        coverWarning
      );

      resetForm();
      await load();

    } catch (err) {

      // Bersihkan gambar baru jika penyimpanan gagal.
      if (uploadedCover) {
        try {
          await deleteCover(uploadedCover.url);
        } catch (cleanupError) {
          console.error(
            "Gagal membersihkan gambar baru:",
            cleanupError
          );
        }
      }

      showMessage("Gagal menyimpan: " + err.message);

    } finally {
      $("saveGameBtn").disabled = false;
      $("saveGameBtn").textContent = "Simpan Game";
    }
  }

  function edit(id) {
    const g = rows.find(x => String(x.id) === String(id));

    if (!g) return;

    $("gameId").value = g.id;
    $("title").value = g.title;
    $("slug").value = g.slug;
    $("platform").value = g.platform;
    $("genre").value = g.genre || "";
    $("year").value = g.year || "";
    $("rating").value = g.rating || 0;
    $("fileSize").value = g.file_size || "";
    $("fileFormat").value = g.file_format || "";
    $("description").value = g.description || "";
    $("instructions").value = g.instructions || "";

    $("isPublished").checked = g.is_published;
    $("isFeatured").checked = g.is_featured;

    $("downloadLinks").innerHTML = "";

    (g.download_links || []).forEach(addLinkRow);

    clearCoverSelection();
    setPreview(g.cover_url || null);

    $("formHeading").textContent = "Edit Game";

    showMessage("");

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  async function remove(id) {
    const g = rows.find(x => String(x.id) === String(id));

    if (!g) return;

    if (!confirm(
      "Hapus game ini beserta tautan download dan cover-nya?"
    )) return;

    const { error } = await db
      .from("games")
      .delete()
      .eq("id", id);

    if (error) {
      alert(error.message);
      return;
    }

    if (g.cover_url) {
      try {
        await deleteCover(g.cover_url);
      } catch (err) {
        alert(
          "Game berhasil dihapus, tetapi cover gagal dihapus: " +
          err.message
        );
      }
    }

    await load();
  }

  // Preview gambar yang dipilih dari HP.
  $("coverFile").addEventListener("change", e => {
    const file = e.target.files[0];

    if (!file) return;

    const error = validateCover(file);

    if (error) {
      clearCoverSelection();
      setPreview(null);
      showMessage(error);
      return;
    }

    selectedCover = file;

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    previewUrl = URL.createObjectURL(file);

    $("coverPreview").src = previewUrl;
    $("coverPreview").classList.add("visible");

    showMessage("Gambar siap diunggah.");
  });

  $("gameForm").addEventListener("submit", save);

  $("addLinkBtn").addEventListener("click", () =>
    addLinkRow()
  );

  $("resetFormBtn").addEventListener("click", resetForm);

  $("adminSearch").addEventListener("input", renderRows);

  $("adminGameRows").addEventListener("click", e => {
    const editBtn = e.target.closest("[data-edit]");
    const delBtn = e.target.closest("[data-delete]");

    if (editBtn) edit(editBtn.dataset.edit);

    if (delBtn) remove(delBtn.dataset.delete);
  });

  $("logoutBtn").addEventListener("click", async () => {
    await db.auth.signOut();
    location.href = "login.html";
  });

  (async () => {
    if (await guard()) await load();
  })();

})();
    
