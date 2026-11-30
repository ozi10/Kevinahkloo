// WhatsApp Business Cloud API (Meta). Business-initiated messages must use an APPROVED TEMPLATE.
// Template body must have exactly 3 variables:  {{1}} customer name, {{2}} order id, {{3}} total.
export function createWhatsApp(cfg, log) {
  const { token, phoneNumberId, template, lang } = cfg.whatsapp;
  if (!token || !phoneNumberId) {
    log("warn", "WhatsApp not configured: customer WhatsApp confirmations disabled");
    return { enabled: false, async send() {} };
  }
  return {
    enabled: true,
    async send({ to, name, orderId, total }) {
      const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          type: "template",
          template: {
            name: template,
            language: { code: lang },
            components: [{ type: "body", parameters: [name, orderId, total].map((text) => ({ type: "text", text: String(text) })) }],
          },
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(`WhatsApp API ${res.status}: ${body?.error?.message || "request failed"}`);
      }
    },
  };
}
