import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { loadConfig } from "../server/config.js";
import { createOrderStore } from "../server/orders.js";
import { createApp } from "../server/app.js";

let server, base, dir;
const sent = [];
const wa = [];
const PID = "bright-sun";

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "kh-test-"));
  const cfg = loadConfig({ DATA_DIR: dir, UPI_ID: "shop@bank", ADMIN_TOKEN: "x".repeat(30), ORDER_EMAIL: "orders@shop.test", SHIPPING: "50", RATE_LIMIT: "off" });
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
  assert.equal(o.total, 650 * 2 + 550 + 50);
  assert.match(o.id, /^KH-[A-Z2-7]{10}$/);
  assert.match(o.qr, /^data:image\/png/);
  assert.match(o.upiUri, /am=1900/);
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

test("customer email is required and phone is normalised for WhatsApp", async () => {
  const { email, ...noEmail } = customer;
  assert.equal((await post("/api/orders", { items: [{ id: PID, qty: 1 }], customer: noEmail })).status, 400);
  assert.equal((await post("/api/orders", { items: [{ id: PID, qty: 1 }], customer: { ...customer, email: "nope" } })).status, 400);
  const r = await post("/api/orders", { items: [{ id: PID, qty: 1 }], customer: { ...customer, phone: "098765 43210" } });
  assert.equal(r.status, 201);
});

test("admin listing requires the token", async () => {
  assert.equal((await fetch(base + "/api/admin/orders")).status, 401);
  assert.equal((await fetch(base + "/api/admin/orders", { headers: { Authorization: "Bearer wrong" } })).status, 401);
  const r = await fetch(base + "/api/admin/orders", { headers: { Authorization: "Bearer " + "x".repeat(30) } });
  assert.equal(r.status, 200);
  assert.ok((await r.json()).orders.length >= 2);
});

test("handles concurrent orders", async () => {
  const rs = await Promise.all(Array.from({ length: 50 }, () => post("/api/orders", { items: [{ id: "yellow-mellow", qty: 1 }], customer })));
  assert.ok(rs.every((r) => r.status === 201));
  assert.equal(new Set(await Promise.all(rs.map(async (r) => (await r.json()).id))).size, 50);
});

test("production config refuses placeholder UPI id", () => {
  assert.throws(() => loadConfig({ NODE_ENV: "production" }), /UPI_ID/);
});
