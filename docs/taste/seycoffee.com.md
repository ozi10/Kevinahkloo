# Design Map

## Spacing Scale
- Observed values: 1px, 7px, 12px, 14px, 20px, 22px, 25px, 30px, 40px, 60px, 80px, 120px
- Component gaps: h1/h2 margin-bottom 30px; h3 14px; p 22px (equals body line-height)
- Section gaps: section margin-bottom 80px; between feature sections 120px; footer margin-top 120px, padding 40px 0 60px
- Nav bar height: 120px (hero starts at y=120)
- Content edge: 150px each side at 1440px width (1140px content)
- Method: margin (gap is "normal" everywhere)

## Font Hierarchy
- 22px / 30px line, tracking 2.2px, weight 400, GT America Condensed, uppercase: hero title, section titles
- 16px / 22px, weight 400, GT Super Text Book, max-width 328px: body copy (also white on hero)
- 14px / 20px, tracking 2.1px, weight 400, GT America Condensed, uppercase: h3, nav, buttons, footer links
- 12-13px, GT America Condensed, uppercase: form labels, footer small text
- Logo: SEY wordmark, about 95px wide, black, widely tracked caps
- All weights are 400; hierarchy comes from family, case and tracking

## Color Palette
- #FFFFFF background (98.8% of area)
- #000000 text, button borders, logo
- #858585 nav links, footer labels (pure grey, not tinted)
- #FFFFFF text and 1px button border on hero photo (photo has a dark overlay)
- #0000FF accessibility widget only (1.2%), not a brand colour
- Product tiles bring all chroma (magenta, teal, orange, mint green) via photography

## Image Ratios
- Hero: 2:1 (1887x944 natural, 1440x720 rendered, full bleed)
- Feature / product: 1:1 (1000x1000 natural, 676x676 rendered)

## Component Tokens
- Border radius: 0px on buttons and images; 50% only on the accessibility widget
- Shadows: none
- Buttons: ghost, 1px solid border, about 144x40, uppercase 14px, same style in white (on photo) and black (on white)
- Grid: 2 columns, text column 328px, image column 676px, about 137px between; image alternates sides
- Dividers: one 1px grey rule at about y=1210; otherwise whitespace only
- Motion: 0.125s ease-in-out (height), 0.5s ease-in-out (background-color, fill, opacity); no transform animation observed
- :focus-visible present; reduced-motion media query not detected
- Text alignment: left everywhere except "Our Approach" block (centred); footer in 3 columns

---

# Taste DNA

### Product is the only colour
- **Trigger**: When the brand sells packaging in magenta, teal, orange and green and needs it to read on a screen
- **Decision**: Chose a pure white, black and one grey (#858585) interface with zero accent colour over a branded accent palette, so the product photos carry all the chroma
- **Reason**: A reader scanning for the coffee sees colour only where the coffee is; chrome that competes would dilute the one thing for sale
- **Evidence**: #FFFFFF is 98.8% of area; text colours only #000, #858585, #FFF; the only blue (#0000FF) is the 1.2% accessibility widget; no shadows; 0px radius on buttons and images

### Two typefaces, one weight
- **Trigger**: When the page needs hierarchy between labels, headings and reading text without bold weights
- **Decision**: Chose role-split by family, case and tracking (condensed grotesque uppercase vs book serif sentence case) over weight and size jumps
- **Reason**: Readers separate "where am I / what do I do" from "what do I read" instantly because the two voices look different, so nothing needs to shout
- **Evidence**: All 37 sampled weights are 400; GT America Condensed 14px uppercase with 2.1-2.2px tracking; GT Super Text 16px/22px with max-width 328px (about 38 characters per line); sizes 14, 16, 12, 22px dominate

### Full-bleed photo, text pinned to the grid
- **Trigger**: When the hero photo is busy (dark cherries, leaves, a hand) and text must stay legible
- **Decision**: Chose a dimmed full-width 2:1 photo with a small left-aligned text block on the 150px content edge over a centred headline with a large CTA
- **Reason**: The image shows the origin work and stays the subject; the copy shares the logo's left edge so the eye follows one vertical line
- **Evidence**: Hero 1440x720 starting at y=120 under a 120px nav; 22px white title, 16px white body; ghost button about 144x40 with 1px white border; logo, nav, hero text and footer all start at x=150

### Air instead of cards
- **Trigger**: When grouping an approach statement, a subscription offer and a spotlight product
- **Decision**: Chose 80-120px vertical gaps, one hairline rule and alternating text/image halves over cards, boxes and section background colours
- **Reason**: Large pauses make each block read as one idea, so the long page scans in three beats
- **Evidence**: Section margin-bottom 80px; section gaps 120px; footer margin-top 120px; cards: [] in DOM; 676x676 image beside a 328px text column, side alternating
