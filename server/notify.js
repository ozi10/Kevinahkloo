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

  const tasks = [
    ["owner email", () => mailer.send({ to: cfg.orderEmail, subject: `New order ${order.id} (${fmtINR(order.total)})`, text: ownerText, replyTo: c.email || undefined })],
    c.email && ["customer email", () => mailer.send({ to: c.email, subject: `Your Kesvinahakloo order ${order.id}`, text: customerText, replyTo: cfg.orderEmail })],
    c.phoneIntl && ["customer whatsapp", () => whatsapp.send({ to: c.phoneIntl, name: c.name, orderId: order.id, total: fmtINR(order.total) })],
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
