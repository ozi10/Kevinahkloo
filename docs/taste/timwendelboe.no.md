# Design Map

Source: https://timwendelboe.no (captured at 1440x900)

## Spacing Scale
- Most frequent values: 10px (26), 3px (18), 12px (17), 5px (16), 15px (12), 20px (11), 14px (11), 25px (8), 30px (6), 80px (5), 8px (5)
- Base unit ~5px (not a strict grid; 8px appears only 5 times)
- Column gap 60px (3-col grid); h2 bottom margin 14px; nav bar ~80px tall; announcement bar ~35px
- Side gutter ~56px for sections, 102px for hero text (from screenshot)
- Section-to-section vertical gap ~145px visually (approx, from screenshot); DOM reports 40px between section[0] and section[1]

## Font Hierarchy
- Hero h1: 64px / 70.4px, FedraSerifA-MediumTF, weight 400, white
- Section h2: 32px / 40px, FedraSerifA-MediumTF, weight 400, #24352E
- Card title: 24px, FedraSerifA-MediumTF
- Hero subtext: 22px, Fedra Sans L
- Body: 16px / 24px, Fedra Sans L
- Nav, product name, price, announcement: 14px, Fedra Sans L
- Caption: 12px
- Instrument Sans appears on 37 nodes (buttons and small UI)
- Weight: 400 only (71 of 71 nodes); sizes step 64, 32, 24, 22, 16, 14, 12 (no single modular ratio)

## Color Palette
- #F6EDE7 page background (33.5% area)
- #E4DAD0 and #E5D9D0 product tiles and subscription cards (~15% area)
- #24352E text (51 elements), footer, announcement bar (7.7% area); tinted toward green, not pure grey
- #000000 hero image ground (25.6% area) with rgba(0,0,0,0.15) overlay
- #FFFFFF nav bar, hero text, hero CTA
- #F4F4F4 minor neutral (4%)
- Bag labels (purple, pale yellow) are product photography, not page palette

## Image Ratios
- Hero: full bleed 1440 x ~820, ~16:9
- Product tile: ~257 x 321, ~4:5, bag on sand ground
- Subscription photo: ~403 x 303, ~4:3
- Farm portrait: ~257 x 310, ~4:5
- Logo: 1440x864 source, 85px rendered

## Component Tokens
- Radius: 0px buttons, tiles, cards; 4px (3 elements); 40px (4 elements, round carousel arrows)
- Shadow: none perceivable (rgba(0,0,0,0) 0 6px 7px -3px)
- Grid: 3 columns, 403px each, 60px gap; products and farms 4-up carousel (~358px pitch); no max-width on container (1440 fluid)
- Nav: hamburger left, logo centred (85px wide), Wholesale / search / account / cart (0) right, white bar
- Hero CTA: white fill, square corners, ~126x39px, 14px text
- Text alignment: hero left; section headings left; product names and prices centred; card copy left; footer left with logo right
- Motion: transitions on box-shadow 0.1s, filter 0.15s linear, transform 0.2s, 0.3s linear; prefers-reduced-motion and :focus-visible both present

---

# Taste DNA

### Aerial farm as full-bleed hero, text pinned bottom-left
- **Trigger**: When the first screen had to sell seasonal coffees from remote farms
- **Decision**: Chose a full-bleed dark aerial drone shot of the farm with a 64px serif headline low on the left over a bag shot or a split text and image layout
- **Reason**: The farm itself is the proof of origin, and a left-bottom text block leaves the red-roofed buildings at centre uncovered
- **Evidence**: hero ~1440x820 under an 80px white nav and 35px #24352E announcement bar; h1 64px/70.4px FedraSerifA-MediumTF white; text block starts x=102px, CTA white square-cornered button; rgba(0,0,0,0.15) overlay

### Two-colour restraint: cream ground, one deep green for everything
- **Trigger**: When choosing a palette for a product whose own photography and bag labels carry the colour
- **Decision**: Chose warm cream #F6EDE7 plus a single green-black #24352E for all text, bars and footer over a brand accent colour
- **Reason**: Photos and coloured bag labels (purple, yellow) become the only saturated items on the page, so they read as the content
- **Evidence**: #24352E is the text colour on 51 elements and the footer and top bar fill; #F6EDE7 covers 33.5% of the page, #E4DAD0 ~15%; no accent hex in accentCandidates beyond green, white, black; no visible shadows, radii 0px on buttons and cards

### Single serif display face carries all headings; one weight everywhere
- **Trigger**: When heading hierarchy had to read without bold weights or colour
- **Decision**: Chose a sturdy medium-weight serif (Fedra Serif A) for h1/h2/card titles with a Fedra Sans body, all at weight 400, over a weight-contrasted single sans
- **Reason**: The serif gives the page a printed, label-like voice while the sans keeps 14px prices and bullets legible
- **Evidence**: weightDistribution: 400 on 71 of 71 nodes; sizes 64 / 32 / 24 / 22 / 16 / 14 / 12 only; h2 32px/40px with 14px bottom margin; body 16px/24px (1.5)

### Flat tiles with generous gutters instead of boxed, shadowed cards
- **Trigger**: When listing products and subscriptions that need to be compared side by side
- **Decision**: Chose flat sand-coloured tiles (#E4DAD0) with 60px column gaps and left-aligned bulleted copy over bordered or shadowed product cards
- **Reason**: Identical tile proportions let the eye compare bags and plans quickly without borders competing with the photos
- **Evidence**: product tile ~257x321 (~4:5), centred 14px name and grey price below; subscription grid 3 x 403px, gap 60px; farm tiles reuse the ~4:5 ratio; no perceivable shadow; radius 0px on tiles; 40px only on carousel arrows
