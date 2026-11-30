import { byId } from "./catalog.js";

export class ValidationError extends Error {
  constructor(message, field) {
    super(message);
    this.status = 400;
    this.field = field;
  }
}

const clean = (v, max) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim().slice(0, max) : "";

/** Digits in international format for WhatsApp (assumes India for 10-digit numbers). */
export function toIntlPhone(digits) {
  if (digits.length === 10) return "91" + digits;
  if (digits.length === 11 && digits.startsWith("0")) return "91" + digits.slice(1);
  return digits;
}

export const MAX_QTY = 20;
export const MAX_LINES = 20;

export function parseOrder(body) {
  if (!body || typeof body !== "object") throw new ValidationError("Invalid request");

  if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > MAX_LINES)
    throw new ValidationError("Your cart is empty or invalid", "items");
  const qtyById = new Map();
  for (const it of body.items) {
    if (!it || typeof it.id !== "string" || !byId.has(it.id)) throw new ValidationError("Unknown product in cart", "items");
    if (!Number.isInteger(it.qty) || it.qty < 1 || it.qty > MAX_QTY)
      throw new ValidationError(`Quantity must be between 1 and ${MAX_QTY}`, "items");
    qtyById.set(it.id, Math.min(MAX_QTY, (qtyById.get(it.id) || 0) + it.qty));
  }

  const c = body.customer || {};
  const name = clean(c.name, 100);
  const phone = clean(c.phone, 20);
  const email = clean(c.email, 254);
  const address = clean(c.address, 500);

  if (name.length < 2) throw new ValidationError("Please enter your full name", "name");
  const digits = phone.replace(/\D/g, "");
  if (!/^[+\d\s()-]+$/.test(phone) || digits.length < 7 || digits.length > 15)
    throw new ValidationError("Please enter a valid phone number", "phone");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ValidationError("Please enter a valid email so we can send your confirmation", "email");
  if (address.length < 10) throw new ValidationError("Please enter your full delivery address with pincode", "address");

  return {
    items: [...qtyById].map(([id, qty]) => ({ id, qty })),
    customer: { name, phone, phoneIntl: toIntlPhone(digits), email, address },
  };
}

export function parseUtr(body) {
  const utr = clean(body?.utr, 40);
  if (!/^[A-Za-z0-9]{6,30}$/.test(utr)) throw new ValidationError("Enter the payment reference (UTR) from your UPI app", "utr");
  return utr;
}
