const fmtINR = (n) => "₹" + n.toLocaleString("en-IN");

const itemLines = (o) => o.items.map((l) => `${l.qty} x ${l.name} (${l.size}) - ${fmtINR(l.amount)}`);

/** Sends the owner email, the customer email and the customer WhatsApp. Each is independent:
 *  one failing never blocks the others, and none can fail the customer's request. */
export async function notifyPaymentSubmitted({ order, utr, cfg, mailer, whatsapp, log }) {
  const c = order.customer;
  const ownerText = [
    `Order ${order.id} — payment reference (UTR): ${utr}`,
    "",
    ...itemLines(order),
    `Shipping: ${fmtINR(order.shipping)}`,
    `Total: ${fmtINR(order.total)}`,
    "",
    `Name: ${c.name}`,
    `Phone: ${c.phone}`,
    `Email: ${c.email || "-"}`,
    `Address: ${c.address}`,
  ].join("\n");

  const customerText = [
    `Hi ${c.name},`,
    "",
    `Thank you for your order from Kesvinahakloo Estate! We've received your payment details and will confirm once we've verified the payment.`,
    "",
    `Order reference: ${order.id}`,
    ...itemLines(order),
    `Shipping: ${fmtINR(order.shipping)}`,
    `Total: ${fmtINR(order.total)}`,
    `Payment reference (UTR): ${utr}`,
    "",
    `Delivering to:`,
    c.address,
    "",
    `Your coffee is roasted to order and ships within 3–4 days of payment.`,
    `Questions? Reply to this email or write to ${cfg.orderEmail}.`,
    "",
    "Kesvinahakloo Estate · Aldur, Chikmagalur",
  ].join("\n");

  // A channel that is switched off (no SMTP_URL / WhatsApp credentials) is skipped and logged,
  // never counted as "sent": otherwise the order would look notified when nobody was told.
  const emailOn = mailer.enabled !== false, waOn = whatsapp.enabled !== false;
  if (!emailOn) log("warn", "order email skipped: SMTP_URL is not configured", { id: order.id });
  if (!waOn) log("warn", "order WhatsApp skipped: WhatsApp credentials are not configured", { id: order.id });
  const tasks = [
    emailOn && ["owner email", () => mailer.send({ to: cfg.orderEmail, subject: `New order ${order.id} (${fmtINR(order.total)})`, text: ownerText, replyTo: c.email || undefined })],
    emailOn && c.email && ["customer email", () => mailer.send({ to: c.email, subject: `Your Kesvinahakloo order ${order.id}`, text: customerText, replyTo: cfg.orderEmail })],
    waOn && c.phoneIntl && ["customer whatsapp", () => whatsapp.send({ to: c.phoneIntl, name: c.name, orderId: order.id, total: fmtINR(order.total) })],
  ].filter(Boolean);

  const out = await Promise.allSettled(tasks.map(([, fn]) => fn()));
  const sent = {};
  out.forEach((r, i) => {
    const label = tasks[i][0];
    sent[label] = r.status === "fulfilled";
    if (r.status === "rejected") log("error", `${label} failed`, { id: order.id, err: r.reason?.message || String(r.reason) });
  });
  return sent;
}

/** Messages the customer when the owner confirms, ships or cancels an order. Email always; WhatsApp only when
 *  a template for that status is configured. Each channel is independent and never throws. */
export async function notifyStatusChange({ order, status, tracking, cfg, mailer, whatsapp, log }) {
  const c = order.customer;
  const items = itemLines(order);
  const sign = ["", `Questions? Reply to this email or write to ${cfg.orderEmail}.`, "", "Kesvinahakloo Estate · Aldur, Chikmagalur"];
  const copy = {
    confirmed: {
      subject: `Payment confirmed for order ${order.id}`,
      text: [`Hi ${c.name},`, "", `We've verified your payment of ${fmtINR(order.total)} for order ${order.id}. Thank you! We're now roasting your coffee.`, "", ...items, "", "It ships within 3–4 days of payment, and we'll message you again when it's on its way.", ...sign],
    },
    shipped: {
      subject: `Your order ${order.id} has shipped`,
      text: [`Hi ${c.name},`, "", `Good news: order ${order.id} is on its way to you.`, ...(tracking ? ["", `Shipping details: ${tracking}`] : []), "", ...items, "", "Delivering to:", c.address, ...sign],
    },
    cancelled: {
      subject: `Order ${order.id} has been cancelled`,
      text: [`Hi ${c.name},`, "", `Your order ${order.id} (${fmtINR(order.total)}) has been cancelled.`, "If you have already paid, please reply to this email and we will arrange a refund.", ...sign],
    },
  }[status];
  if (!copy) return {};

  const emailOn = mailer.enabled !== false;
  const tpl = status === "confirmed" ? cfg.whatsapp?.confirmedTemplate : status === "shipped" ? cfg.whatsapp?.shippedTemplate : "";
  const waOn = whatsapp.enabled !== false && !!tpl;
  if (!emailOn) log("warn", "status email skipped: SMTP_URL is not configured", { id: order.id, status });
  if (whatsapp.enabled !== false && !tpl && status !== "cancelled") log("warn", `status WhatsApp skipped: no template configured for "${status}"`, { id: order.id });
  const params = status === "shipped" ? [c.name, order.id, tracking || "on its way"] : [c.name, order.id];
  const tasks = [
    emailOn && c.email && ["customer email", () => mailer.send({ to: c.email, subject: copy.subject, text: copy.text.join("\n"), replyTo: cfg.orderEmail })],
    waOn && c.phoneIntl && ["customer whatsapp", () => whatsapp.send({ to: c.phoneIntl, template: tpl, params })],
  ].filter(Boolean);
  const out = await Promise.allSettled(tasks.map(([, fn]) => fn()));
  const sent = {};
  out.forEach((r, i) => {
    sent[tasks[i][0]] = r.status === "fulfilled";
    if (r.status === "rejected") log("error", `${tasks[i][0]} failed`, { id: order.id, status, err: r.reason?.message || String(r.reason) });
  });
  return sent;
}
