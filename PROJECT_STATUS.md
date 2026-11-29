# Kesvinahakloo Estate — Project Status

_Last updated: 2026-11-29_

A Node/Express website and UPI-based shop for Kesvinahakloo Estate (Aldur, Chikmagalur). Runs locally today; designed to deploy on **Vercel + Supabase** (free tiers) with a GoDaddy domain.

---

## 1. Work completed

### Starting point
A static site (`index.html`, `shop.html`, `style.css`, `app.js`) whose shop ran entirely in the browser: client-side prices, orders sent by `mailto:`, nothing stored, placeholder copy.

### Backend (new)
- **Express server** (`server/`) serving the site with security headers (Helmet CSP), gzip compression, caching rules, request logging, health check (`/healthz`), graceful shutdown, `robots.txt` and `sitemap.xml`.
- **Server-side pricing:** product catalog lives in `server/catalog.js`; every order total is recomputed on the server, so client prices are ignored.
- **Order API:** `GET /api/config`, `POST /api/orders`, `POST /api/orders/:id/paid`, owner-only `GET /api/admin/orders` (Bearer token).
- **Validation:** names, phone, email, address, quantities (1–20), unknown products, UTR format; 10 KB body limit.
- **Order IDs:** unguessable `KH-XXXXXXXXXX`; payment confirmation is idempotent (one email per order).
- **Rate limiting:** 120 req/min general, 15 orders / 10 min per IP; rejected (4xx) requests don't count against the order quota.
- **Storage:** Supabase Postgres in production (`server/supabase-store.js`, schema in `supabase/schema.sql`, row-level security on); local JSON files in development.
- **Email:** order notification via SMTP (`nodemailer`), sent before the response so it survives serverless freezing.
- **Config:** `server/config.js`; production refuses to start with a placeholder UPI ID or missing Supabase keys.
- **Vercel setup:** `api/index.js` (serverless entry) and `vercel.json` (rewrites, static security headers, clean URLs).

### Front end
- **Shop:** products load from the API; cart (persisted in localStorage) validated against the live catalog; checkout drawer with details → UPI QR (generated server-side) → payment-reference (UTR) → thank-you step; inline error messages; request timeouts.
- **Safety:** all rendering via `textContent` (no HTML injection); no inline scripts; no CDN scripts.
- **Accessibility:** dialog roles, focus trap, Escape to close, aria labels, visible focus styles, reduced-motion support.
- **Landing page content:** real copy, 1,200 m / 150+ years / Illy 2017 facts, your six images (resized and optimised), logo as favicon and footer mark, 404 page, SEO/OG tags.
- **Layout:** rounded, captioned photo cards; a centered content column; tightened section spacing and smaller images (page ~30% shorter on desktop); responsive down to 390 px with no horizontal scroll. Layout changes on the landing page are scoped so the shop page is unchanged.
- **Caching fix:** CSS/JS are revalidated on every load so edits show immediately.

### Testing
- **7 backend unit tests** (`npm test`): headers, 404, server-side totals, bad input, payment idempotency and email, admin auth, 50 concurrent orders, production config guard.
- **47-check Playwright browser suite** (phone/tablet/desktop; console and CSP errors; broken images; overflow; full buy flow; tamper test; keyboard). Current result: **47/47 pass**. It found and fixed one real bug (the "Continue shopping" button was blocked by the CSP).
- Script location: `/private/tmp/claude-501/-Users-owais-kesvinahakloo/c7d3ca8b-6b53-4710-a516-4815a4a0536e/scratchpad/site_test.py` (temporary folder; move into the project to keep it).

### Tooling and design prep
- Installed plugins: `superpowers@superpowers-marketplace`, `frontend-design@claude-plugins-official`.
- Installed skills in `~/.claude/skills/`: `webapp-testing` (Anthropic), `full-page-screenshot` (LewisLiu007, reviewed before install).
- Python venv for browser testing: `~/.venvs/webtest` (Playwright, Pillow, Chromium). Homebrew Python blocks system pip, so use `~/.venvs/webtest/bin/python`.
- `docs/design-prompt.md`: design brief based on Anthropic's frontend-aesthetics cookbook (paraphrased; the fetch tool limited exact quotes).
- `wireframes/`: grayscale numbered wireframes (`index.html`, `shop.html`, `checkout.html` + PNGs) for Home, Shop and the cart/checkout flow.

### Project layout
```
server/        Express app, config, catalog, validation, stores, mailer
api/index.js   Vercel serverless entry
public/        Static site (index, shop, 404, CSS, JS, images)
supabase/      schema.sql
tests/         Backend unit tests
docs/          Design prompt
wireframes/    HTML + PNG wireframes
vercel.json    Vercel config
.env.example   Environment variables
```

### Run locally
```
npm run dev      # http://localhost:3000 (file storage, no email)
npm test         # backend tests
```

---

## 2. Known gaps and risks
- **Placeholder products.** Names, prices, sizes and tasting notes in `server/catalog.js` are my guesses. No product photos yet (cards show a text placeholder).
- **Not tested against real services.** Supabase storage, Vercel deployment and SMTP email have not been exercised.
- **Rate limit is per server instance** (in memory), so it is weak on serverless. Add a Vercel Firewall rule on `/api/orders`.
- **Supabase free tier pauses after about a week of inactivity**, which would break checkout. Use an uptime ping on `/healthz` or the paid plan.
- **Payment is manual.** You verify each UTR in your UPI app before shipping. Razorpay would automate this.
- **Tested in Chromium only.** No Safari, Firefox or real-device checks.
- **Hero subtext** is hard to read over the bright red roofs.
- **Header logo:** the green logo has a white background, so it isn't used in the header (needs a transparent version).
- The cookbook text was paraphrased, not quoted, in the design brief.

---

## 3. Next steps

### Needs your input
1. Real product list: names, sizes, prices, roast, tasting notes, photos.
2. `UPI_ID`, `ORDER_EMAIL`, and an SMTP service for order emails.
3. Transparent logo file (optional).
4. Decision on hero text legibility (darken the hero's bottom edge?).

### Deploy (about 30 minutes)
1. Create a Supabase project; run `supabase/schema.sql` in its SQL Editor; copy the project URL and `service_role` key (keep it secret).
2. Push the project to GitHub (the folder is not a git repository yet).
3. Import the repo into Vercel; set env vars from `.env.example` (required: `UPI_ID`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TRUST_PROXY=1`; recommended: `SMTP_URL`, `ORDER_EMAIL`, `MAIL_FROM`, `SITE_URL`, `ADMIN_TOKEN`).
4. Add the GoDaddy domain in Vercel → Domains and create the DNS record Vercel shows. HTTPS is automatic.
5. Place a real test order on the live site and confirm: it appears in Supabase, the email arrives, and the UPI QR pays the right account.
6. Add a Vercel Firewall rate-limit rule and an uptime ping on `/healthz`.

### Optional polish
- Run the redesign flow: edit wireframes → `/superpowers:brainstorming` with `docs/design-prompt.md` → `/frontend-design:frontend-design`.
- Move the Playwright suite into `tests/e2e/` and add it to the workflow.
- Product photography for shop cards; Story/Process and Contact pages.
- Consider Razorpay for automatic payment confirmation.
- Cross-browser and real-device testing.
