
(() => {
  const form = document.getElementById("loginForm");
  const msg = document.getElementById("loginMessage");

  if (!form || !msg) {
    console.error("Elemen login tidak ditemukan.");
    return;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    msg.textContent = "";

    const client = window.pvSupabase;

    if (!client) {
      msg.textContent = "Supabase belum terhubung. Periksa config.js.";
      console.error("pvSupabase bernilai null.");
      return;
    }

    const button = form.querySelector("button");
    button.disabled = true;
    button.textContent = "Memeriksa...";

    try {
      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;

      const { data, error } =
        await client.auth.signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      const user = data.user;

      const { data: admin, error: adminError } =
        await client
          .from("admin_users")
          .select("user_id")
          .eq("user_id", user.id)
          .maybeSingle();

      if (adminError) throw adminError;

      if (!admin) {
        await client.auth.signOut();
        throw new Error("Akun ini belum memiliki hak admin.");
      }

      window.location.href = "dashboard.html";

    } catch (error) {
      msg.textContent = error.message;
      console.error("Login error:", error);

      button.disabled = false;
      button.textContent = "Masuk";
    }
  });
})();
