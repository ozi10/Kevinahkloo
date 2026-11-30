import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function loadConfig(env = process.env) {
  const isProd = env.NODE_ENV === "production";
  const cfg = {
    isProd,
    port: Number(env.PORT) || 3000,
    publicDir: path.join(root, "public"),
    dataDir: env.DATA_DIR ? path.resolve(env.DATA_DIR) : path.join(root, "data"),
    siteUrl: (env.SITE_URL || "").replace(/\/$/, ""),
    // Number of reverse-proxy hops in front of the app (needed for correct client IPs / rate limiting).
    trustProxy: env.TRUST_PROXY ? Number(env.TRUST_PROXY) : false,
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
    },
    adminToken: env.ADMIN_TOKEN || "",
    currency: "₹",
    shipping: Number(env.SHIPPING) || 0,
    rateLimit: { enabled: env.RATE_LIMIT !== "off" },
  };

  const problems = [];
  if (isProd) {
    if (!cfg.upiId || cfg.upiId === "yourname@bank") problems.push("UPI_ID must be set to your real UPI ID");
    if (cfg.adminToken && cfg.adminToken.length < 24) problems.push("ADMIN_TOKEN must be at least 24 characters");
  } else if (!cfg.upiId) {
    cfg.upiId = "yourname@bank";
  }
  if (problems.length) throw new Error("Invalid configuration:\n - " + problems.join("\n - "));
  return cfg;
}
