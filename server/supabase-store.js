import { createClient } from "@supabase/supabase-js";
import { newId, isOrderId } from "./orders.js";

const toOrder = (r) =>
  r && {
    id: r.id, status: r.status, createdAt: r.created_at, items: r.items, subtotal: r.subtotal,
    shipping: r.shipping, total: r.total, customer: r.customer, utr: r.utr,
    paymentSubmittedAt: r.payment_submitted_at, notifiedAt: r.notified_at,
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
