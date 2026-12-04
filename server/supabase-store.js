import { createClient } from "@supabase/supabase-js";
import { newId, isOrderId } from "./orders.js";

const toOrder = (r) =>
  r && {
    id: r.id, status: r.status, createdAt: r.created_at, items: r.items, subtotal: r.subtotal,
    shipping: r.shipping, total: r.total, customer: r.customer, utr: r.utr,
    paymentSubmittedAt: r.payment_submitted_at, notifiedAt: r.notified_at,
    confirmedAt: r.confirmed_at, shippedAt: r.shipped_at, cancelledAt: r.cancelled_at, tracking: r.tracking,
  };
const fail = (error) => { if (error) throw new Error("supabase: " + error.message); };

/** Same interface as the file store, backed by a Supabase `orders` table (see supabase/schema.sql). */
export function createSupabaseStore(url, serviceKey) {
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const orders = () => db.from("orders");
  return {
    async init() {},
    async healthy() { fail((await orders().select("id").limit(1)).error); },
    async create(data) {
      for (let i = 0; i < 5; i++) {
        const { data: row, error } = await orders()
          .insert({ id: newId(), items: data.items, subtotal: data.subtotal, shipping: data.shipping, total: data.total, customer: data.customer })
          .select().single();
        if (!error) return toOrder(row);
        if (error.code !== "23505") fail(error); // retry only on id collision
      }
      throw new Error("Could not allocate order id");
    },
    async get(id) {
      if (!isOrderId(id)) return null;
      const { data, error } = await orders().select().eq("id", id).maybeSingle();
      fail(error);
      return toOrder(data);
    },
    async markPaid(id, utr) {
      if (!isOrderId(id)) return null;
      // Conditional update = atomic compare-and-set, safe across concurrent serverless instances.
      const { data, error } = await orders()
        .update({ status: "payment_submitted", utr, payment_submitted_at: new Date().toISOString() })
        .eq("id", id).eq("status", "awaiting_payment").select();
      fail(error);
      if (data?.length) return { order: toOrder(data[0]), first: true };
      const existing = await this.get(id);
      return existing ? { order: existing, first: false } : null;
    },
    /** Conditional status change (compare-and-set): only when the order is currently in one of `from`. */
    async setStatus(id, to, { from, extra = {} }) {
      if (!isOrderId(id)) return null;
      const now = new Date().toISOString();
      const full = { status: to, [`${to}_at`]: now };
      if (extra.tracking) full.tracking = extra.tracking;
      const run = (patch) => orders().update(patch).eq("id", id).in("status", from).select();
      let { data, error } = await run(full);
      // The admin columns come from supabase/migration-002-admin.sql. If it has not been run yet, still change the status.
      if (error && ["42703", "PGRST204"].includes(error.code)) ({ data, error } = await run({ status: to }));
      fail(error);
      return data?.length ? toOrder(data[0]) : null;
    },

    // ---- product availability (table product_status; a missing row means available)
    async getAvailability() {
      const { data, error } = await db.from("product_status").select("id,available");
      if (error) return { map: {}, ready: false, error: error.message };
      return { map: Object.fromEntries(data.map((r) => [r.id, r.available])), ready: true };
    },
    async setAvailable(id, available) {
      const { error } = await db.from("product_status").upsert({ id, available: !!available, updated_at: new Date().toISOString() });
      if (error) throw new Error("availability storage is not set up: run supabase/migration-002-admin.sql in the Supabase SQL Editor");
    },
    async markNotified(id) {
      fail((await orders().update({ notified_at: new Date().toISOString() }).eq("id", id)).error);
    },
    async list(limit = 200) {
      const { data, error } = await orders().select().order("created_at", { ascending: false }).limit(limit);
      fail(error);
      return data.map(toOrder);
    },
  };
}
