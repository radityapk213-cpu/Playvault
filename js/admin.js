(() => {
  const $ = id => document.getElementById(id), db = window.pvSupabase;
  let rows = [], editingLinks = [];
  const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  function addLinkRow(link={}) {
    const wrap=document.createElement("div"); wrap.className="link-row";
    wrap.innerHTML=`<select class="link-type"><option value="direct">Direct</option><option value="external">External</option></select><input class="link-label" placeholder="Nama server / sumber" maxlength="80" value="${esc(link.label||"")}"><input class="link-url" type="url" placeholder="https://..." value="${esc(link.url||"")}"><button type="button" aria-label="Hapus tautan">Hapus</button>`;
    wrap.querySelector(".link-type").value=link.link_type||"direct";
    wrap.querySelector("button").onclick=()=>wrap.remove();
    $("downloadLinks").appendChild(wrap);
  }
  function resetForm() { $("gameForm").reset(); $("gameId").value=""; $("downloadLinks").innerHTML=""; $("formHeading").textContent="Tambah Game"; $("isPublished").checked=true; }
  function getLinks() {
    return [...$("downloadLinks").querySelectorAll(".link-row")].map(r=>({link_type:r.querySelector(".link-type").value,label:r.querySelector(".link-label").value.trim(),url:r.querySelector(".link-url").value.trim()})).filter(x=>x.label && x.url);
  }
  async function guard() {
    if (!db) { alert("Isi konfigurasi Supabase terlebih dahulu."); location.href="login.html"; return false; }
    const {data:{user}}=await db.auth.getUser();
    if (!user) { location.href="login.html"; return false; }
    const {data:admin}=await db.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
    if (!admin) { await db.auth.signOut(); location.href="login.html"; return false; }
    $("adminEmail").textContent=user.email; return true;
  }
  async function load() {
    const {data,error}=await db.from("games").select("*,download_links(*)").order("created_at",{ascending:false});
    if(error){$("adminGameRows").innerHTML=`<tr><td colspan="5">${esc(error.message)}</td></tr>`;return;}
    rows=data||[]; $("totalGames").textContent=rows.length; $("publishedGames").textContent=rows.filter(x=>x.is_published).length;
    $("totalDownloads").textContent=rows.reduce((n,x)=>n+(x.download_count||0),0).toLocaleString("id-ID");
    renderRows();
  }
  function renderRows() {
    const q=$("adminSearch").value.toLowerCase();
    const list=rows.filter(g=>g.title.toLowerCase().includes(q));
    $("adminGameRows").innerHTML=list.length?list.map(g=>`<tr><td><b>${esc(g.title)}</b><br><span class="muted">${esc(g.slug)}</span></td><td>${esc(g.platform)}</td><td>${g.is_published?"Publik":"Draft"}</td><td>${g.download_count||0}</td><td><div class="table-actions"><button data-edit="${g.id}">Edit</button><button class="delete" data-delete="${g.id}">Hapus</button></div></td></tr>`).join(""):`<tr><td colspan="5">Belum ada game.</td></tr>`;
  }
  async function save(e) {
    e.preventDefault(); const message=$("formMessage"); message.textContent="";
    const slug=$("slug").value.trim().toLowerCase().replace(/[^a-z0-9-]+/g,"-").replace(/^-|-$/g,"");
    const payload={title:$("title").value.trim(),slug,platform:$("platform").value,genre:$("genre").value.trim()||null,year:$("year").value?Number($("year").value):null,rating:$("rating").value?Number($("rating").value):0,file_size:$("fileSize").value.trim()||null,file_format:$("fileFormat").value.trim()||null,cover_url:$("coverUrl").value.trim()||null,description:$("description").value.trim()||null,instructions:$("instructions").value.trim()||null,is_published:$("isPublished").checked,is_featured:$("isFeatured").checked};
    const links=getLinks(); if(!payload.title||!slug||!payload.platform){message.textContent="Lengkapi nama, slug, dan platform.";return;}
    if(links.some(l=>!/^https:\/\//i.test(l.url))){message.textContent="Gunakan URL HTTPS untuk setiap tautan.";return;}
    $("saveGameBtn").disabled=true; $("saveGameBtn").textContent="Menyimpan…";
    try {
      const id=$("gameId").value; let gameId=id;
      if(id){const {error}=await db.from("games").update(payload).eq("id",id);if(error)throw error;}
      else {const {data,error}=await db.from("games").insert(payload).select("id").single();if(error)throw error;gameId=data.id;}
      const {error:delError}=await db.from("download_links").delete().eq("game_id",gameId);if(delError)throw delError;
      
if(links.length){
  const {error:insError}=await db
    .from("download_links")
    .insert(links.map(l=>({...l,game_id:gameId})));

  if(insError) throw insError;
}

// Kirim notifikasi hanya saat game baru ditambahkan dan dipublikasikan.
let telegramNotice = "";

if(!id && payload.is_published){
  const {data:telegramData,error:telegramError} =
    await db.functions.invoke("telegram-new-game", {
      body: { gameId }
    });

  if(telegramError){
    telegramNotice = " Game tersimpan, tetapi notifikasi Telegram gagal: " + telegramError.message;
  } else if(!telegramData?.success){
    telegramNotice = " Game tersimpan, tetapi Telegram belum berhasil mengirim pesan.";
  } else {
    telegramNotice = " Notifikasi Telegram berhasil dikirim!";
  }
}

message.textContent = "Game berhasil disimpan." + telegramNotice;
resetForm();
await load();
      
    } catch(err){message.textContent="Gagal menyimpan: "+err.message;}
    finally{$("saveGameBtn").disabled=false;$("saveGameBtn").textContent="Simpan Game";}
  }
  function edit(id) {
    const g=rows.find(x=>String(x.id)===String(id)); if(!g)return;
    $("gameId").value=g.id; $("title").value=g.title; $("slug").value=g.slug; $("platform").value=g.platform; $("genre").value=g.genre||""; $("year").value=g.year||""; $("rating").value=g.rating||0; $("fileSize").value=g.file_size||""; $("fileFormat").value=g.file_format||""; $("coverUrl").value=g.cover_url||""; $("description").value=g.description||""; $("instructions").value=g.instructions||""; $("isPublished").checked=g.is_published; $("isFeatured").checked=g.is_featured; $("downloadLinks").innerHTML=""; (g.download_links||[]).forEach(addLinkRow); $("formHeading").textContent="Edit Game"; window.scrollTo({top:0,behavior:"smooth"});
  }
  async function remove(id) {
    if(!confirm("Hapus game ini beserta tautan download-nya?"))return;
    const {error}=await db.from("games").delete().eq("id",id); if(error)alert(error.message); else await load();
  }
  $("gameForm").addEventListener("submit",save); $("addLinkBtn").addEventListener("click",()=>addLinkRow()); $("resetFormBtn").addEventListener("click",resetForm); $("adminSearch").addEventListener("input",renderRows);
  $("adminGameRows").addEventListener("click",e=>{const editBtn=e.target.closest("[data-edit]"),delBtn=e.target.closest("[data-delete]");if(editBtn)edit(editBtn.dataset.edit);if(delBtn)remove(delBtn.dataset.delete);});
  $("logoutBtn").addEventListener("click",async()=>{await db.auth.signOut();location.href="login.html";});
  (async()=>{if(await guard())await load();})();
})();
