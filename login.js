(() => {
  const form = document.getElementById("loginForm"), msg = document.getElementById("loginMessage"), client = window.pvSupabase;
  form.addEventListener("submit", async e => {
    e.preventDefault(); msg.textContent = "";
    if (!client) { msg.textContent = "Konfigurasi Supabase belum diisi."; return; }
    const button = form.querySelector("button"); button.disabled = true; button.textContent = "Memeriksa…";
    const { error } = await client.auth.signInWithPassword({ email: document.getElementById("email").value.trim(), password: document.getElementById("password").value });
    if (error) { msg.textContent = error.message; button.disabled = false; button.textContent = "Masuk"; return; }
    const { data: { user } } = await client.auth.getUser();
    const { data: admin, error: adminError } = await client.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
    if (adminError || !admin) { await client.auth.signOut(); msg.textContent = "Akun berhasil dikenali, tetapi belum memiliki hak admin."; button.disabled = false; button.textContent = "Masuk"; return; }
    location.href = "dashboard.html";
  });
})();