import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const ID_RE = /^KH-[A-Z2-7]{10}$/;
export const isOrderId = (s) => typeof s === "string" && ID_RE.test(s);

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function newId() {
  const bytes = crypto.randomBytes(10);
  let s = "";
  for (const b of bytes) s += B32[b & 31];
  return "KH-" + s;
}

/** One JSON file per order, written atomically (temp file + rename). Survives crashes and restarts. */
export function createOrderStore(dir) {
  const ordersDir = path.join(dir, "orders");
  const file = (id) => path.join(ordersDir, id + ".json");

  async function write(id, order, flag) {
    const tmp = file(id) + "." + crypto.randomBytes(4).toString("hex") + ".tmp";
    await fs.writeFile(tmp, JSON.stringify(order, null, 2), { mode: 0o600 });
    if (flag === "create") {
      try {
        await fs.link(tmp, file(id)); // fails if it already exists
      } finally {
        await fs.unlink(tmp).catch(() => {});
      }
    } else {
      await fs.rename(tmp, file(id));
    }
  }

  // Per-order lock so concurrent updates to the same order can't interleave.
  const locks = new Map();
  async function withLock(id, fn) {
    const prev = locks.get(id) || Promise.resolve();
    const run = prev.then(fn, fn);
    const guard = run.catch(() => {});
    locks.set(id, guard);
    try {
      return await run;
    } finally {
      if (locks.get(id) === guard) locks.delete(id);
    }
  }

  return {
    async init() {
      await fs.mkdir(ordersDir, { recursive: true });
    },
    async healthy() {
      const probe = path.join(ordersDir, ".health");
      await fs.writeFile(probe, String(Date.now()));
      await fs.unlink(probe);
    },
    async create(data) {
      for (let i = 0; i < 5; i++) {
        const id = newId();
        const order = { id, status: "awaiting_payment", createdAt: new Date().toISOString(), ...data };
        try {
          await write(id, order, "create");
          return order;
        } catch (e) {
          if (e.code !== "EEXIST") throw e;
        }
      }
      throw new Error("Could not allocate order id");
    },
    async get(id) {
      if (!isOrderId(id)) return null;
      try {
        return JSON.parse(await fs.readFile(file(id), "utf8"));
      } catch (e) {
        if (e.code === "ENOENT") return null;
        throw e;
      }
    },
    /** Read-modify-write under a lock. `fn` receives the order and returns the new one (or null to abort). */
    update(id, fn) {
      return withLock(id, async () => {
        const cur = await this.get(id);
        if (!cur) return null;
        const next = await fn(cur);
        if (next) await write(id, next, "replace");
        return next || cur;
      });
    },
    /** Atomically move awaiting_payment -> payment_submitted. Returns {order, first} or null if no such order. */
    async markPaid(id, utr) {
      let first = false;
      const order = await this.update(id, (o) => {
        if (o.status !== "awaiting_payment") return null;
        first = true;
        return { ...o, status: "payment_submitted", utr, paymentSubmittedAt: new Date().toISOString() };
      });
      return order ? { order, first } : null;
    },
    async markNotified(id) {
      await this.update(id, (o) => ({ ...o, notifiedAt: new Date().toISOString() }));
    },
    /** Conditional status change: only when the order is currently in one of `from`. Returns the order, or null if not found / not in `from`. */
    async setStatus(id, to, { from, extra = {} }) {
      const now = new Date().toISOString();
      let changed = false;
      const order = await this.update(id, (o) => {
        if (!from.includes(o.status)) return null;
        changed = true;
        return { ...o, status: to, ...extra, [`${to}At`]: now };
      });
      return changed ? order : null;
    },

    // ---- product availability (data/availability.json: { "<product id>": false } means sold out)
    async getAvailability() {
      try {
        return { map: JSON.parse(await fs.readFile(path.join(dir, "availability.json"), "utf8")), ready: true };
      } catch (e) {
        if (e.code === "ENOENT") return { map: {}, ready: true };
        throw e;
      }
    },
    async setAvailable(id, available) {
      return withLock("availability", async () => {
        const { map } = await this.getAvailability();
        map[id] = !!available;
        const f = path.join(dir, "availability.json"), tmp = f + "." + crypto.randomBytes(4).toString("hex") + ".tmp";
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(tmp, JSON.stringify(map, null, 2));
        await fs.rename(tmp, f);
        return map;
      });
    },
    async list(limit = 200) {
      const names = (await fs.readdir(ordersDir)).filter((n) => n.endsWith(".json"));
      const orders = [];
      for (const n of names) {
        try {
          orders.push(JSON.parse(await fs.readFile(path.join(ordersDir, n), "utf8")));
        } catch {}
      }
      return orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
    },
  };
}
