import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { loadConfig } from "../server/config.js";
import { createOrderStore } from "../server/orders.js";
import { createApp } from "../server/app.js";
import { build } from "../server/create.js";
import { hashPassword, verifyPassword, signSession, readSession, fingerprint } from "../server/auth.js";

let server, base, dir, PW_HASH;
const PASSWORD = "correct horse battery staple";
const sent = [];
const wa = [];
const PID = "bright-sun";

before(async () => {
  PW_HASH = await hashPassword(PASSWORD);
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "kh-test-"));
  const cfg = loadConfig({ DATA_DIR: dir, UPI_ID: "shop@bank", ADMIN_EMAIL: "Owner@Shop.test", ADMIN_PASSWORD_HASH: PW_HASH, SESSION_SECRET: "s".repeat(40), ORDER_EMAIL: "orders@shop.test", SHIPPING: "50", RATE_LIMIT: "off", WHATSAPP_TEMPLATE_CONFIRMED: "order_confirmed", WHATSAPP_TEMPLATE_SHIPPED: "order_shipped" });
  const store = createOrderStore(dir);
  await store.init();
  const app = createApp({ cfg, store, mailer: { async send(m) { sent.push(m); } }, whatsapp: { async send(m) { wa.push(m); } }, log: () => {} });
  await new Promise((r) => (server = app.listen(0, r)));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  await fs.rm(dir, { recursive: true, force: true });
});

const post = (p, body) => fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const customer = { name: "Asha Rao", phone: "+91 98765 43210", email: "a@b.co", address: "12 MG Road, Bengaluru 560001" };

test("serves pages with security headers and a 404", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-security-policy"), /script-src 'self'/);
  assert.equal(r.headers.get("x-powered-by"), null);
  assert.equal((await fetch(base + "/shop")).status, 200);
  assert.equal((await fetch(base + "/nope")).status, 404);
  assert.equal((await fetch(base + "/../package.json")).status, 404);
  assert.equal((await fetch(base + "/healthz")).status, 200);
});

test("order total is computed server-side; client prices are ignored", async () => {
  const r = await post("/api/orders", { items: [{ id: "kes-yeast-nats", qty: 2, price: 1 }, { id: "bright-sun", qty: 1 }], customer });
  assert.equal(r.status, 201);
  const o = await r.json();
  assert.equal(o.total, 750 * 2 + 650 + 50);
  assert.match(o.id, /^KH-[A-Z2-7]{10}$/);
  assert.match(o.qr, /^data:image\/png/);
  assert.match(o.upiUri, /am=2200/);
});

test("rejects bad input", async () => {
  for (const body of [
    { items: [], customer },
    { items: [{ id: "bogus", qty: 1 }], customer },
    { items: [{ id: "bright-sun", qty: -1 }], customer },
    { items: [{ id: "bright-sun", qty: 1.5 }], customer },
    { items: [{ id: "bright-sun", qty: 999 }], customer },
    { items: [{ id: "bright-sun", qty: 1 }], customer: { ...customer, phone: "abc" } },
    { items: [{ id: "bright-sun", qty: 1 }], customer: { ...customer, address: "short" } },
    null,
  ]) assert.equal((await post("/api/orders", body)).status, 400, JSON.stringify(body));
  const bad = await fetch(base + "/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{not json" });
  assert.equal(bad.status, 400);
  const huge = await post("/api/orders", { items: [{ id: "bright-sun", qty: 1 }], customer: { ...customer, address: "x".repeat(20000) } });
  assert.equal(huge.status, 413);
});

test("payment confirmation notifies owner + customer by email and customer on WhatsApp, once", async () => {
  const o = await (await post("/api/orders", { items: [{ id: PID, qty: 1 }], customer })).json();
  assert.equal((await post(`/api/orders/${o.id}/paid`, { utr: "" })).status, 400);
  assert.equal((await post(`/api/orders/KH-AAAAAAAAAA/paid`, { utr: "123456789012" })).status, 404);
  assert.equal((await post(`/api/orders/..%2F..%2Fetc/paid`, { utr: "123456789012" })).status, 404);
  const e0 = sent.length, w0 = wa.length;
  assert.equal((await post(`/api/orders/${o.id}/paid`, { utr: "123456789012" })).status, 200);
  await post(`/api/orders/${o.id}/paid`, { utr: "999999999999" }); // duplicate: must not re-notify
  assert.equal(sent.length, e0 + 2);
  const owner = sent.slice(e0).find((m) => m.to === "orders@shop.test");
  const cust = sent.slice(e0).find((m) => m.to === customer.email);
  assert.ok(owner && /123456789012/.test(owner.text), "owner email");
  assert.ok(cust && cust.text.includes(o.id) && cust.text.includes("Asha Rao"), "customer email");
  assert.equal(wa.length, w0 + 1);
  assert.equal(wa.at(-1).to, "919876543210");
  assert.equal(wa.at(-1).orderId, o.id);
});

test("switched-off channels are skipped and never recorded as notified", async () => {
  const { notifyPaymentSubmitted } = await import("../server/notify.js");
  const order = { id: "KH-TESTTESTTE", items: [{ qty: 1, name: "X", size: "200g", amount: 1 }], shipping: 0, total: 1,
    customer: { name: "A B", phone: "9876543210", phoneIntl: "919876543210", email: "a@b.co", address: "1 Test Road Bengaluru" } };
  const logs = [];
  const sent = await notifyPaymentSubmitted({ order, utr: "123456789012", cfg: { orderEmail: "o@x.co" },
    mailer: { enabled: false, async send() { throw new Error("must not be called"); } },
    whatsapp: { enabled: false, async send() { throw new Error("must not be called"); } }, log: (...a) => logs.push(a) });
  assert.deepEqual(sent, {});
  assert.equal(logs.filter((l) => l[0] === "warn").length, 2);
});

test("customer email is required and phone is normalised for WhatsApp", async () => {
  const { email, ...noEmail } = customer;
  assert.equal((await post("/api/orders", { items: [{ id: PID, qty: 1 }], customer: noEmail })).status, 400);
  assert.equal((await post("/api/orders", { items: [{ id: PID, qty: 1 }], customer: { ...customer, email: "nope" } })).status, 400);
  const r = await post("/api/orders", { items: [{ id: PID, qty: 1 }], customer: { ...customer, phone: "098765 43210" } });
  assert.equal(r.status, 201);
});

const AUTH = {}; // becomes { Cookie: "kh_admin=..." } after the sign-in test
const loginReq = (email, password, extra = {}) => fetch(base + "/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json", ...extra }, body: JSON.stringify({ email, password }) });

test("admin sign-in uses email + password and a private session cookie", async () => {
  // not signed in
  assert.equal((await fetch(base + "/api/admin/orders")).status, 401);
  assert.equal((await fetch(base + "/api/admin/session")).status, 401);

  // wrong password and unknown email look the same
  const badPw = await loginReq("owner@shop.test", "wrong password here");
  const badEmail = await loginReq("nobody@shop.test", PASSWORD);
  assert.equal(badPw.status, 401);
  assert.equal(badEmail.status, 401);
  assert.equal((await badPw.json()).error, (await badEmail.json()).error);
  assert.equal(badPw.headers.getSetCookie().length, 0, "no cookie on failure");

  // correct credentials (email is case-insensitive)
  const ok = await loginReq("OWNER@shop.test", PASSWORD);
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { email: "owner@shop.test" });
  const setCookie = ok.headers.getSetCookie()[0];
  assert.match(setCookie, /^kh_admin=/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Strict/i);
  assert.match(setCookie, /Path=\/api\/admin/i);
  assert.ok(!setCookie.includes(PASSWORD), "the password is never in the cookie");
  AUTH.Cookie = setCookie.split(";")[0];

  assert.equal((await (await fetch(base + "/api/admin/session", { headers: AUTH })).json()).email, "owner@shop.test");
  const list = await fetch(base + "/api/admin/orders", { headers: AUTH });
  assert.equal(list.status, 200);
  assert.ok((await list.json()).orders.length >= 2);

  // sign out clears the cookie
  const out = await fetch(base + "/api/admin/logout", { method: "POST", headers: AUTH });
  assert.equal(out.status, 200);
  assert.match(out.headers.getSetCookie()[0], /kh_admin=;|Expires=Thu, 01 Jan 1970/i);
});

test("admin sessions: tampered, expired and password-changed sessions are refused; cross-site writes are refused", async () => {
  const good = AUTH.Cookie.split("=").slice(1).join("=");
  const asCookie = (v) => ({ Cookie: "kh_admin=" + v });
  const secret = "s".repeat(40);
  const get = (h) => fetch(base + "/api/admin/session", { headers: h });

  assert.equal((await get(AUTH)).status, 200);
  assert.equal((await get(asCookie(good.slice(0, -2) + "xx"))).status, 401, "tampered signature");
  assert.equal((await get(asCookie("garbage"))).status, 401);
  const exp = signSession({ e: "owner@shop.test", f: fingerprint(PW_HASH), exp: Date.now() - 1000 }, secret);
  assert.equal((await get(asCookie(exp))).status, 401, "expired");
  const stale = signSession({ e: "owner@shop.test", f: fingerprint("a-different-password-hash"), exp: Date.now() + 60000 }, secret);
  assert.equal((await get(asCookie(stale))).status, 401, "password changed since this session was issued");
  const wrongKey = signSession({ e: "owner@shop.test", f: fingerprint(PW_HASH), exp: Date.now() + 60000 }, "k".repeat(40));
  assert.equal((await get(asCookie(wrongKey))).status, 401, "signed with another secret");
  const stranger = signSession({ e: "intruder@x.co", f: fingerprint(PW_HASH), exp: Date.now() + 60000 }, secret);
  assert.equal((await get(asCookie(stranger))).status, 401, "unknown user");

  // a valid session on a request from another site is still refused
  const evil = await fetch(base + "/api/admin/products/bright-sun", { method: "PATCH", headers: { "Content-Type": "application/json", Origin: "https://evil.example", ...AUTH }, body: JSON.stringify({ available: false }) });
  assert.equal(evil.status, 403);
  const xs = await fetch(base + "/api/admin/products/bright-sun", { method: "PATCH", headers: { "Content-Type": "application/json", "Sec-Fetch-Site": "cross-site", ...AUTH }, body: JSON.stringify({ available: false }) });
  assert.equal(xs.status, 403);
  const cfgNow = await (await fetch(base + "/api/config")).json();
  assert.equal(cfgNow.products.find((p) => p.id === "bright-sun").soldOut, false, "the refused request changed nothing");
});

test("password hashing: salted, verifiable, never reversible", async () => {
  const h1 = await hashPassword("a long enough password"), h2 = await hashPassword("a long enough password");
  assert.notEqual(h1, h2, "different salt each time");
  assert.ok(!h1.includes("a long enough password"));
  assert.equal(await verifyPassword("a long enough password", h1), true);
  assert.equal(await verifyPassword("a long enough passwore", h1), false);
  assert.equal(await verifyPassword("x", "not a hash"), false);
  assert.equal(readSession("a.b", "s".repeat(40)), null);
});

test("handles concurrent orders", async () => {
  const rs = await Promise.all(Array.from({ length: 50 }, () => post("/api/orders", { items: [{ id: "yellow-mellow", qty: 1 }], customer })));
  assert.ok(rs.every((r) => r.status === 201));
  assert.equal(new Set(await Promise.all(rs.map(async (r) => (await r.json()).id))).size, 50);
});

test("admin settings: valid ones enable it; a mistake only switches admin off and never breaks the shop", () => {
  const base = { UPI_ID: "a@b" };
  assert.equal(loadConfig(base).adminEnabled, false, "off unless an admin account is configured");
  const good = loadConfig({ ...base, ADMIN_EMAIL: "o@x.co", ADMIN_PASSWORD_HASH: PW_HASH, SESSION_SECRET: "s".repeat(40) });
  assert.equal(good.adminEnabled, true);
  assert.deepEqual(good.adminProblems, []);
  const bad = [
    [{ ADMIN_EMAIL: "o@x.co", ADMIN_PASSWORD_HASH: PW_HASH }, /SESSION_SECRET/],
    [{ ADMIN_EMAIL: "o@x.co", ADMIN_PASSWORD_HASH: "plaintext-password", SESSION_SECRET: "s".repeat(40) }, /not valid/],
    [{ ADMIN_EMAIL: "not-an-email", ADMIN_PASSWORD_HASH: PW_HASH, SESSION_SECRET: "s".repeat(40) }, /valid email/],
  ];
  for (const [env, re] of bad) {
    const c = loadConfig({ ...base, ...env, NODE_ENV: "production", UPI_ID: "real@bank" });   // must not throw
    assert.equal(c.adminEnabled, false);
    assert.match(c.adminProblems.join(" "), re);
  }
});

test("production config refuses placeholder UPI id", () => {
  assert.throws(() => loadConfig({ NODE_ENV: "production" }), /UPI_ID/);
});

// ---------------- Admin: order management and product availability ----------------
const patch = (p, body, headers = AUTH) => fetch(base + p, { method: "PATCH", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const newPaidOrder = async () => {
  const o = await (await post("/api/orders", { items: [{ id: PID, qty: 1 }], customer })).json();
  await post(`/api/orders/${o.id}/paid`, { utr: "123456789012" });
  return o.id;
};

test("admin endpoints require a signed-in session", async () => {
  assert.equal((await patch("/api/admin/orders/KH-AAAAAAAAAA", { status: "confirmed" }, {})).status, 401);
  assert.equal((await patch("/api/admin/orders/KH-AAAAAAAAAA", { status: "confirmed" }, { Cookie: "kh_admin=nope" })).status, 401);
  assert.equal((await fetch(base + "/api/admin/products")).status, 401);
  assert.equal((await patch("/api/admin/products/bright-sun", { available: false }, {})).status, 401);
});

test("owner confirms, ships and cancels; the customer is messaged each time; bad changes are refused", async () => {
  const id = await newPaidOrder();
  const e0 = sent.length, w0 = wa.length;

  const c = await patch(`/api/admin/orders/${id}`, { status: "confirmed" });
  assert.equal(c.status, 200);
  const cj = await c.json();
  assert.equal(cj.order.status, "confirmed");
  assert.equal(cj.notified["customer email"], true);
  assert.equal(sent.length, e0 + 1);
  assert.equal(sent.at(-1).to, customer.email);
  assert.match(sent.at(-1).subject, /Payment confirmed/);
  assert.equal(wa.length, w0 + 1);
  assert.deepEqual([wa.at(-1).template, wa.at(-1).params], ["order_confirmed", [customer.name, id]]);

  assert.equal((await patch(`/api/admin/orders/${id}`, { status: "confirmed" })).status, 409, "cannot confirm twice");

  for (const bad of ["constructor", "__proto__", "toString", 7, null, ["shipped"]])
    assert.equal((await patch(`/api/admin/orders/${id}`, { status: bad })).status, 400, "odd status values are a 400, never a 500");
  for (const body of [{}, { courier: "BlueDart" }, { tracking: "1234567890" }, { courier: " ", tracking: "1234567890" }, { courier: "BlueDart", tracking: "ab" }]) {
    const no = await patch(`/api/admin/orders/${id}`, { status: "shipped", ...body });
    assert.equal(no.status, 400, "shipping needs a courier and a tracking number");
  }
  const sh = await patch(`/api/admin/orders/${id}`, { status: "shipped", courier: "BlueDart", tracking: "1234567890" });
  assert.equal(sh.status, 200);
  const shj = await sh.json();
  assert.equal(shj.order.status, "shipped");
  assert.equal(shj.order.tracking, "BlueDart, tracking no. 1234567890");
  assert.match(sent.at(-1).text, /BlueDart, tracking no\. 1234567890/);
  assert.equal(wa.at(-1).template, "order_shipped");
  assert.equal(wa.at(-1).params[2], "BlueDart, tracking no. 1234567890");

  assert.equal((await patch(`/api/admin/orders/${id}`, { status: "cancelled" })).status, 409, "a shipped order cannot be cancelled");
  assert.equal((await patch(`/api/admin/orders/${id}`, { status: "bogus" })).status, 400);
  assert.equal((await patch(`/api/admin/orders/KH-AAAAAAAAAA`, { status: "confirmed" })).status, 404);

  // cancelling, and changing status without messaging the customer
  const id2 = await newPaidOrder();
  const e1 = sent.length;
  assert.equal((await patch(`/api/admin/orders/${id2}`, { status: "confirmed", notify: false })).status, 200);
  assert.equal(sent.length, e1, "notify:false sends nothing");
  const id3 = await newPaidOrder();
  const cx = await patch(`/api/admin/orders/${id3}`, { status: "cancelled" });
  assert.equal((await cx.json()).order.status, "cancelled");
  assert.match(sent.at(-1).subject, /cancelled/);

  const list = await (await fetch(base + "/api/admin/orders", { headers: AUTH })).json();
  assert.equal(list.orders.find((o) => o.id === id).status, "shipped");
});

test("sold out products: hidden from sale, refused at checkout, restorable", async () => {
  const before = await (await fetch(base + "/api/admin/products", { headers: AUTH })).json();
  assert.equal(before.ready, true);
  assert.ok(before.products.every((p) => p.available));

  assert.equal((await patch("/api/admin/products/nope", { available: false })).status, 404);
  assert.equal((await patch(`/api/admin/products/${PID}`, { available: "yes" })).status, 400);
  assert.equal((await patch(`/api/admin/products/${PID}`, { available: false })).status, 200);

  const cfgNow = await (await fetch(base + "/api/config")).json();
  assert.equal(cfgNow.products.find((p) => p.id === PID).soldOut, true);
  assert.equal(cfgNow.products.find((p) => p.id !== PID).soldOut, false);

  const refused = await post("/api/orders", { items: [{ id: PID, qty: 1 }], customer });
  assert.equal(refused.status, 409);
  assert.match((await refused.json()).error, /sold out/i);
  // other products are unaffected
  const other = (cfgNow.products.find((p) => p.id !== PID)).id;
  assert.equal((await post("/api/orders", { items: [{ id: other, qty: 1 }], customer })).status, 201);

  assert.equal((await patch(`/api/admin/products/${PID}`, { available: true })).status, 200);
  assert.equal((await post("/api/orders", { items: [{ id: PID, qty: 1 }], customer })).status, 201);
});

// ---------------- Admin with a plain ADMIN_PASSWORD (hashed by the server at startup) ----------------
test("plain ADMIN_PASSWORD: works, is hashed at startup, and sessions hold across server instances", async () => {
  const env = (extra = {}) => ({ UPI_ID: "a@b", ADMIN_EMAIL: "Plain@Shop.test", ADMIN_PASSWORD: "a plain password 123", SESSION_SECRET: "p".repeat(40), DATA_DIR: dir + "-plain", RATE_LIMIT: "off", ...extra });
  const listen = (app) => new Promise((r) => { const sv = app.listen(0, () => r(sv)); });
  const login = (url, password) => fetch(url + "/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "plain@shop.test", password }) });
  const session = (url, cookie) => fetch(url + "/api/admin/session", { headers: { Cookie: cookie } });

  const A = await build(env()), B = await build(env());          // two independent server instances, each with its own salt
  const u = A.cfg.admin.users[0];
  assert.equal(A.cfg.adminEnabled, true);
  assert.equal(u.plain, "", "plain text is forgotten once hashed");
  assert.match(u.hash, /^scrypt\$/);
  assert.notEqual(u.hash, B.cfg.admin.users[0].hash, "each instance salts differently");
  const sa = await listen(A.app), sb = await listen(B.app);
  const ua = `http://127.0.0.1:${sa.address().port}`, ub = `http://127.0.0.1:${sb.address().port}`;
  try {
    assert.equal((await login(ua, "a wrong password 123")).status, 401);
    const ok = await login(ua, "a plain password 123");
    assert.equal(ok.status, 200);
    const cookie = ok.headers.getSetCookie()[0].split(";")[0];
    assert.equal((await session(ub, cookie)).status, 200, "a sign-in on instance A is valid on instance B");

    // changing the password signs everyone out
    const C = await build(env({ ADMIN_PASSWORD: "a different password 456" }));
    const sc = await listen(C.app);
    try { assert.equal((await session(`http://127.0.0.1:${sc.address().port}`, cookie)).status, 401, "old session dies when the password changes"); }
    finally { await new Promise((r) => sc.close(r)); }
  } finally { await new Promise((r) => sa.close(r)); await new Promise((r) => sb.close(r)); }
});

test("plain ADMIN_PASSWORD: weak or conflicting settings are handled safely", () => {
  const base = { UPI_ID: "a@b", ADMIN_EMAIL: "o@x.co", SESSION_SECRET: "p".repeat(40) };
  const short = loadConfig({ ...base, ADMIN_PASSWORD: "too short" });
  assert.equal(short.adminEnabled, false);
  assert.match(short.adminProblems.join(" "), /at least 12/);
  assert.equal(loadConfig({ ...base }).adminEnabled, false, "email with no password at all");
  const both = loadConfig({ ...base, ADMIN_PASSWORD_HASH: PW_HASH, ADMIN_PASSWORD: "a plain password 123" });
  assert.equal(both.adminEnabled, true);
  assert.match(both.adminWarnings.join(" "), /ignored/);
  assert.equal(both.admin.users[0].plain, "", "the hash wins and the plain text is dropped");
  const noSecret = loadConfig({ UPI_ID: "a@b", ADMIN_EMAIL: "o@x.co", ADMIN_PASSWORD: "a plain password 123" });
  assert.equal(noSecret.adminEnabled, false);
});

test("/healthz reports why admin is off using codes only, never secrets or emails", async () => {
  const secretPw = "supersecret-plain-password-1";
  const env = (extra) => ({ UPI_ID: "a@b", DATA_DIR: dir + "-hz", RATE_LIMIT: "off", ...extra });
  const listen = (app) => new Promise((r) => { const sv = app.listen(0, () => r(sv)); });
  const health = async (e) => { const { app } = await build(e); const sv = await listen(app); try { return await (await fetch(`http://127.0.0.1:${sv.address().port}/healthz`)).json(); } finally { await new Promise((r) => sv.close(r)); } };

  assert.deepEqual((await health(env({}))).admin, { enabled: false, reasons: ["ADMIN_EMAIL_not_set"] });
  const shortSecret = await health(env({ ADMIN_EMAIL: "o@x.co", ADMIN_PASSWORD: secretPw, SESSION_SECRET: "tooshort" }));
  assert.deepEqual(shortSecret.admin.reasons, ["SESSION_SECRET_missing_or_under_32_characters"]);
  const shortPw = await health(env({ ADMIN_EMAIL: "o@x.co", ADMIN_PASSWORD: "short", SESSION_SECRET: "s".repeat(40) }));
  assert.deepEqual(shortPw.admin.reasons, ["ADMIN_PASSWORD_under_12_characters"]);
  const bad = JSON.stringify([shortSecret, shortPw]);
  assert.ok(!bad.includes(secretPw) && !bad.includes("o@x.co"), "no secret or email in the response");
  assert.deepEqual((await health(env({ ADMIN_EMAIL: "o@x.co", ADMIN_PASSWORD: secretPw, SESSION_SECRET: "s".repeat(40) }))).admin, { enabled: true });
});

test("client IP is trusted from the platform proxy on Vercel (one rate-limit bucket per visitor, not per site)", () => {
  const base = { UPI_ID: "shop@bank", DATA_DIR: dir };
  assert.equal(loadConfig({ ...base, VERCEL: "1" }).trustProxy, 1);
  assert.equal(loadConfig({ ...base, VERCEL: "1", TRUST_PROXY: "2" }).trustProxy, 2);
  assert.equal(loadConfig({ ...base }).trustProxy, false);
});

test("a hanging database can't hold up the product list; config is edge-cacheable", async () => {
  const d2 = await fs.mkdtemp(path.join(os.tmpdir(), "kh-slow-"));
  const cfg2 = loadConfig({ DATA_DIR: d2, UPI_ID: "shop@bank", RATE_LIMIT: "off" });
  const store2 = createOrderStore(d2); await store2.init();
  store2.getAvailability = () => new Promise(() => {}); // never answers
  const app2 = createApp({ cfg: cfg2, store: store2, mailer: { async send() {} }, whatsapp: { enabled: false, async send() {} }, log: () => {} });
  const srv = await new Promise((r) => { const s = app2.listen(0, () => r(s)); });
  try {
    const t0 = Date.now();
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/config`);
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.ok(Date.now() - t0 < 3000, "answers within about 1.5 s even if the database never does");
    assert.ok(j.products.length > 0 && j.products.every((p) => p.soldOut === false));
    assert.match(r.headers.get("cache-control"), /s-maxage=10/);
  } finally { await new Promise((r) => srv.close(r)); await fs.rm(d2, { recursive: true, force: true }); }
});

test("Umami website id is exposed to the pages only when it is a valid id; CSP allows only Umami's hosts", async () => {
  const id = "0b6f1b1e-6a3c-4d0e-9a52-2f6f3c1d7e11";
  assert.equal(loadConfig({ UPI_ID: "shop@bank", DATA_DIR: dir, UMAMI_WEBSITE_ID: id }).umamiWebsiteId, id);
  for (const bad of ["", "nope", id + "x", "<script>"]) assert.equal(loadConfig({ UPI_ID: "shop@bank", DATA_DIR: dir, UMAMI_WEBSITE_ID: bad }).umamiWebsiteId, "");
  const j = await (await fetch(base + "/api/config")).json();
  assert.equal(j.umami, null, "no id configured in tests");
  const csp = (await fetch(base + "/")).headers.get("content-security-policy");
  assert.match(csp, /script-src 'self' https:\/\/cloud\.umami\.is(;|$)/);
  assert.doesNotMatch(csp, /unsafe-eval|script-src[^;]*\*/);
});
