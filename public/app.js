const $ = (s) => document.querySelector(s);
const MAX_QTY = 20;
let CONFIG = { currency: "₹", shipping: 0 };
let PRODUCTS = [];
const fmt = (n) => CONFIG.currency + n.toLocaleString("en-IN");
const find = (id) => PRODUCTS.find((p) => p.id === id);

// ---- cart (persisted, validated against the live catalogue) ----
let cart = {};
try {
  const raw = JSON.parse(localStorage.getItem("kh-cart") || "{}");
  if (raw && typeof raw === "object") cart = raw;
} catch {}
const save = () => { try { localStorage.setItem("kh-cart", JSON.stringify(cart)); } catch {} };
const subtotal = () => Object.entries(cart).reduce((s, [id, q]) => s + (find(id)?.price || 0) * q, 0);
const total = () => subtotal() + (subtotal() ? CONFIG.shipping : 0);

// ---- DOM helpers: build nodes with textContent so nothing is ever parsed as HTML ----
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "data") Object.assign(n.dataset, v);
    else if (k === "style") n.style.cssText = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids);
  return n;
}

function renderGrid() {
  $("#grid").replaceChildren(...PRODUCTS.map((p) =>
    el("article", { class: p.soldOut ? "card sold-out" : "card" },
      ...(p.img ? [el("div", { class: "card-media" }, el("img", { src: encodeURI(p.img), alt: `${p.name} ${p.size}`, loading: "lazy" }))] : []),
      el("div", { class: "card-top" },
        el("span", { class: "card-meta" }, p.meta),
        el("span", { class: "size-pill" }, p.size)
      ),
      el("div", { class: "card-body" },
        el("h3", {}, p.name),
        el("p", { class: "notes" }, p.notes)
      ),
      el("div", { class: "row" },
        el("span", { class: "price" }, fmt(p.price)),
        p.soldOut
          ? el("button", { class: "btn", type: "button", disabled: "", "aria-label": `${p.name} ${p.size}: sold out` }, "Sold out")
          : el("button", { class: "btn", type: "button", data: { add: p.id }, "aria-label": `Add to cart: ${p.name} ${p.size}` }, "Add to cart")
      )
    )
  ));
}

function render() {
  // drop anything no longer sold or with a bad quantity
  for (const id of Object.keys(cart)) {
    if (!find(id) || !Number.isInteger(cart[id]) || cart[id] < 1) delete cart[id];
    else cart[id] = Math.min(cart[id], MAX_QTY);
  }
  const ids = Object.keys(cart);
  $("#count").textContent = ids.reduce((s, id) => s + cart[id], 0);
  $("#lines").replaceChildren(...(ids.length ? ids.map((id) => {
    const p = find(id);
    return el("div", { class: "line" },
      el("div", { class: "line-info" }, el("strong", {}, p.name), el("small", {}, p.soldOut ? `${p.size} · sold out: remove it to continue` : `${p.size} · ${fmt(p.price)}`)),
      el("div", { class: "qty" },
        el("button", { type: "button", data: { dec: id }, "aria-label": `Decrease ${p.name} ${p.size}` }, "−"),
        el("span", { "aria-live": "polite" }, String(cart[id])),
        el("button", { type: "button", data: { inc: id }, "aria-label": `Increase ${p.name} ${p.size}` }, "+")));
  }) : [el("div", { class: "empty" }, "Your cart is empty.")]));
  $("#total").textContent = fmt(total());
  document.querySelectorAll(".t2").forEach((e) => (e.textContent = fmt(total())));
  $("#toCheckout").disabled = !ids.length || ids.some((id) => find(id)?.soldOut);
  save();
}

const track = (name, data) => { try { window.khTrack && window.khTrack(name, data); } catch {} };

// ---- drawer ----
let lastFocus = null;
function step(s) {
  const map = { cart: "#step-cart", info: "#step-info", pay: "#pay", done: "#done" };
  for (const [k, sel] of Object.entries(map)) $(sel).classList.toggle("hide", k !== s);
  $("#dtitle").textContent = { pay: "Payment", info: "Your details", done: "Thank you", cart: "Cart" }[s];
  $("#drawer").querySelector(`${map[s]} :is(input,button,a)`)?.focus?.();
}
function open(s) {
  lastFocus = document.activeElement;
  document.body.classList.add("open");
  $("#drawer").setAttribute("aria-hidden", "false");
  $("#drawer").inert = false;
  step(s || "cart");
}
function close() {
  document.body.classList.remove("open");
  $("#drawer").setAttribute("aria-hidden", "true");
  $("#drawer").inert = true;
  lastFocus?.focus?.();
}

document.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  const d = t.dataset;
  if (d.add) { const p = find(d.add); track("add_to_cart", { product: p ? `${p.name} ${p.size}` : d.add }); cart[d.add] = Math.min(MAX_QTY, (cart[d.add] || 0) + 1); render(); open("cart"); }
  if (d.inc && !find(d.inc)?.soldOut) { cart[d.inc] = Math.min(MAX_QTY, cart[d.inc] + 1); render(); }
  if (d.dec) { if (--cart[d.dec] <= 0) delete cart[d.dec]; render(); }
  if (d.to) step(d.to);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.body.classList.contains("open")) close();
  // keep Tab inside the open drawer
  if (e.key === "Tab" && document.body.classList.contains("open")) {
    const f = [...$("#drawer").querySelectorAll("button,input,textarea,a[href]")].filter((n) => n.offsetParent && !n.disabled);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});
$("#openCart").onclick = () => { track("cart_opened"); open("cart"); };
$("#close").onclick = close;
$("#overlay").onclick = close;
$("#continue").onclick = close;
$("#toCheckout").onclick = () => { track("checkout_started"); step("info"); };

// ---- API ----
async function api(path, body) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch("/api" + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  } catch (e) {
    if (e.name === "AbortError") throw new Error("The request timed out. Please check your connection and try again.");
    if (e instanceof TypeError) throw new Error("Could not reach the server. Please check your connection and try again.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
const showError = (id, msg) => { const n = $(id); n.textContent = msg || ""; n.classList.toggle("hide", !msg); };
async function busy(btn, label, fn) {
  const orig = btn.textContent;
  btn.disabled = true; btn.textContent = label;
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = orig; }
}

let order = null;
$("#step-info").onsubmit = async (e) => {
  e.preventDefault();
  showError("#info-error");
  const customer = Object.fromEntries(new FormData(e.target));
  const items = Object.entries(cart).map(([id, qty]) => ({ id, qty }));
  try {
    order = await busy(e.submitter || e.target.querySelector("button:not([type=button])"), "Please wait…", () => api("/orders", { items, customer }));
  } catch (err) { return showError("#info-error", err.message); }
  $("#qr").replaceChildren(el("img", { src: order.qr, alt: "UPI payment QR code", width: "200", height: "200" }));
  $("#upipay").href = order.upiUri;
  $("#upiid").textContent = order.upiId;
  $("#orderid").textContent = order.id;
  document.querySelectorAll(".t2").forEach((n) => (n.textContent = fmt(order.total)));
  showError("#pay-error");
  track("payment_qr_shown", { total: order.total });
  step("pay");
};

$("#step-utr").onsubmit = async (e) => {
  e.preventDefault();
  showError("#pay-error");
  try {
    await busy(e.target.querySelector("button"), "Confirming…", () => api(`/orders/${order.id}/paid`, { utr: new FormData(e.target).get("utr") }));
  } catch (err) { return showError("#pay-error", err.message); }
  $("#done-id").textContent = order.id;
  cart = {}; render();
  track("payment_submitted", { total: order.total });
  step("done");
};

// ---- boot ----
(async function boot() {
  try {
    // One quiet retry: the first request after a quiet spell can be slow or fail while the server wakes up.
    const data = await api("/config").catch(() => api("/config"));
    CONFIG = data; PRODUCTS = data.products;
    renderGrid(); render();
    $("#grid").removeAttribute("aria-busy");
  } catch (err) {
    $("#grid").removeAttribute("aria-busy");
    $("#grid").replaceChildren(el("p", { class: "empty", role: "alert" }, "We couldn't load the shop just now. Please refresh in a moment."));
  }
})();
$("#drawer").inert = true;
