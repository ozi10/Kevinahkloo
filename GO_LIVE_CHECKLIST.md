# Go-live checklist — Kesvinahakloo Estate

_Run on 2026-12-04. Live site: https://kesvinahkloocoffee.vercel.app · domain: www.kesvinahakloo.com_

**Verdict: not ready to take real orders yet.** The site, checkout and database work. Four things only the owner can complete are blocking (section 2), and the real-money test (section 4) has not been done.

---

## 1. Verified working

| Area | What was tested | Result |
|---|---|---|
| Order flow (browser, desktop) | 2 products → cart → details → QR payment → payment reference → thank-you | 12/12 steps pass |
| Totals | Server recalculates every price; client-sent prices ignored | Pass (₹1,400 for ₹750 + ₹650) |
| Validation | Empty form, missing email, short payment reference, bad quantity, unknown product | All rejected with clear messages |
| Cart | Persists across refresh; cleared after order | Pass |
| UPI link/QR | Contains payee, exact amount and the order reference | Pass (live link uses your real UPI ID) |
| Repeat-click safety | Double-clicking "I've paid" | One confirmation only, no duplicate emails |
| Emails (local, fake mail server) | Owner email + customer email | Both sent with correct content; exactly 2 per order |
| Live database | Create order → submit payment → row stored → status `payment_submitted` | Pass on production Supabase (test row deleted) |
| Security headers | HTTPS, HSTS, CSP, X-Frame-Options, nosniff, referrer policy | All present on live |
| API locks | Admin listing disabled without token (404); unknown routes 404; rate limits on | Pass |
| Secrets | No keys in code or git history; `.env` and `data/` ignored | Clean |
| Dependencies | `npm audit` on production packages | 0 vulnerabilities |
| Links and pages | All internal links, 404 page, robots.txt | All good |
| Speed (live) | Landing 553 ms, shop 503 ms, server response ~100 ms | Good (landing ≈ 2 MB of images; fine, could shrink later) |
| Accessibility (axe, WCAG 2.1 AA) | Landing, shop, cart, checkout; desktop and phone | 0 violations (after fixes) |
| Motion | Scroll animations replay; respect "reduce motion" | Pass |
| Unit tests | 9 backend tests | Pass |

### Bugs found and fixed during this check
- **False "notified" record:** with email switched off, the order was still stamped as notified. Now skipped and logged, and never counted as sent (test added).
- **Shop accessibility:** "Add to cart" buttons had a screen-reader name that didn't match their visible text; skipped heading level; wrong element type on the cart panel.
- **Earlier:** a dead "Continue shopping" button (blocked by the security policy), focus rings invisible on dark areas.

---

## 2. Blocking: must be done before launch (owner)

- [ ] **Order emails:** set `SMTP_URL` and `MAIL_FROM` in Vercel (Production), redeploy. Until then **nobody is emailed** — not you, not customers. Orders are saved in Supabase only.
- [ ] **Domain:** finish the GoDaddy DNS (`A @ → 76.76.21.21`, `CNAME www → the Vercel value`) and confirm both domains show blue ticks in Vercel. Then set `SITE_URL` to `https://www.kesvinahakloo.com`.
- [ ] **Vercel plan:** the Hobby plan is for non-commercial use only. Move to Pro before taking paid orders.
- [ ] **Owner admin page (`/admin`):** (1) run `supabase/migration-002-admin.sql` once in the Supabase SQL Editor; (2) in Vercel (Production) set `ADMIN_EMAIL` (any email you will sign in with), `ADMIN_PASSWORD` (12+ characters, used nowhere else) and `SESSION_SECRET` (`openssl rand -hex 32`); (3) redeploy and sign in at `/admin`. Prefer not to keep the password in Vercel? Set `ADMIN_PASSWORD_HASH` instead (make it with `node scripts/admin-password.mjs`). A mistake in these settings only switches the admin page off (the reason is in Vercel's logs); the shop keeps working.
- [ ] **Rotate the Supabase secret key** (it appeared in chat), update `SUPABASE_SERVICE_ROLE_KEY` in Vercel, redeploy.

## 3. Strongly recommended

- [ ] **WhatsApp confirmations:** Meta Business account + approved template (`order_confirmation`, 3 variables) + `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`. **Not tested against Meta** (no credentials yet).
- [ ] **Set `ADMIN_TOKEN`** (24+ random characters) so you can list orders at `/api/admin/orders`.
- [ ] **Turn on domain auto-renew** (expires 2027-01-22).
- [ ] **Supabase free tier pauses after about a week of inactivity** and checkout would fail. Add an uptime ping on `/healthz` (for example UptimeRobot, free) or upgrade.
- [ ] **Rate limit on Vercel is per instance (weak).** Add a Vercel Firewall rule on `/api/orders`.
- [ ] **Privacy/legal pages:** a short Privacy Policy, Terms, and Shipping/Returns page (you collect names, phones, addresses and emails). Not built yet.
- [ ] **Real product photos** are used; confirm prices, sizes and tasting notes with the owner (current: Kes Yeast Nats ₹750, Yellow Mellow ₹750, Bright Sun ₹650, all 200g).

## 4. Demo run before real customers (acceptance test)

Do this on the live site once sections 2 is done.

1. **Placing the order:** open the shop on your phone (mobile data). Add a product, fill in details with **your own email and WhatsApp number**, reach the QR screen.
2. **Real-money test (₹ amount must be tiny):** the only true test of the QR is paying it. Ask me to add a temporary ₹1 test product (switched on only for a Vercel Preview deployment, never in production). Pay it from a UPI app by scanning the QR.
3. **Check the money:** the payment should arrive in your bank account with the order reference (`KH-…`) in the note.
4. **Submit the payment reference (UTR)** from your UPI app on the confirmation screen.
5. **Check you received:** the owner email at tameem@kesvinahakloo.com, the customer email at your test address (look in spam too), and the WhatsApp message.
6. **Check the saved order** in Supabase → Table editor → `orders` (status `payment_submitted`, UTR, items, address).
7. **Delete the test order** and the test product, and refund yourself if you want a clean ledger.

## 5. Known gaps in the order process (decide before launch)

- **Payment is still verified by hand** (match each UTR in your UPI app), but the new `/admin` page now lets you mark orders Confirmed, Shipped or Cancelled, and emails the customer each time (WhatsApp too once its templates are approved).
- **Abandoned orders:** if someone reaches the QR screen but never taps "I've paid", their details are saved as `awaiting_payment` with no follow-up. Decide how long to keep them.
- **Razorpay** (or similar) would make payment confirmation automatic and remove the manual UTR step.

## 6. Day-one monitoring

- Vercel → project → Logs: watch for `order email failed`, `WhatsApp ... failed`, 500s.
- Supabase → `orders`: rows stuck at `awaiting_payment`; rows where `notified_at` is empty (means nobody was told).
- Check the first few real orders end to end yourself.
