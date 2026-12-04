# Design prompt — Kesvinahakloo Estate website

Feed this (plus the wireframes) to `/superpowers:brainstorm`, then the resulting plan to `/frontend-design:frontend-design`.

## Context
Kesvinahakloo Estate is a 150+ year old coffee estate in Aldur, Chikmagalur (1,200 MASL). It sells single-origin Speciality Arabica, Robusta and Excelsa, roasted in-house. Won the Illy Coffee Award 2017 (3rd Best Coffee in India, presented in the USA). Tagline: "From Our Estate to Your Cup." / "Grown at our estate. Roasted at our estate. Delivered to you."

Audience: Indian coffee buyers (gifting and home brewers), ordering by UPI. Mostly on phones. They should feel heritage, craft and trust within seconds, then buy without friction.

Pages: Home (hero, estate story + facts, photo gallery, coffee, award, closing CTA) and Shop (product grid, cart drawer, checkout, UPI QR payment, confirmation).

Real assets: aerial estate photo, hands holding red cherries, hand-picking, cherries drying on raised beds, award trophy, green line-art logo (coffee bean on a branch in a rounded square, #3a8a3f-ish green).

## Aesthetic direction (be decisive, not generic)
**Concept:** a hill-estate heritage label — the feel of an old plantation ledger and a hand-printed coffee sack, not a SaaS template. Warm, tactile, quiet confidence. Reference: Western Ghats mist at dawn, kraft paper and jute sacks, letterpress labels, estate shade-tree green.

**Typography.** Never Inter, Roboto, Arial, Open Sans, Lato, Space Grotesk or system fonts. Use one expressive serif display face (e.g. Fraunces, Newsreader or Cormorant Garamond at extreme weight/size contrast) paired with a restrained humanist or grotesque body face (e.g. Bricolage Grotesque or Source Sans 3). Use extremes: light 300 display vs 700+ labels; headline at 3x+ body size. State the chosen pairing before coding; load from Google Fonts.

**Colour.** CSS variables. A dominant warm paper/cream and deep roasted-brown ink, with one sharp accent pulled from the logo — estate green — plus a small ripe-cherry red used sparingly (prices, sale tags, key CTA). Dominant colours with sharp accents, not an evenly spread palette. No purple gradients, no white-and-grey minimalism.

**Backgrounds and depth.** No flat fills. Subtle paper grain, soft mist gradients over photography, thin ledger-style rules, and a faint topographic-contour pattern as a section divider (hills, elevation). Photos in rounded boxes with consistent radius, captions in small-caps.

**Motion.** CSS-first, few high-impact moments: one orchestrated hero load with staggered reveals (animation-delay), gentle scroll reveals for sections, slow image zoom on hover, smooth cart-drawer slide. Respect prefers-reduced-motion.

**Layout.** Avoid cookie-cutter section stacks. Use asymmetric editorial grids, overlapping image and text blocks, an oversized elevation figure ("1,200 m") as a graphic element, and a bento-style gallery. Fluid and responsive: designed mobile-first at 390px, then tablet and desktop; no horizontal scroll; tap targets 44px+.

## Avoid
Overused fonts (Inter/Roboto/Arial/system), purple-on-white gradients, generic hero-plus-three-cards layouts, stock-icon feature grids, centred-everything, lorem ipsum, emoji as design.

## Functional constraints (do not break)
- Vanilla HTML/CSS/JS served by Express; shop logic in `public/app.js` talks to `/api/config`, `/api/orders`, `/api/orders/:id/paid`. Keep element IDs the script uses (`#grid`, `#drawer`, `#openCart`, `#count`, `#step-*`, `#pay`, `#done`, `#qr`, etc.) or update the script with them.
- Strict CSP: no inline scripts, no external scripts; only Google Fonts allowed for CSS/fonts. Keep images in `public/images/`.
- Accessibility: AA contrast, visible focus, keyboard-operable cart drawer, alt text, reduced motion.
- Performance: lazy-load below-the-fold images, explicit width/height, hero under ~900 KB.
- Real copy only (see Context); product list and tasting notes are still placeholders to confirm with the owner.

## Open questions for brainstorm to resolve
1. Keep the cream/brown palette or lean into estate green as the dominant colour?
2. Should the shop show roast level, grind options and brew guides per product?
3. Header logo: use the green logo (needs a transparent version) or a typographic wordmark?
4. Add Story/Process, Visit, and Contact pages, or keep it a two-page site?
5. Is there a wholesale or gifting path to design for?
