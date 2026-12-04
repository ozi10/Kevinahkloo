# Design Map

Source: https://counterculturecoffee.com (captured at 1440x900; viewport, mid-page and footer screenshots plus extract.js DOM data). Values marked ~ are read from the screenshot because the DOM did not list them.

## Spacing Scale
- Base unit: 4px. Observed: 4, 8, 12, 16, 24, 32, 40, 48 (also 2.4px, 10px, 14px, 20px, 36px as minor values)
- Most used: 12px (135), 8px (110), 16px (69), 24px (48)
- Gap method: padding and margin, with a 4-column grid at 0px gap
- Section gap measured: 146px; footer padding 32px 80px; nav padding 0 21px 0 19px
- Product card inner padding ~24px; product card to column edge ~122px (x=720 rule to x=842 card)
- Section separation: color-field changes (peach, lavender, mauve, navy) and one 1px black vertical rule at x=720; no horizontal hairlines between sections

## Font Hierarchy
- Families: founders-grotesk (regular 1423 nodes, semibold 77, medium 32, base 38), eiko-light (25 nodes, italic serif accent)
- Hero headline: 62px, line-height 74.4px (1.2), semibold, white, left-aligned at x=72
- h1 / h2: 48px, line-height 48px / 50.4px, h2 letter-spacing -0.48px
- Stat lines (values section): 36px
- h3: 30px / 33px; product title ~26-30px semibold
- h4: 20px / 28px
- Body large: 18px (60 nodes)
- Body, nav, buttons: 16px (117 nodes), nav and buttons uppercase
- Button CTA: 16px, 600, +0.8px tracking, uppercase; secondary pill 16px 400, +1.28px tracking, uppercase
- Small: 14px (28), 15px (9), 13px (2)
- Weights: 400 (231), 500 (36), 600 (30), 700 (12)
- Product tagline: eiko-light italic, ~20px
- Scale ratio: not a fixed modular scale (steps 1.1x to 1.67x: 16, 18, 20, 30, 36, 48, 62)

## Color Palette
- #000F8F (rgb 0,15,143): nav bar, footer, rating stars, 7 text nodes
- #8D93D9 (rgb 141,147,217): announcement bar and product image block, 20.5% of area
- #FBC8B3 (rgb 251,200,179): shop section floor, 27.2% of area
- #000000: body text (224 nodes), primary buttons, 1px card border and divider, 2.2% area
- #FFFFFF: text on blue and photo (68 nodes), light surfaces 12.4% of area, hero CTA fill
- #954F8D: hero CTA label (purple)
- ~#B08ABB: values section floor (screenshot read)
- ~#3B28C4: footer subscribe button (screenshot read)
- #E88F3C and #EBA182: text accents (4 and 3 nodes)
- Minor swatches under 2% area each: #BBE590, #CFABF2, #EAE86E, #F58320 (brew-method scallop icons and tags)
- Neutrals: pure black and white; #333333 appears in 2 nodes. No tinted grays.

## Image Ratios
- Hero photo: 1440 x ~654 in viewport, ~2.2:1, full-bleed
- Product image block: ~477 x 361 rendered, ~4:3, square corners, flat #8D93D9 in capture
- Feature tiles: 1:1 (309px natural, 308px rendered)
- Nav category thumbnails: 1:1 (45px rendered from 1440px source)
- Banner image: 2.12:1 (324px)
- Brew-method icons: scalloped-top color shapes, ~160px wide, ~48px visible height in mid-page crop

## Component Tokens
- Radius: 9999px (39 uses, buttons and pills), 10px (5), 6px (5), 48px (4), 50% (4), 999px (3), 14px (2), 4px (2); cards and image block 0px
- Nested radius: none observed (pills sit inside square card with 24px inset)
- Shadows: none perceptible; 26 declarations of rgb(0,15,143) 0 0 0 0 (a reset)
- Borders: 1px black on product card and 50/50 divider; 1px white on outlined COFFEE QUIZ pill (~160x45) and footer email field
- Grid: 4 columns x 360px, 0px gap, container full-bleed (max-width none, 1440px)
- Header: announcement bar ~37px (#8D93D9, 14px white text, close icon at right), nav ~77px (#000F8F), centered logo, 6 links (GIFTS, SHOP, SUBSCRIBE | LEARN, WHOLESALE, FIND US) uppercase 16px white, COFFEE QUIZ outlined pill left, LOGIN + search + cart icons right; nav stays sticky on scroll
- Hero CTA: white pill, ~210x54, 9999px radius, padding 12px 40px
- Add to cart: black pill, ~427x52 (full card inner width), 9999px, white 16px uppercase 600
- Product card: 477px wide, 1px black border, 361px image block on top, then eyebrow 14px uppercase, title + price on one row (price $39 with $56 struck through), italic tagline, star rating 4.8 (184) in #000F8F, then button
- Footer: #000F8F, newsletter block at left (heading ~30px semibold, 14px copy, pill input, ~64px subscribe pill) and 4 link columns (SHOP, ABOUT, CUSTOMER SUPPORT, WHOLESALE) with 16px links at ~32px row pitch
- Trust strip: 4 items at 18-20px in 4 x 360px columns, no borders, white-to-cream fade background
- Motion: 0.15s and 0.3s cubic-bezier(0.4,0,0.2,1); background-color/color 0.2s; transform 0.4s linear; reduced-motion media query present; :focus-visible present
- Text alignment: left in hero, product card, values section and footer; centered brew-method labels and nav; 4-column strip items centered in their tracks

---

# Taste DNA

### One Saturated Blue Frame, Flat Pastel Fields
- **Trigger**: When choosing a color system for a coffee retailer on a page where the category default is brown, cream and kraft paper
- **Decision**: Chose a single electric ultramarine (#000F8F) for nav and footer, with flat pastel blocks (#8D93D9, #FBC8B3, ~#B08ABB) as section floors, over earthy neutrals and tonal browns
- **Reason**: Readers see dozens of brown-and-cream coffee sites; a blue frame plus peach and lavender fields is recognisable in a thumbnail and tells them this roaster has a point of view, while black text on every pastel keeps contrast high
- **Evidence**: #000F8F nav 77px tall and footer; #FBC8B3 covers 27.2% of area, #8D93D9 20.5%; text is #000 on pastels (224 nodes) and #FFF on blue (68 nodes); no gradients or shadows

### Hard-Edged Containers, Fully Round Controls
- **Trigger**: When styling a product card and its call to action inside a flat color field
- **Decision**: Chose a square 1px black-outlined card and flat image block with 0px radius, paired with 9999px pill buttons, over uniformly rounded cards with soft drop shadows
- **Reason**: Depth comes from outline and color, so nothing floats and the only soft shapes on the page are the things you press; the pill reads as the action without needing a shadow or an accent color
- **Evidence**: card 477px wide, 1px black border, ~24px inner padding; image block ~361px tall, square; ADD TO CART pill ~52px tall, black, full card width, 9999px radius; 26 shadow declarations all zero-offset, zero-blur; 1px black divider at x=720

### Grotesk Workhorse With One Serif Italic Aside
- **Trigger**: When a retailer needs both dense commerce text (prices, nav, footers) and a human voice for product descriptions
- **Decision**: Chose one grotesk family (founders-grotesk) in regular, medium and semibold for almost every role, plus a light italic serif (eiko-light) used only for short product taglines, over a display-and-body pairing used across headings
- **Reason**: Commerce text stays quick to scan at 16px, while the italic line under "Single Origin Series" reads as a spoken aside rather than another label
- **Evidence**: founders-grotesk on ~1570 text nodes vs eiko-light on 25; sizes 16/18/20/30/36/48/62px with 16px most common (117); hero 62px on 74.4px line-height (1.2); h2 letter-spacing -0.48px; buttons 16px uppercase with +0.8px tracking

### Full-Bleed Photo Hero, Zero Overlay Chrome
- **Trigger**: When opening the home page of a seasonal campaign while the nav and promo bar already carry ~114px of colored chrome
- **Decision**: Chose an edge-to-edge 1440px lifestyle photo with a left-aligned 62px white headline and one white pill CTA over a split layout, a tinted overlay card or a product shot
- **Reason**: The photo of hands passing a gift sets the mood in one glance; the dark left side of the image gives the white text its own contrast so no box or scrim is needed
- **Evidence**: hero spans x=0 to 1440, y=114 to ~768; headline at x=72, 3 lines at 74.4px; CTA white pill ~54px tall with purple #954F8D label; trust strip of 4 items follows in 4 x 360px columns with no borders
