
window.PLAYVAULT_CONFIG = {
  SUPABASE_URL: "https://brviisjokylvhbrqztyw.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_N3IOLFZKweZZZtintgUePg_gPbEREsy"
};

window.pvSupabase = null;

if (
  window.supabase &&
  typeof window.supabase.createClient === "function" &&
  window.PLAYVAULT_CONFIG.SUPABASE_URL &&
  window.PLAYVAULT_CONFIG.SUPABASE_ANON_KEY
) {
  window.pvSupabase = window.supabase.createClient(
    window.PLAYVAULT_CONFIG.SUPABASE_URL,
    window.PLAYVAULT_CONFIG.SUPABASE_ANON_KEY
  );

  console.log("PlayVault: Supabase berhasil terhubung!");
} else {
  console.error(
    "PlayVault: Supabase belum siap atau konfigurasi belum lengkap."
  );
}
