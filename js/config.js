// Isi dengan Project URL dan anon/public key dari Supabase Dashboard > Project Settings > API.
// Aman untuk frontend hanya jika RLS sudah aktif dan policy SQL pada schema.sql diterapkan.
// JANGAN PERNAH menaruh service_role key di file ini.
window.PLAYVAULT_CONFIG = {
  SUPABASE_URL: "https://brviisjokylvhbrqztyw.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_N3IOLFZKweZZZtintgUePg_gPbEREsy"
};
window.pvSupabase = null;
if (window.supabase && window.PLAYVAULT_CONFIG.SUPABASE_URL.startsWith("https://") &&
    !window.PLAYVAULT_CONFIG.SUPABASE_URL.includes("https://brviisjokylvhbrqztyw.supabase.co") &&
    !window.PLAYVAULT_CONFIG.SUPABASE_ANON_KEY.includes("sb_publishable_N3IOLFZKweZZZtintgUePg_gPbEREsy")) {
  window.pvSupabase = window.supabase.createClient(
    window.PLAYVAULT_CONFIG.SUPABASE_URL,
    window.PLAYVAULT_CONFIG.SUPABASE_ANON_KEY,
    { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
  );
}
