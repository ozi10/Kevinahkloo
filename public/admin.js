/* Owner admin: manage orders (confirm, ship, cancel, with customer messages) and product availability.
   Signed in with email + password: the server sets a private (HttpOnly) session cookie that the page never sees.
   All customer-supplied text is inserted with textContent: nothing from an order is ever parsed as HTML. */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var orders = [], filter = "needs", openId = null, products = null;
  var inr = function (n) { return "₹" + Number(n).toLocaleString("en-IN"); };
  var when = function (iso) { return iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : ""; };
  var LABEL = { awaiting_payment: "Awaiting payment", payment_submitted: "Needs verification", confirmed: "Confirmed", shipped: "Shipped", cancelled: "Cancelled" };
  var FILTERS = [
    ["needs", "Needs verification", function (o) { return o.status === "payment_submitted"; }],
    ["confirmed", "Confirmed", function (o) { return o.status === "confirmed"; }],
    ["shipped", "Shipped", function (o) { return o.status === "shipped"; }],
    ["awaiting", "Awaiting payment", function (o) { return o.status === "awaiting_payment"; }],
    ["cancelled", "Cancelled", function (o) { return o.status === "cancelled"; }],
    ["all", "All", function () { return true; }]
  ];

  function el(tag, props) {
    var n = document.createElement(tag), kids = [].slice.call(arguments, 2);
    Object.keys(props || {}).forEach(function (k) {
      if (k === "class") n.className = props[k];
      else if (k === "on") Object.keys(props.on).forEach(function (ev) { n.addEventListener(ev, props.on[ev]); });
      else if (props[k] === true) n.setAttribute(k, "");
      else if (props[k] !== false && props[k] != null) n.setAttribute(k, props[k]);
    });
    kids.flat(Infinity).forEach(function (k) { if (k != null && k !== false) n.append(k); });
    return n;
  }

  var toastTimer;
  function toast(msg, isErr) {
    var t = $("#toast"); t.textContent = msg; t.className = "toast show" + (isErr ? " err" : "");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = "toast"; }, isErr ? 7000 : 5000);
  }

  function showApp(on) {
    $("#login").hidden = on; $("#app").hidden = !on; $("#signout").hidden = !on; $("#refresh").hidden = !on;
  }
  function signOut(msg) {
    showApp(false); $("#password").value = ""; $("#who").textContent = "Admin";
    var e = $("#login-error"); e.textContent = msg || ""; e.classList.toggle("hide", !msg);
  }

  async function api(path, opts) {
    opts = opts || {};
    var res;
    try {
      res = await fetch("/api/admin" + path, {
        method: opts.method || "GET",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: opts.body ? JSON.stringify(opts.body) : undefined
      });
    } catch (e) { throw new Error("Could not reach the server. Check your connection."); }
    var data = await res.json().catch(function () { return {}; });
    if (res.status === 401 && !opts.login) { signOut(opts.quiet ? "" : "Please sign in again."); throw new Error("Signed out"); }
    if (res.status === 404) throw new Error("Admin sign-in is not switched on for this site yet (no admin account is configured on the server).");
    if (res.status === 429) throw new Error("Too many attempts. Wait a few minutes and try again.");
    if (!res.ok) throw new Error(data.error || "Something went wrong");
    return data;
  }

  // ---------------- sign in ----------------
  $("#login-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    var err = $("#login-error"); err.classList.add("hide");
    var btn = e.target.querySelector("button"); btn.disabled = true;
    try {
      var r = await api("/login", { method: "POST", login: true, body: { email: $("#email").value, password: $("#password").value } });
      $("#password").value = "";
      await loadOrders(); $("#who").textContent = r.email;
      showApp(true); render();
    } catch (x) {
      if (x.message !== "Signed out") { err.textContent = x.message; err.classList.remove("hide"); }
    } finally { btn.disabled = false; }
  });
  $("#signout").addEventListener("click", function () { api("/logout", { method: "POST" }).catch(function () {}).then(function () { signOut(""); }); });
  $("#refresh").addEventListener("click", refreshAll);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && !$("#app").hidden) refreshAll(true); });

  // ---------------- tabs ----------------
  document.querySelectorAll(".tab").forEach(function (t) {
    t.addEventListener("click", function () {
      document.querySelectorAll(".tab").forEach(function (x) { x.setAttribute("aria-selected", String(x === t)); });
      var tab = t.dataset.tab;
      $("#orders-view").hidden = tab !== "orders"; $("#products-view").hidden = tab !== "products";
      if (tab === "products") loadProducts();
    });
  });

  // ---------------- orders ----------------
  async function loadOrders() { orders = (await api("/orders")).orders; }
  async function refreshAll(quiet) {
    try { await loadOrders(); render(); if (!$("#products-view").hidden) await loadProducts(); if (!quiet) toast("Refreshed"); }
    catch (e) { if (e.message !== "Signed out") toast(e.message, true); }
  }

  function render() {
    var counts = {};
    FILTERS.forEach(function (f) { counts[f[0]] = orders.filter(f[2]).length; });
    if (filter === "needs" && counts.needs === 0 && orders.length) filter = "all";
    var fl = $("#filters"); fl.replaceChildren.apply(fl, FILTERS.map(function (f) {
      return el("button", { type: "button", class: "chip", "aria-pressed": String(filter === f[0]), on: { click: function () { filter = f[0]; openId = null; render(); } } },
        f[1], el("span", { class: "n" }, String(counts[f[0]])));
    }));
    var pred = FILTERS.filter(function (f) { return f[0] === filter; })[0][2];
    var list = orders.filter(pred);
    $("#orders-empty").classList.toggle("hide", list.length > 0);
    var host = $("#orders"); host.replaceChildren.apply(host, list.map(orderRow));
  }

  function orderRow(o) {
    var isOpen = openId === o.id;
    var head = el("button", { type: "button", class: "o-head", "aria-expanded": String(isOpen), on: { click: function () { openId = isOpen ? null : o.id; render(); } } },
      el("span", { class: "id" }, o.id),
      el("span", null, o.customer.name, el("span", { class: "muted" }, " · " + when(o.createdAt))),
      el("span", { class: "muted" }, o.utr ? "UTR " + o.utr : "no payment reference yet"),
      el("span", { class: "amt" }, inr(o.total)),
      el("span", { class: "status", "data-s": o.status }, LABEL[o.status] || o.status));
    return el("article", { class: "o" }, head, isOpen ? orderBody(o) : null);
  }

  function copyBtn(text) {
    return el("button", { type: "button", class: "btn btn--small copy", on: { click: function () { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast("Copied"); }, function () { toast("Copy failed: select the text instead", true); }); } } }, "Copy");
  }

  function orderBody(o) {
    var c = o.customer;
    var items = el("ul", { class: "items" }, o.items.map(function (l) { return el("li", null, el("span", null, l.qty + " × " + l.name + " (" + l.size + ")"), el("span", null, inr(l.amount))); }));
    if (o.shipping) items.append(el("li", null, el("span", null, "Shipping"), el("span", null, inr(o.shipping))));
    items.append(el("li", { class: "total" }, el("span", null, "Total"), el("span", null, inr(o.total))));
    var wa = c.phoneIntl ? el("a", { href: "https://wa.me/" + encodeURIComponent(c.phoneIntl), target: "_blank", rel: "noopener noreferrer" }, "Message on WhatsApp") : null;
    var tl = el("ul", { class: "timeline" },
      el("li", null, "Order placed " + when(o.createdAt)),
      o.paymentSubmittedAt ? el("li", null, "Payment reference submitted " + when(o.paymentSubmittedAt)) : null,
      o.confirmedAt ? el("li", null, "Confirmed " + when(o.confirmedAt)) : null,
      o.shippedAt ? el("li", null, "Shipped " + when(o.shippedAt) + (o.tracking ? " · " + o.tracking : "")) : null,
      o.cancelledAt ? el("li", null, "Cancelled " + when(o.cancelledAt)) : null);
    var body = el("div", { class: "o-body" },
      el("div", null, el("h2", null, "Items"), items, tl),
      el("div", null, el("h2", null, "Customer"), el("dl", null,
        el("dt", null, "Name"), el("dd", null, c.name),
        el("dt", null, "Phone"), el("dd", null, el("a", { href: "tel:" + c.phone.replace(/[^\d+]/g, "") }, c.phone), " ", wa ? el("span", null, "· ", wa) : null),
        el("dt", null, "Email"), el("dd", null, el("a", { href: "mailto:" + c.email }, c.email)),
        el("dt", null, "Delivery address"), el("dd", null, c.address, copyBtn(c.address)))),
      el("div", null, el("h2", null, "Payment"), el("dl", null,
        el("dt", null, "Amount to match in your UPI app"), el("dd", null, el("strong", null, inr(o.total))),
        el("dt", null, "Payment reference (UTR)"), el("dd", null, o.utr ? [o.utr, copyBtn(o.utr)] : "Not submitted yet"),
        el("dt", null, "Order reference (UPI note)"), el("dd", null, o.id))),
      actions(o));
    return body;
  }

  function actions(o) {
    var box = el("div", { class: "actions" });
    if (o.status === "shipped" || o.status === "cancelled") { box.append(el("span", { class: "muted" }, "This order is " + LABEL[o.status].toLowerCase() + ". No further changes.")); return box; }
    var notify = el("input", { type: "checkbox", checked: true, id: "notify-" + o.id });
    var shippable = o.status === "confirmed" || o.status === "payment_submitted";
    var courier = shippable ? el("input", { type: "text", id: "cou-" + o.id, maxlength: "80", placeholder: "Courier name (required to ship)", "aria-label": "Courier name, required to ship", required: "required" }) : null;
    var tracking = shippable ? el("input", { type: "text", id: "trk-" + o.id, maxlength: "100", placeholder: "Tracking number (required to ship)", "aria-label": "Tracking number, required to ship", required: "required" }) : null;
    function go(status, label) {
      return function (ev) {
        if (status === "cancelled" && !window.confirm("Cancel order " + o.id + "? The customer will be told if the message box is ticked.")) return;
        if (status === "shipped") {
          if (!courier || courier.value.trim().length < 2) { toast("Enter the courier name first.", true); if (courier) courier.focus(); return; }
          if (!tracking || tracking.value.trim().length < 3) { toast("Enter the tracking number first.", true); if (tracking) tracking.focus(); return; }
        }
        var btn = ev.currentTarget; btn.disabled = true;
        api("/orders/" + encodeURIComponent(o.id), { method: "PATCH", body: { status: status, courier: courier && status === "shipped" ? courier.value : "", tracking: tracking && status === "shipped" ? tracking.value : "", notify: notify.checked } })
          .then(function (r) {
            var i = orders.findIndex(function (x) { return x.id === o.id; }); if (i >= 0) orders[i] = r.order;
            toast(label + ": " + o.id + ". " + summary(r)); render();
          })
          .catch(function (e) { btn.disabled = false; if (e.message !== "Signed out") toast(e.message, true); });
      };
    }
    if (o.status === "awaiting_payment" || o.status === "payment_submitted") box.append(el("button", { type: "button", class: "btn btn--primary", on: { click: go("confirmed", "Payment confirmed") } }, o.status === "awaiting_payment" ? "Mark paid and confirm" : "Confirm payment"));
    if (courier) box.append(el("div", { class: "grow" }, courier));
    if (tracking) box.append(el("div", { class: "grow" }, tracking));
    if (o.status === "confirmed" || o.status === "payment_submitted") box.append(el("button", { type: "button", class: "btn", on: { click: go("shipped", "Marked as shipped") } }, "Mark shipped"));
    box.append(el("button", { type: "button", class: "btn btn--danger", on: { click: go("cancelled", "Cancelled") } }, "Cancel order"));
    box.append(el("label", { class: "chk", for: "notify-" + o.id }, notify, "Message the customer (email and WhatsApp)"));
    return box;
  }

  function summary(r) {
    if (!r.notifyAttempted) return "Customer not messaged.";
    var s = r.notified || {}, keys = Object.keys(s);
    if (!keys.length) return "No customer message sent: email and WhatsApp are not set up for this.";
    return keys.map(function (k) { return (k === "customer email" ? "Email " : "WhatsApp ") + (s[k] ? "sent" : "FAILED (check Vercel logs)"); }).join(". ") + ".";
  }

  // ---------------- products ----------------
  async function loadProducts() {
    try { products = await api("/products"); renderProducts(); }
    catch (e) { if (e.message !== "Signed out") toast(e.message, true); }
  }
  function renderProducts() {
    var n = $("#products-notice");
    n.textContent = products.ready ? "" : "Product availability can't be saved yet: run supabase/migration-002-admin.sql once in the Supabase SQL Editor, then refresh. Until then every product shows as available.";
    n.classList.toggle("hide", products.ready);
    var host = $("#products");
    host.replaceChildren.apply(host, products.products.map(function (p) {
      var sw = el("button", { type: "button", class: "switch", role: "switch", "aria-checked": String(p.available), "aria-label": p.name + " " + p.size + ": " + (p.available ? "available" : "sold out") },
        el("span", { class: "knob" }), p.available ? "Available" : "Sold out");
      sw.addEventListener("click", function () {
        sw.disabled = true;
        api("/products/" + encodeURIComponent(p.id), { method: "PATCH", body: { available: !p.available } })
          .then(function () { p.available = !p.available; toast(p.name + " is now " + (p.available ? "available" : "sold out") + " in the shop."); renderProducts(); })
          .catch(function (e) { sw.disabled = false; if (e.message !== "Signed out") toast(e.message, true); });
      });
      return el("div", { class: "p" },
        p.img ? el("img", { src: encodeURI(p.img), alt: "" }) : el("span"),
        el("div", null, el("div", { class: "name" }, p.name), el("div", { class: "meta" }, p.size)),
        el("div", { class: "price" }, inr(p.price)), sw);
    }));
  }

  // ---------------- start: reuse an existing session if there is one ----------------
  api("/session", { quiet: true })
    .then(function (r) { $("#who").textContent = r.email; return loadOrders().then(function () { showApp(true); render(); }); })
    .catch(function (e) {
      if (e.message === "Signed out") return;                       // no session yet: just show the sign-in form
      var m = $("#login-error"); m.textContent = e.message; m.classList.remove("hide");
    });
})();
