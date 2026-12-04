import { loadConfig } from "./config.js";
import { createOrderStore } from "./orders.js";
import { createSupabaseStore } from "./supabase-store.js";
import { createMailer } from "./mailer.js";
import { createWhatsApp } from "./whatsapp.js";
import { createApp } from "./app.js";
import { hashPassword } from "./auth.js";

export const log = (level, msg, extra = {}) =>
  console[level === "error" ? "error" : "log"](JSON.stringify({ t: new Date().toISOString(), level, msg, ...extra }));

/** Builds the app with Supabase storage when configured, local files otherwise (dev). */
export async function build(env = process.env) {
  const cfg = loadConfig(env);
  for (const msg of cfg.adminProblems) log("error", "admin sign-in is DISABLED: " + msg);
  for (const msg of cfg.adminWarnings) log("warn", "admin settings: " + msg);
  for (const u of cfg.admin.users) if (!u.hash) { u.hash = await hashPassword(u.plain); u.plain = ""; } // plain password is kept in memory only until it is hashed
  let store;
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) store = createSupabaseStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  else if (cfg.isProd) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production");
  else { log("warn", "Supabase not configured: using local file storage"); store = createOrderStore(cfg.dataDir); }
  await store.init();
  return { cfg, app: createApp({ cfg, store, mailer: createMailer(cfg, log), whatsapp: createWhatsApp(cfg, log), log }) };
}
