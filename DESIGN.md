---
name: MongKol Storefront
description: Crisp modern gallery monochrome design system for MongKol, a bilingual English and Khmer bird's nest and luxury gifting storefront.
colors:
  accent: "#000000"
  accent-strong: "#292929"
  accent-soft: "#f4f4f4"
  ink: "#111111"
  muted: "#616161"
  line: "#dedede"
  paper: "#ffffff"
  danger: "#ae3425"
  danger-strong: "#913c29"
  danger-soft: "#fff3f0"
  danger-line: "#e7b8ad"
  success: "#287447"
  success-soft: "#f1f8f3"
  success-line: "#c2dbc9"
  warning: "#725b00"
  warning-soft: "#fffbef"
  warning-line: "#dfd3a4"
  aba: "#21b9cd"
typography:
  display:
    fontFamily: "Manrope, Noto Sans Khmer, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(1.9rem, 3.6vw, 2.75rem)"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Manrope, Noto Sans Khmer, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "clamp(1.25rem, 2.4vw, 1.875rem)"
    fontWeight: 700
    lineHeight: 1.22
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Manrope, Noto Sans Khmer, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Manrope, Noto Sans Khmer, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "normal"
  body-sm:
    fontFamily: "Manrope, Noto Sans Khmer, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "normal"
  label:
    fontFamily: "Manrope, Noto Sans Khmer, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.72rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.1em"
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "normal"
rounded:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "56px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.accent-strong}"
    textColor: "{colors.paper}"
  button-outline:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.muted}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  button-destructive:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.paper}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "44px"
  card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "24px"
  product-card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "16px"
  input:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "12px 16px"
    height: "48px"
  badge-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.paper}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  badge-secondary:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  badge-success:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  badge-warning:
    backgroundColor: "{colors.warning-soft}"
    textColor: "{colors.warning}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  badge-destructive:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger-strong}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  dialog:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "32px"
    width: "512px"
  sheet:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    width: "430px"
---

# Design System: MongKol Storefront

## Overview

**Creative North Star: "The Crisp Modern Gallery"**

MongKol is a bilingual (English and Khmer) Cambodian storefront specializing in bird's nest — ready-to-drink bottled jars, hand-cleaned dried nests, and boxed luxury gift sets — with instant ABA KHQR checkout. The interface behaves like a quiet, sun-lit contemporary gallery: pure white walls, crisp black typography, hairline architectural dividers, and soft neutral plinths that let the warm amber glow of the jars and the gold-trimmed gift packaging supply all the color on the page.

Rather than relying on decorative gradients, ornamental borders, or loud promotional banners, MongKol builds luxury credibility through editorial hierarchy, generous breathing room, and tactile precision. Every screen balances high-trust commerce utility (clear variant selectors, tabular pricing, stock clarity, and frictionless KHQR payment sessions) with calm visual restraint.

**Key Characteristics:**
- **Pure monochrome chrome:** Black (`#000000`), near-black ink (`#111111`), cool-neutral plinths (`#f4f4f4`), hairlines (`#dedede`), and pure paper (`#ffffff`).
- **Editorial hierarchy over decoration:** Scale contrast, tight Latin display tracking, uppercase eyebrows, and crisp `1px` rules organize every view.
- **Bilingual parity:** First-class support for English (`Manrope`) and Khmer (`Noto Sans Khmer`) without layout breakage or cramped glyphs.
- **Flat-by-default confidence:** Cards sit flush on the page with hairline borders; shadows appear only on floating sheets and dialogs.

---

## Colors

A disciplined monochrome palette where neutral surfaces frame product photography and color appears strictly for semantic feedback or ABA KHQR payment recognition.

### Primary
- **Obsidian Accent** (`#000000` / `--color-accent`): Primary CTAs, active navigation indicators, promotion badges (`--color-sale`), text selection fills, and focus rings.
- **Charcoal Hover** (`#292929` / `--color-accent-strong`): Hover and pressed states for primary buttons and interactive links, preserving contrast without introducing hue.

### Neutral
- **Pure Paper** (`#ffffff` / `--color-paper`): Global page canvas, card bodies, dialogs, shopping bag drawer, and mobile bottom bar.
- **Gallery Ink** (`#111111` / `--color-ink`): Primary headings, product titles, prices, and body copy.
- **Graphite Muted** (`#616161` / `--color-muted`): Secondary descriptions, metadata, inactive navigation items, and helper copy (maintains WCAG AA contrast on `#ffffff` and `#f4f4f4`).
- **Gallery Plinth** (`#f4f4f4` / `--color-accent-soft`): Product image frames, category artwork tiles, form input fills, icon tiles, active nav pills, and skeleton shimmer bases.
- **Hairline Rule** (`#dedede` / `--color-line`): `1px` borders on cards, category tiles, dividers, header/footer boundaries, and outline buttons.

### Semantic & Payment
- **Crimson Danger** (`#ae3425` / `--color-danger`, strong `#913c29`, soft `#fff3f0`, line `#e7b8ad`): Destructive actions, out-of-stock or validation errors, and form invalid states.
- **Jade Success** (`#287447` / `--color-success`, soft `#f1f8f3`, line `#c2dbc9`): Paid order confirmations, KHQR payment received badges, and posted review confirmations.
- **Ochre Warning** (`#725b00` / `--color-warning`, soft `#fffbef`, line `#dfd3a4`): Pending payment alerts, low-stock warnings, and session notices.
- **ABA KHQR Teal** (`#21b9cd` / `--color-aba`): Reserved exclusively for ABA KHQR / Bakong payment cues and branding.

### Named Rules
- **The Product-Carries-Color Rule.** Never introduce decorative brand colors, tinted hero backgrounds, or gradient fills. Product photography and hero banners are the sole source of visual warmth.
- **The Semantic-Only Color Rule.** Red, green, amber, and ABA teal appear strictly for status communication or KHQR payment UI — never for general marketing accents or decorative icons.

---

## Typography

**Display & UI Font:** `Manrope` (weights `400`, `500`, `600`, `700`, `800`)
**Khmer Script Font:** `Noto Sans Khmer` (weights `400`, `500`, `600`, `700`)
**Fallback Stack:** `system-ui, -apple-system, 'Segoe UI', sans-serif`
**Order/Code Mono Font:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`

**Character:** `Manrope` delivers geometric clarity and refined editorial poise at display sizes while remaining crisp at `12px–14px` commerce labels. Paired with `Noto Sans Khmer`, English and Khmer copy share harmonious weight and x-height across navigation, product cards, and checkout.

### Hierarchy
- **Display / Page H1** (`600`, `clamp(1.9rem, 3.6vw, 2.75rem)` desktop / `clamp(1.5rem, 7vw, 2rem)` mobile, `line-height: 1.15`, `tracking: -0.02em`, `max-width: 680px`): Primary page titles and hero statements. Always use `text-wrap: balance`.
- **Headline / Section Title** (`700`, `clamp(1.125rem, 2vw, 1.5rem)`, `line-height: 1.25`, `tracking: -0.025em`): Homepage bands (`Best Sellers`, `Promotions`, `Browse Categories`, `Our Story`) and modal titles.
- **Title / Card Heading** (`600`, `1.25rem` on cards / `1rem` on product titles, `line-height: 1.35`, `tracking: -0.015em`): Auth cards, category tiles, and product names (reserve `min-height: 3em` on product cards so grid baselines align across 1- and 2-line titles).
- **Body** (`400`, `1rem`, `line-height: 1.6`, `color: #111111`): Product descriptions, reviews, policy copy, and form inputs (`1rem` minimum on inputs prevents iOS Safari auto-zoom). Keep narrative prose to `60–70ch`.
- **Label / Eyebrow** (`700`, `0.72rem`, `line-height: 1.2`, `tracking: 0.1em`, `uppercase`): Section eyebrows (`.eyebrow`), back links (`.back-link`), and micro-metadata.
- **Mono / Reference ID** (`600`, `1rem`, `font-mono`): Order numbers and verification references (`wrap-anywhere` enabled).

### Named Rules
- **The Khmer Script Parity Rule.** Always apply `:lang(km) { letter-spacing: normal; }`. Never apply negative display tracking or wide uppercase tracking to Khmer text, which breaks stacked consonant clusters and vowel marks.
- **The Tabular Pricing Rule.** Apply `tabular-nums` to every price, discount percentage, cart subtotal, quantity stepper, and KHQR payment amount so columns and live updates never jitter.

---

## Layout

MongKol uses a centered editorial container with disciplined responsive breakpoints and thumb-friendly mobile navigation.

- **Page Container (`.store-container`):** `max-width: 1280px`, centered with fluid horizontal gutters `padding-inline: clamp(1rem, 3vw, 2.5rem)`.
- **Breakpoints:**
  - `xs`: `480px` (`30rem`) — compact mobile adjustments
  - `sm`: `640px` — 3-column product grid, horizontal category tiles
  - `md`: `768px` — switch from mobile bottom nav to desktop top nav
  - `lg`: `1024px` — 4-column product grid, 3-column footer
  - `xl` header threshold: `1200px` — single-row desktop header (`logo | nav | search | actions`)
- **Product Grid (`.store-product-grid`):** `2` columns on mobile (`1rem` gap, `0.625rem` under `360px`), `3` columns at `>=640px` (`1.25rem` gap), `4` columns at `>=1024px`. Supports a single-column horizontal **List View** (`.store-product-list`) where the image occupies `32%` (`max-width: 220px`).
- **Category Grid (`.store-category-grid`):** `repeat(auto-fit, minmax(min(100%, 22rem), 1fr))` horizontal split tiles (`11rem` square art + content) on desktop; `2`-column stacked vertical tiles (`0.75rem` gap) below `640px`.
- **Vertical Rhythm:** `1rem–1.5rem` between related elements inside cards; `3.5rem–5rem` (`pb-14 md:pb-20`) bottom page breathing room.
- **Mobile Safe Areas:** Reserve `calc(4rem + env(safe-area-inset-bottom))` bottom padding globally on `<768px` for the fixed bottom nav, expanding to `calc(11rem + env(safe-area-inset-bottom))` when the sticky product detail purchase bar (`.store-detail-purchase`) is active.

---

## Elevation & Depth

MongKol follows a **flat-by-default, hairline-framed** depth model. Depth is communicated first by `1px solid #dedede` structural borders and `#f4f4f4` tonal insets rather than drop shadows. Shadows are reserved strictly for focal overlays that detach from the document flow.

### Shadow Vocabulary
- **Auth Card Lift** (`box-shadow: 0 12px 40px rgb(0 0 0 / 4%)`): Subtle ambient separation for centered authentication cards (`.store-auth-card`).
- **Overlay & Drawer Elevation** (`box-shadow: 0 24px 100px rgb(0 0 0 / 12%)`): Modal dialogs (`DialogContent`) and the slide-over shopping bag sheet.
- **Modal Backdrop** (`background: rgb(17 17 17 / 35%)` with `backdrop-blur-sm` on centered dialogs; no blur on side sheets): Dims the storefront cleanly without heavy blackouts.

### Named Rules
- **The Hairline-First Rule.** Product cards, category tiles, and content sections never use drop shadows at rest or hover. Interactive hover is signaled by sharpening the `1px` border from `#dedede` to `#000000` over `180ms`.

---

## Shapes

Architectural, friendly-crisp radii scale proportionally with container size so nested elements remain concentric.

- **Nav Pills & Small Controls:** `0.5rem` (`8px` / `rounded-lg`) for nav links and small utility icons.
- **Buttons, Inputs & Search Bar:** `0.75rem`–`0.875rem` (`12px–14px` / `rounded-xl`) for primary tactile controls, inputs, and `.store-icon-tile`.
- **Cards, Tiles & Product Plinths:** `1rem` (`16px` / `rounded-2xl`) for `Card`, `.store-product-card`, `.store-category-tile`, and summary panels.
- **Auth Cards & Modal Dialogs:** `1.5rem` (`24px` / `rounded-3xl`) for `.store-auth-card` and centered `DialogContent`.
- **Badges & Checkout Completion CTAs:** `9999px` (`rounded-full`) for `Badge` pills, circular close icons, and full-width order-completion actions.
- **Media Ratios:** `1:1` square plinths for product cards and category art (`padding: 1rem` desktop, `0.5rem` mobile on `#f4f4f4`); `16:9` aspect ratio (`rounded-2xl`) for homepage hero banners.

---

## Components

Every component is **tactile, monochrome, and high-contrast**, built on `reka-ui` primitives and Tailwind CSS v4 tokens with `44px` (`min-h-11`) minimum touch targets.

### Buttons
- **Shape:** `rounded-xl` (`12px`), `min-h-11` (`44px`) default, `min-h-12` (`48px`) large, `size-11` (`44x44px`) icon-only.
- **Primary (`default`):** `#000000` fill, `#ffffff` text, `font-semibold text-sm`. Hover shifts to `#292929`. Press scales subtly (`active:scale-[0.98]`, `150ms`).
- **Secondary (`outline`):** `#ffffff` fill, `1px solid #dedede` border, `#111111` text; hover fills `#f4f4f4`.
- **Ghost (`ghost`):** Transparent fill, `#616161` text; hover fills `#f4f4f4` with `#111111` text.
- **Destructive (`destructive`):** `#ae3425` fill, `#ffffff` text; hover shifts to `#913c29`.
- **Focus:** `2px` solid `#000000` focus ring with `2px–3px` offset (`focus-visible` only).

### Badges & Status Chips
- **Style:** Full pill (`rounded-full`), `px-3 py-1`, `text-xs font-semibold`, `1px` border.
- **Variants:**
  - `default` / `sale`: Solid `#000000` fill, `#ffffff` text (used for Promotions and Best Seller tags).
  - `secondary`: `#f4f4f4` fill, `#111111` text (neutral counts and labels).
  - `outline`: `#ffffff` fill, `#dedede` border, `#616161` text.
  - `success` / `warning` / `destructive`: Soft tinted surface (`#f1f8f3` / `#fffbef` / `#fff3f0`) with matching semantic border and high-contrast text.

### Cards & Product Cards
- **Base Card:** `rounded-2xl`, `border border-line`, `bg-paper`, internal padding `p-5 sm:p-6`.
- **Product Card (`.store-product-card`):** Vertical flex column with `1:1` `#f4f4f4` image plinth (`object-contain` photography so glass jars and gift boxes are never awkwardly cropped), `1rem` body padding (`0.75rem` mobile), title (`min-height: 3em`), inline variant pills, tabular price block (with strikethrough original price on active promotions), and bottom-aligned purchase action (`margin-top: auto`).
- **Hover State:** Border transitions from `#dedede` to `#000000` (`180ms`); no lift shadow or card bounce.

### Inputs & Search
- **Style:** Borderless-at-rest soft fill (`bg-accent-soft` `#f4f4f4`), `rounded-xl`, `min-h-12` (`48px`), `px-4 py-3`, `text-base` (`16px`), muted placeholder (`text-muted/75`).
- **Focus:** Surface brightens to `#ffffff` (`bg-paper`) with `ring-2 ring-ink/65` (`200ms cubic-bezier(0.2, 0.7, 0.2, 1)`).
- **Invalid State:** `aria-invalid="true"` switches surface to `#fff3f0` with `1px` `#e7b8ad` ring.
- **Header Search (`.store-header-search`):** `rounded-[0.875rem]` pill-like container on `#f4f4f4` with `44x44px` submit button and `2px` solid `#000000` `:focus-within` outline.

### Navigation
- **Desktop Header (`.store-header-inner`):** Two-row layout at `768px–1199px` (brand + search + actions on row 1, centered nav links on row 2); single-row 4-column grid at `>=1200px`. Active links receive `#000000` text, `font-semibold`, and `#f4f4f4` pill background.
- **Mobile Bottom Nav (`BottomNav.vue`):** Fixed 4-column grid (`Home`, `Products`, `Promotions`, `Profile`) on `<768px`, `border-t border-line`, `bg-paper`, `min-h-16` touch targets, `pb-[env(safe-area-inset-bottom)]`. Hidden on Product Detail pages where the sticky purchase bar takes priority.
- **Footer (`StoreFooter.vue`):** `border-t border-line bg-paper`, brand lockup, social icon tiles (`44x44px` on `#f4f4f4`), **ABA KHQR / Bakong** trust badge, quick links, and store policies.

### Signature Components
- **Shopping Bag Drawer (`ShoppingBag.vue` + `DialogContent :sheet="true"`):** Right-anchored `430px` full-height white sheet with `1px` left hairline border, cart lines grouped by product variant, stock warnings, tabular subtotal, and sticky checkout CTA.
- **KHQR Payment Session & Order Complete Dialog (`OrderCompleteDialog.vue`):** Centered `rounded-3xl` dialog (`max-w-lg`) featuring subtle vertical step transitions (`payment-step`, `220ms`, `10px` translateY), a `Jade Success` pill badge, `#f4f4f4` tinted summary box with `tabular-nums` amount paid and `font-mono` order number, and `rounded-full` primary `56px` (`min-h-14`) completion CTAs.

---

## Do's and Don'ts

### Do:
- **Do** keep chrome strictly monochrome (`#ffffff`, `#f4f4f4`, `#dedede`, `#616161`, `#111111`, `#000000`) so bird's nest photography and gift boxes command attention.
- **Do** use `Manrope` for Latin and `Noto Sans Khmer` for Khmer, and always preserve `:lang(km) { letter-spacing: normal; }`.
- **Do** enforce `44px` (`min-h-11`) minimum touch targets on all buttons, nav links, icon tiles, and footer links, and `16px` (`text-base`) minimum font size on form inputs.
- **Do** use `tabular-nums` for all prices, discounts, quantities, and totals, and `font-mono` for order numbers.
- **Do** use canonical domain terminology from `GLOSSARY.md`: **Hero banner** (not slider/billboard), **Best seller** (not trending/popular item), **Promotion** (not sale/deal/offer), **Cart line**, and **KHQR payment session**.
- **Do** honor `prefers-reduced-motion: reduce` on all card border transitions, button press scales, gallery fades (`800ms`), and payment step transitions (`220ms`).

### Don't:
- **Don't** add decorative drop shadows, colored gradients, or glowing accents to product cards, category tiles, or buttons.
- **Don't** use red, green, amber, or ABA teal (`#21b9cd`) for non-semantic decoration; `#21b9cd` belongs exclusively to ABA KHQR payment contexts.
- **Don't** crop glass bird's nest jars or boxed gift sets aggressively with `object-cover` inside product plinths — frame them with `object-contain` and breathing room on `#f4f4f4`.
- **Don't** apply negative `letter-spacing` or `uppercase` transforms to Khmer (`km`) text.
- **Don't** render a floating bottom nav bar on top of the mobile Product Detail sticky purchase bar.
