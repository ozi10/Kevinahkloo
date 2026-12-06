import express from "express";
import helmet from "helmet";
import compression from "compression";
import rateLimit from "express-rate-limit";
import QRCode from "qrcode";
import crypto from "node:crypto";
import path from "node:path";

import { PRODUCTS, byId } from "./catalog.js";
import { parseOrder, parseUtr } from "./validate.js";
import { isOrderId } from "./orders.js";
import { verifyPassword, dummyVerify, signSession, readSession, readCookie } from "./auth.js";
import { notifyPaymentSubmitted, notifyStatusChange } from "./notify.js";

const fmtINR = (n) => "₹" + n.toLocaleString("en-IN");

export function createApp({ cfg, store, mailer, whatsapp = { enabled: false, async send() {} }, log }) {
  const app = express();
  app.disable("x-powered-by");
  if (cfg.trustProxy !== false) app.set("trust proxy", cfg.trustProxy);

  // Request logging (one JSON line per request, skipping health checks).
  app.use((req, res, next) => {
    const start = process.hrtime.bigint();
    res.on("finish", () => {
      if (req.path === "/healthz") return;
      log("info", "request", {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        ms: Number((process.hrtime.bigint() - BigInt(start)) / 1000000n),
        ip: req.ip,
      });
    });
    next();
  });

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "script-src": ["'self'", "https://cloud.umami.is"],
          "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          "font-src": ["'self'", "https://fonts.gstatic.com"],
          "img-src": ["'self'", "data:"],
          "connect-src": ["'self'", "https://gateway.umami.is", "https://api-gateway.umami.is"],
          "form-action": ["'self'"],
          "frame-ancestors": ["'none'"],
          "upgrade-insecure-requests": cfg.isProd ? [] : null,
        },
      },
      strictTransportSecurity: cfg.isProd ? undefined : false,
    })
  );
  app.use(compression());
  app.use((req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/admin")) res.set("X-Robots-Tag", "noindex, nofollow");
    next();
  });

  // Product availability (sold out / available), cached for a few seconds and cleared whenever the owner changes it.
  let availCache = { at: 0, v: null };
  async function availability(force = false) {
    const now = Date.now();
    if (!force && availCache.v && now - availCache.at < 5000) return availCache.v;
    // Never let a slow database hold up the shop: after 1.5 s use the last known answer (or "everything available").
    // Worst case a product the owner just marked sold out stays orderable for a few seconds.
    let timer;
    const slow = new Promise((r) => { timer = setTimeout(() => r(null), 1500); });
    let v = await Promise.race([
      store.getAvailability().catch((e) => {
        log("warn", "availability unavailable, treating every product as available", { err: e.message });
        return { map: {}, ready: false };
      }),
      slow,
    ]);
    clearTimeout(timer);
    if (!v) {
      log("warn", "availability lookup slow, using the last known answer");
      v = availCache.v || { map: {}, ready: false };
    }
    availCache = { at: now, v };
    return v;
  }

  // ---------- Health ----------
  app.get("/healthz", async (_req, res) => {
    try {
      await store.healthy();
      // Admin status for diagnosing setup: only on/off and short reason codes, never any value.
      res.json({ ok: true, admin: cfg.adminEnabled ? { enabled: true } : { enabled: false, reasons: cfg.adminProblemCodes } });
    } catch (e) {
      log("error", "health check failed", { err: e.message });
      res.status(503).json({ ok: false });
    }
  });

  // ---------- API ----------
  const api = express.Router();
  const limiter = (windowMs, limit) =>
    cfg.rateLimit.enabled
      ? rateLimit({
          windowMs,
          limit,
          standardHeaders: "draft-7",
          legacyHeaders: false,
          skipFailedRequests: true, // rejected/invalid requests (4xx) don't use up a customer's quota
          message: { error: "Too many requests. Please try again shortly." },
        })
      : (_req, _res, next) => next();

  api.use(limiter(60_000, 120));
  api.use(express.json({ limit: "10kb" }));
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  api.get("/config", async (_req, res) => {
    const { map } = await availability();
    // Served from Vercel's edge for a few seconds, so most visits skip the function (and any cold start) entirely.
    res.set("Cache-Control", "public, s-maxage=10, stale-while-revalidate=60");
    res.json({ currency: cfg.currency, shipping: cfg.shipping, umami: cfg.umamiWebsiteId || null, products: PRODUCTS.map((p) => ({ ...p, soldOut: map[p.id] === false })) });
  });

  const orderLimiter = limiter(10 * 60_000, 15);
  api.post("/orders", orderLimiter, async (req, res) => {
    const { items, customer } = parseOrder(req.body);
    const { map: avail } = await availability();
    const gone = items.map(({ id }) => byId.get(id)).filter((p) => avail[p.id] === false);
    if (gone.length)
      return res.status(409).json({
        error: `${gone.map((p) => `${p.name} (${p.size})`).join(", ")} ${gone.length > 1 ? "are" : "is"} sold out. Please remove ${gone.length > 1 ? "them" : "it"} from your cart to continue.`,
        field: "items",
      });
    const lines = items.map(({ id, qty }) => {
      const p = byId.get(id);
      return { id, name: p.name, size: p.size, unitPrice: p.price, qty, amount: p.price * qty };
    });
    const subtotal = lines.reduce((s, l) => s + l.amount, 0);
    const total = subtotal + cfg.shipping;

    const order = await store.create({ items: lines, subtotal, shipping: cfg.shipping, total, customer });
    const upi =
      `upi://pay?pa=${encodeURIComponent(cfg.upiId)}&pn=${encodeURIComponent(cfg.payeeName)}` +
      `&am=${total}&cu=INR&tn=${encodeURIComponent(order.id)}`;
    const qr = await QRCode.toDataURL(upi, { width: 400, margin: 1 });
    log("info", "order created", { id: order.id, total });
    res.status(201).json({ id: order.id, total, upiId: cfg.upiId, upiUri: upi, qr });
  });

  api.post("/orders/:id/paid", limiter(10 * 60_000, 30), async (req, res) => {
    const { id } = req.params;
    if (!isOrderId(id)) return res.status(404).json({ error: "Order not found" });
    const utr = parseUtr(req.body);

    const result = await store.markPaid(id, utr);
    if (!result) return res.status(404).json({ error: "Order not found" });
    const { order, first } = result;

    if (first) {
      log("info", "payment submitted", { id });
      // Awaited: serverless functions freeze once the response is sent. The order is already stored.
      const sent = await notifyPaymentSubmitted({ order, utr, cfg, mailer, whatsapp, log });
      if (Object.values(sent).some(Boolean)) await store.markNotified(id).catch(() => {});
      log("info", "notifications", { id, ...sent });
    }
    res.json({ id: order.id, status: order.status });
  });

  // ---------- Admin (owner only: every route needs ADMIN_TOKEN) ----------
  const FLOW = {
    confirmed: ["awaiting_payment", "payment_submitted"],
    shipped: ["confirmed", "payment_submitted"],
    cancelled: ["awaiting_payment", "payment_submitted", "confirmed"],
  };
  const cleanText = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, max) : "");
  const admin = express.Router();
  const COOKIE = "kh_admin";
  const cookieOpts = { httpOnly: true, secure: cfg.isProd, sameSite: "strict", path: "/api/admin" };
  const noop = (_req, _res, next) => next();

  admin.use((req, res, next) => {
    if (!cfg.adminEnabled) return res.status(404).json({ error: "Not found" });
    next();
  });
  // Defence in depth on top of SameSite=Strict: a state-changing request must come from this same site.
  admin.use((req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const origin = req.get("origin");
    if (origin && new URL(origin).host !== req.get("host")) return res.status(403).json({ error: "Cross-site request refused" });
    const site = req.get("sec-fetch-site");
    if (site && !["same-origin", "none"].includes(site)) return res.status(403).json({ error: "Cross-site request refused" });
    next();
  });

  // Sign in with email + password. A wrong email and a wrong password look and cost the same. Failures are limited per IP.
  admin.post(
    "/login",
    cfg.rateLimit.enabled
      ? rateLimit({ windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true, standardHeaders: "draft-7", legacyHeaders: false, message: { error: "Too many attempts. Try again in a few minutes." } })
      : noop,
    async (req, res) => {
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 254) : "";
      const password = typeof req.body?.password === "string" ? req.body.password.slice(0, 200) : "";
      const user = cfg.admin.users.find((u) => u.email === email);
      const ok = user ? await verifyPassword(password, user.hash) : await dummyVerify(password);
      if (!ok) {
        log("warn", "admin sign-in failed", { ip: req.ip });
        await new Promise((r) => setTimeout(r, cfg.rateLimit.enabled ? 600 : 0)); // slows guessing
        return res.status(401).json({ error: "Wrong email or password" });
      }
      const token = signSession({ e: user.email, f: user.fp, exp: Date.now() + cfg.admin.sessionMs }, cfg.admin.sessionSecret);
      res.cookie(COOKIE, token, { ...cookieOpts, maxAge: cfg.admin.sessionMs });
      log("info", "admin signed in", { email: user.email });
      res.json({ email: user.email });
    }
  );
  admin.post("/logout", (_req, res) => {
    res.clearCookie(COOKIE, cookieOpts);
    res.json({ ok: true });
  });

  // Everything below needs a valid, unexpired session for a current admin whose password has not changed since.
  admin.use((req, res, next) => {
    const d = readSession(readCookie(req, COOKIE), cfg.admin.sessionSecret);
    const user = d && cfg.admin.users.find((u) => u.email === d.e);
    if (!user || user.fp !== d.f) return res.status(401).json({ error: "Please sign in" });
    req.admin = user.email;
    next();
  });
  admin.get("/session", (req, res) => res.json({ email: req.admin }));

  admin.get("/orders", async (_req, res) => res.json({ orders: await store.list(500) }));

  admin.patch("/orders/:id", async (req, res) => {
    const { id } = req.params;
    if (!isOrderId(id)) return res.status(404).json({ error: "Order not found" });
    const status = req.body?.status;
    if (typeof status !== "string" || !Object.hasOwn(FLOW, status)) return res.status(400).json({ error: "Status must be confirmed, shipped or cancelled" });
    // Shipping needs both the courier name and the tracking number; they are stored together in `tracking`.
    const courier = status === "shipped" ? cleanText(req.body?.courier, 80) : "";
    const trackNo = status === "shipped" ? cleanText(req.body?.tracking, 100) : "";
    if (status === "shipped" && courier.length < 2)
      return res.status(400).json({ error: "Enter the courier name before marking this order shipped.", field: "courier" });
    if (status === "shipped" && trackNo.length < 3)
      return res.status(400).json({ error: "Enter the tracking number before marking this order shipped.", field: "tracking" });
    const tracking = status === "shipped" ? `${courier}, tracking no. ${trackNo}` : "";
    const notify = req.body?.notify !== false;
    const order = await store.setStatus(id, status, { from: FLOW[status], extra: tracking ? { tracking } : {} });
    if (!order) {
      const cur = await store.get(id);
      if (!cur) return res.status(404).json({ error: "Order not found" });
      return res.status(409).json({ error: `This order is ${cur.status.replace("_", " ")} and can't be changed to ${status}.`, status: cur.status });
    }
    log("info", "order status changed", { id, status });
    const notified = notify ? await notifyStatusChange({ order, status, tracking, cfg, mailer, whatsapp, log }) : {};
    res.json({ order, notified, notifyAttempted: notify });
  });

  admin.get("/products", async (_req, res) => {
    const a = await availability(true);
    res.json({ ready: a.ready, products: PRODUCTS.map((p) => ({ id: p.id, name: p.name, size: p.size, price: p.price, img: p.img, available: a.map[p.id] !== false })) });
  });

  admin.patch("/products/:id", async (req, res) => {
    const p = byId.get(req.params.id);
    if (!p) return res.status(404).json({ error: "Product not found" });
    if (typeof req.body?.available !== "boolean") return res.status(400).json({ error: "available must be true or false" });
    try {
      await store.setAvailable(p.id, req.body.available);
    } catch (e) {
      return res.status(503).json({ error: e.message });
    }
    availCache = { at: 0, v: null };
    log("info", "product availability changed", { id: p.id, available: req.body.available });
    res.json({ id: p.id, available: req.body.available });
  });
  api.use("/admin", admin);

  api.use((_req, res) => res.status(404).json({ error: "Not found" }));
  app.use("/api", api);

  // ---------- SEO ----------
  app.get("/robots.txt", (_req, res) => {
    res.type("text/plain").send(
      `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n` + (cfg.siteUrl ? `Sitemap: ${cfg.siteUrl}/sitemap.xml\n` : "")
    );
  });
  app.get("/sitemap.xml", (_req, res) => {
    if (!cfg.siteUrl) return res.status(404).end();
    res.type("application/xml").send(
      `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
        ["/", "/shop.html"].map((p) => `<url><loc>${cfg.siteUrl}${p}</loc></url>`).join("") +
        `</urlset>`
    );
  });

  // ---------- Static site ----------
  app.use(
    express.static(cfg.publicDir, {
      extensions: ["html"],
      index: "index.html",
      dotfiles: "ignore",
      setHeaders(res, file) {
        if (file.endsWith(".html")) res.set("Cache-Control", "no-cache");
        else if (/\.(jpe?g|png|webp|avif|svg|ico|woff2?)$/i.test(file)) res.set("Cache-Control", "public, max-age=604800");
        else res.set("Cache-Control", "no-cache"); // CSS/JS: always revalidate (cheap 304 via ETag) so updates show immediately
      },
    })
  );

  app.use((_req, res) => res.status(404).sendFile(path.join(cfg.publicDir, "404.html")));

  // ---------- Errors ----------
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) log("error", "unhandled error", { path: req.path, err: err.stack || String(err) });
    if (!req.path.startsWith("/api/")) return res.status(status).type("text/plain").send(status >= 500 ? "Something went wrong" : err.message);
    res.status(status).json({
      error: status >= 500 ? "Something went wrong. Please try again." : err.type === "entity.parse.failed" ? "Invalid request" : err.message,
      ...(err.field ? { field: err.field } : {}),
    });
  });

  return app;
}
