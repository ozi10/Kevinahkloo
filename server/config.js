import path from "node:path";
import { isHash, fingerprint, plainFingerprint, MIN_PASSWORD } from "./auth.js";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseAdmins(env) {
  const raw = [];
  if (env.ADMIN_EMAIL) raw.push({ email: env.ADMIN_EMAIL, hash: env.ADMIN_PASSWORD_HASH, password: env.ADMIN_PASSWORD });
  if (env.ADMIN_USERS) {
    try { for (const u of JSON.parse(env.ADMIN_USERS)) raw.push(u); }
    catch { raw.push({ email: "ADMIN_USERS is not valid JSON" }); }
  }
  return raw.map((u) => ({ email: String(u.email || "").trim().toLowerCase(), hash: String(u.hash || "").trim(), plain: typeof u.password === "string" ? u.password : "" }));
}

export function loadConfig(env = process.env) {
  const isProd = env.NODE_ENV === "production";
  const cfg = {
    isProd,
    port: Number(env.PORT) || 3000,
    publicDir: path.join(root, "public"),
    dataDir: env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(root, "data"),
    siteUrl: (env.SITE_URL || "").replace(/\/$/, ""),
    // Number of reverse-proxy hops in front of the app (needed for correct client IPs / rate limiting).
    // On Vercel the platform sets the real client IP in X-Forwarded-For (one hop). Without this every visitor would share the proxy's IP
    // and therefore one rate-limit bucket (customers blocked together; the admin login lockable by anyone).
    trustProxy: env.TRUST_PROXY ? Number(env.TRUST_PROXY) : env.VERCEL ? 1 : false,
    // Umami Cloud website id (public, not a secret). Different ids per environment keep dev visits out of the real numbers.
    umamiWebsiteId: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.UMAMI_WEBSITE_ID || "") ? env.UMAMI_WEBSITE_ID : "",
    upiId: env.UPI_ID || "",
    payeeName: env.PAYEE_NAME || "Kesvina Hakloo",
    orderEmail: env.ORDER_EMAIL || "tameem@kesvinahakloo.com",
    smtpUrl: env.SMTP_URL || "",
    mailFrom: env.MAIL_FROM || "",
    // WhatsApp Business Cloud API (optional). Needs an approved message template, see README/.env.example.
    whatsapp: {
      token: env.WHATSAPP_TOKEN || "",
      phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || "",
      template: env.WHATSAPP_TEMPLATE || "order_confirmation",
      lang: env.WHATSAPP_LANG || "en",
      // Optional templates for status messages. Without one, that WhatsApp message is skipped (email still goes).
      confirmedTemplate: env.WHATSAPP_TEMPLATE_CONFIRMED || "",   // {{1}} name, {{2}} order id
      shippedTemplate: env.WHATSAPP_TEMPLATE_SHIPPED || "",       // {{1}} name, {{2}} order id, {{3}} tracking note
    },
    // Owner admin sign-in (email + password). Several owners: ADMIN_USERS='[{"email":"a@b.co","hash":"scrypt$..."}]'
    admin: {
      users: parseAdmins(env),
      sessionSecret: env.SESSION_SECRET || "",
      sessionMs: (Number(env.ADMIN_SESSION_HOURS) || 12) * 3600_000,
    },
    currency: "₹",
    shipping: Number(env.SHIPPING) || 0,
    rateLimit: { enabled: env.RATE_LIMIT !== "off" },
  };

  // A mistake in the admin settings must never take the shop down: it only switches the admin page off,
  // and the reason is logged at startup (and kept in cfg.adminProblems).
  cfg.adminProblems = [];
  cfg.adminProblemCodes = []; // short codes only (never values): shown on /healthz so a misconfiguration can be diagnosed without logs
  cfg.adminWarnings = [];
  const secret = cfg.admin.sessionSecret;
  if (!cfg.admin.users.length) cfg.adminProblemCodes.push("ADMIN_EMAIL_not_set");
  if (cfg.admin.users.length && secret.length < 32) { cfg.adminProblems.push("SESSION_SECRET (32+ random characters) is required when admin sign-in is configured"); cfg.adminProblemCodes.push("SESSION_SECRET_missing_or_under_32_characters"); }
  for (const u of cfg.admin.users) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email)) { cfg.adminProblems.push(`admin email "${u.email}" is not a valid email`); cfg.adminProblemCodes.push("ADMIN_EMAIL_is_not_a_valid_email"); continue; }
    if (u.hash) {
      if (!isHash(u.hash)) { cfg.adminProblems.push(`the password hash for ${u.email} is not valid: create it with  node scripts/admin-password.mjs  (or use ADMIN_PASSWORD for a plain password)`); cfg.adminProblemCodes.push("ADMIN_PASSWORD_HASH_is_not_a_valid_hash"); }
      else if (u.plain) cfg.adminWarnings.push(`${u.email}: ADMIN_PASSWORD is ignored because a password hash is also set`);
      u.fp = fingerprint(u.hash); u.plain = "";
    } else if (u.plain) {
      if (u.plain.length < MIN_PASSWORD) { cfg.adminProblems.push(`the admin password for ${u.email} must be at least ${MIN_PASSWORD} characters`); cfg.adminProblemCodes.push("ADMIN_PASSWORD_under_12_characters"); }
      else if (u.plain.length > 200) { cfg.adminProblems.push(`the admin password for ${u.email} is longer than 200 characters`); cfg.adminProblemCodes.push("ADMIN_PASSWORD_over_200_characters"); }
      else if (secret.length >= 32) u.fp = plainFingerprint(u.plain, secret); // its hash is made at startup (server/create.js)
    } else { cfg.adminProblems.push(`no password is set for ${u.email}: set ADMIN_PASSWORD (or ADMIN_PASSWORD_HASH)`); cfg.adminProblemCodes.push("ADMIN_PASSWORD_not_set"); }
  }
  if (cfg.adminProblems.length) cfg.admin.users = [];
  cfg.adminEnabled = cfg.admin.users.length > 0;
  const problems = [];
  if (isProd) {
    if (!cfg.upiId || cfg.upiId === "yourname@bank") problems.push("UPI_ID must be set to your real UPI ID");
  } else if (!cfg.upiId) {
    cfg.upiId = "yourname@bank";
  }
  if (problems.length) throw new Error("Invalid configuration:\n - " + problems.join("\n - "));
  return cfg;
}
