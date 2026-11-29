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

const fmtINR = (n) => "₹" + n.toLocaleString("en-IN");

export function createApp({ cfg, store, mailer, log }) {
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
          "script-src": ["'self'"],
          "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          "font-src": ["'self'", "https://fonts.gstatic.com"],
          "img-src": ["'self'", "data:"],
          "connect-src": ["'self'"],
          "form-action": ["'self'"],
          "frame-ancestors": ["'none'"],
          "upgrade-insecure-requests": cfg.isProd ? [] : null,
        },
      },
      strictTransportSecurity: cfg.isProd ? undefined : false,
    })
  );
  app.use(compression());

  // ---------- Health ----------
  app.get("/healthz", async (_req, res) => {
    try {
      await store.healthy();
      res.json({ ok: true });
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

  api.get("/config", (_req, res) => {
    res.set("Cache-Control", "public, max-age=60");
    res.json({ currency: cfg.currency, shipping: cfg.shipping, products: PRODUCTS });
  });

  const orderLimiter = limiter(10 * 60_000, 15);
  api.post("/orders", orderLimiter, async (req, res) => {
    const { items, customer } = parseOrder(req.body);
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
      const text = [
        `Order ${order.id} — payment reference (UTR): ${utr}`,
        "",
        ...order.items.map((l) => `${l.qty} x ${l.name} (${l.size}) - ${fmtINR(l.amount)}`),
        `Shipping: ${fmtINR(order.shipping)}`,
        `Total: ${fmtINR(order.total)}`,
        "",
        `Name: ${order.customer.name}`,
        `Phone: ${order.customer.phone}`,
        `Email: ${order.customer.email || "-"}`,
        `Address: ${order.customer.address}`,
      ].join("\n");
      // Awaited (serverless functions freeze after responding). The order is already stored,
      // so an email failure is logged but never fails the customer's request.
      try {
        await mailer.send({ subject: `New order ${order.id} (${fmtINR(order.total)})`, text, replyTo: order.customer.email || undefined });
        await store.markNotified(id);
      } catch (e) {
        log("error", "order email failed", { id, err: e.message });
      }
    }
    res.json({ id: order.id, status: order.status });
  });

  // Owner-only listing, enabled only when ADMIN_TOKEN is configured.
  api.get("/admin/orders", async (req, res) => {
    const given = Buffer.from((req.get("authorization") || "").replace(/^Bearer /i, ""));
    const want = Buffer.from(cfg.adminToken);
    const ok = cfg.adminToken && given.length === want.length && crypto.timingSafeEqual(given, want);
    if (!ok) return res.status(cfg.adminToken ? 401 : 404).json({ error: "Not found" });
    res.json({ orders: await store.list() });
  });

  api.use((_req, res) => res.status(404).json({ error: "Not found" }));
  app.use("/api", api);

  // ---------- SEO ----------
  app.get("/robots.txt", (_req, res) => {
    res.type("text/plain").send(
      `User-agent: *\nAllow: /\nDisallow: /api/\n` + (cfg.siteUrl ? `Sitemap: ${cfg.siteUrl}/sitemap.xml\n` : "")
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
