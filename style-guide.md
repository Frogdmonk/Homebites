# HomeBite — Style Guide (v1)

> Step 3 output. Builds on [spec.md](spec.md) (which wins on behaviour) and CLAUDE.md Part F (palette A).
> Visual preview with every component and the sample screen: [brand/style/preview.html](brand/style/preview.html).
> Brand assets: logo in [brand/logo/](brand/logo/), mascot Kutti in [brand/mascot/](brand/mascot/).
> Units are **dp** (React Native density-independent pixels). Design width = **360 dp** (small budget Android), must also hold at 320 dp.

---

## 1. Principles

1. **Readable in sunlight.** Light theme only in v1, high contrast, no thin grey text, nothing under 14 dp that someone has to read.
2. **Big thumbs.** Every tap target is at least **48 × 48 dp**. Primary actions sit in the bottom half of the screen.
3. **Food marks are sacred.** The green veg / brown non-veg marks appear on every meal and nothing else in the app uses those two colours.
4. **Homely, not corporate.** Rounded shapes, warm cream background, light emoji in copy (🍱 ❤️ 🌱 🍗).
5. **Feels like a fresh food delivery app.** Food first: big appetising dish photos, clear "what's in the box", price/value, and who cooked it. "Healthy" means real home food, light on oil, made today. No salads-and-diet look, no calorie shaming.
6. **Kutti is the guide everywhere.** He greets, explains, reminds, celebrates and apologises, on every screen (see §7).
7. **The server's clock is the truth.** Countdowns and locks always show IST server time. The UI never pretends an order is saved before the server says so.

---

## 2. Colour tokens

> **Colour v2 (3 Dec 2026) wins over the older values below.** Source of truth: `app/src/theme/tokens.ts`.
>
> **Rule: calm canvas, one voice, one spark (60 / 30 / 10).** The canvas and white cards carry the screen. Aubergine is the *one voice*: actions, links, selection and hero cards only, never body text or prices. Turmeric is the *spark*: Kutti, stars, "Kutti's pick", progress, and at most one hero button per screen; never text on a light background. Veg green and non-veg brown appear **only** on food marks and the meal donut. Status colours never look like food.
>
> | Role | Token | Hex | On | Contrast |
> |---|---|---|---|---|
> | Canvas | `cream` | `#F8F5F0` | — | — |
> | Card | `surface` | `#FFFFFF` | — | — |
> | Panel in a card | `surface2` | `#F4F0EA` | — | — |
> | Fill (inputs, tracks, chips) | `fill` / `fillStrong` | `#F1ECE4` / `#E5DED3` | — | — |
> | Hairline | `separator` / `line` | `rgba(30,22,32,.10)` / `#E6DFD5` | — | — |
> | Main text, headings, prices | `ink` | `#1E1620` | canvas | 16.2 : 1 |
> | Secondary text | `muted` | `#615A66` | canvas / card | 6.1 / 6.6 : 1 |
> | Tertiary (icons, large text only) | `faint` | `#8A8290` | card | 3.7 : 1 |
> | Primary (actions) | `aub` (+ `aub50…aub700`) | `#4A2545` | white text on it | 12.8 : 1 |
> | Accent (spark) | `tur` | `#F2A900` | ink text on it | 8.8 : 1 (never text on canvas: 1.85) |
> | Success | `ok` on `ok100` | `#0F6B63` on `#E7F3F1` | — | 5.6 : 1 |
> | Warning | `warn` on `warn100` | `#9A3412` on `#FFF1E6` | — | 6.6 : 1 |
> | Error | `bad` on `bad100` | `#B42318` on `#FEF0EE` | — | 5.9 : 1 |
> | Veg mark / text | `veg` / `vegText` | `#1A8F3C` / `#156B2F` | card | 6.6 : 1 (text) |
> | Non-veg mark | `nv` | `#7A3E12` | card | 8.3 : 1 |
>
> **Hero gradient:** `GRAD.hero` (`#62335B → #4A2545 → #2C1229`) with `HERO_EDGE` (1 px white at 8 %), only for the menu-ready card, balances and order headers.
> **Elevation:** `e1` = a hairline for cards and grouped lists; `e2` = raised (primary buttons, key cards); `e3` = floating and hero. Lists don't cast shadows.
> **Dark mode (3 Dec 2026):** the same roles, a second palette, chosen in Profile / Kitchen → Appearance (System · Light · Dark; System follows the phone).
>
> | Role | Light | Dark | Dark contrast |
> |---|---|---|---|
> | Canvas | `#F8F5F0` | `#0F0B10` (warm aubergine-black) | — |
> | Card (`surface`) | `#FFFFFF` | `#1B151C` | — |
> | Main text (`ink`) | `#1E1620` | `#F4EEF3` | 17 : 1 |
> | Secondary (`muted`) | `#615A66` | `#B7ADB9` | 9 : 1 |
> | Brand fill (`aub`, white text on it) | `#4A2545` | `#6B3563` | 9.1 : 1 |
> | Brand text / links (`tint`) | `#4A2545` | `#D9A5CC` | 9.5 : 1 |
> | Text on turmeric (`onTur`) | `#1E1620` | `#1E1620` | 8.8 : 1 |
> | Success / warning / error | teal / burnt orange / red | `#5CC8B9` / `#F5A26A` / `#FF8B80` on deep tints | 7.0 / 7.4 / 7.1 : 1 |
> | Veg / non-veg marks | `#1A8F3C` / `#7A3E12` | `#3FBF63` / `#C9824B` | — |
>
> Code rule: read colours at render time (`C.x`), use `aub` for fills and `tint` for brand-coloured text/icons/outlines, `surface` for card backgrounds (never `white`), and `onTur` for text on turmeric.

### Original values (v1, kept for reference)

### 2.1 Brand
| Token | Hex | Use |
|---|---|---|
| `aubergine` | `#4A2545` | Primary: buttons, headings, links, selected states, logo house |
| `aubergine-700` | `#36182F` | Primary pressed |
| `aubergine-100` | `#F3E9F1` | Selected tint, "New Enquiry" label, info banners |
| `turmeric` | `#F2A900` | Accent fills: accent button, highlights, badges, Kutti's apron. **Never text on cream/white** |
| `turmeric-100` | `#FDF0CC` | Free-meal chip, gentle warnings |
| `cream` | `#FFF8EC` | App background |

### 2.2 Neutrals
| Token | Hex | Use |
|---|---|---|
| `surface` | `#FFFFFF` | Cards, sheets, inputs |
| `surface-2` | `#FBEFDC` | Sunken areas, unselected chips, segmented control track |
| `ink` | `#2A1A2B` | Body text, text on turmeric |
| `ink-muted` | `#6A5568` | Secondary text, captions, placeholder (≥ 5.9:1 everywhere it's used) |
| `line` | `#EADBC6` | Card borders and dividers (decorative, never the only signal) |
| `disabled-bg` / `disabled-text` | `#EFE6EC` / `#8C7A8A` | Disabled controls |

### 2.3 Semantic (separate from the brand accent)
| Token | Hex | Tint (`-100`) | Use |
|---|---|---|---|
| `success` | `#1D6E45` | `#E1F3E8` | Delivered, Active, payment received |
| `warning` | `#7A4A00` | `#FDF0CC` | Payment not finished, < 60 min to cutoff |
| `danger` | `#A8231B` | `#FBE6E3` | Failed delivery, errors, < 10 min to cutoff, destructive actions |

> Success green is deliberately darker and bluer than the veg mark green so the two are never confused.

### 2.4 Food marks (reserved — use nowhere else)
| Token | Hex | Use |
|---|---|---|
| `veg-mark` | `#1A8F3C` | Veg symbol: green square outline + filled circle |
| `veg-text` | `#156B2F` | The word "VEG" next to the mark |
| `nonveg-mark` / `nonveg-text` | `#7A3E12` | Non-veg symbol: brown square outline + filled triangle (current FSSAI style), and the word "NON-VEG" |

### 2.5 Rules
- Aubergine on cream is **12.12:1** (CLAUDE.md's 12.8:1 is the figure on pure white, 12.79:1).
- Turmeric text is allowed **only on aubergine** (6.37:1), for example "Bite" in the dark logo or a price highlight on the aubergine header.
- Text on turmeric is always `ink` (8.16:1).
- Colour is never the only signal: every status also has an icon or a word.

---

## 3. Contrast table (WCAG 2.1 AA)

Normal text needs 4.5:1, graphics and UI parts need 3:1. Calculated with the WCAG relative-luminance formula.

| Text / graphic | Background | Ratio | AA | Where |
|---|---|---|---|---|
| ink `#2A1A2B` | cream `#FFF8EC` | 15.53:1 | Pass | Body text |
| ink `#2A1A2B` | surface `#FFFFFF` | 16.39:1 | Pass | Body text on cards |
| ink `#2A1A2B` | surface-2 `#FBEFDC` | 14.43:1 | Pass | Text on chips |
| ink-muted `#6A5568` | cream `#FFF8EC` | 6.39:1 | Pass | Secondary text |
| ink-muted `#6A5568` | surface `#FFFFFF` | 6.75:1 | Pass | Secondary text on cards |
| ink-muted `#6A5568` | surface-2 `#FBEFDC` | 5.94:1 | Pass | Secondary on chips |
| aubergine `#4A2545` | cream `#FFF8EC` | 12.12:1 | Pass | Headings, links |
| aubergine `#4A2545` | surface `#FFFFFF` | 12.79:1 | Pass | Headings on cards |
| aubergine `#4A2545` | surface-2 `#FBEFDC` | 11.26:1 | Pass | Selected chip text |
| white `#FFFFFF` | aubergine `#4A2545` | 12.79:1 | Pass | Primary button label |
| white `#FFFFFF` | aubergine-700 `#36182F` | 15.81:1 | Pass | Primary button pressed |
| cream `#FFF8EC` | aubergine `#4A2545` | 12.12:1 | Pass | Text on aubergine header |
| turmeric `#F2A900` | aubergine `#4A2545` | 6.37:1 | Pass | Accent text on aubergine only |
| ink `#2A1A2B` | turmeric `#F2A900` | 8.16:1 | Pass | Accent button label |
| ink `#2A1A2B` | turmeric-100 `#FDF0CC` | 14.45:1 | Pass | Free-meal chip |
| aubergine `#4A2545` | aubergine-100 `#F3E9F1` | 10.80:1 | Pass | Selected / New Enquiry |
| success `#1D6E45` | surface `#FFFFFF` | 6.23:1 | Pass | Success text |
| success `#1D6E45` | success-100 `#E1F3E8` | 5.40:1 | Pass | Active / Delivered label |
| warning `#7A4A00` | warning-100 `#FDF0CC` | 6.60:1 | Pass | Payment pending label |
| danger `#A8231B` | surface `#FFFFFF` | 7.19:1 | Pass | Error text |
| danger `#A8231B` | danger-100 `#FBE6E3` | 6.00:1 | Pass | Failed / urgent label |
| white `#FFFFFF` | danger `#A8231B` | 7.19:1 | Pass | Destructive button |
| veg-text `#156B2F` | cream / surface | 6.26 / 6.61:1 | Pass | "VEG" |
| nonveg-text `#7A3E12` | cream / surface | 7.88 / 8.32:1 | Pass | "NON-VEG" |
| veg-mark `#1A8F3C` | surface `#FFFFFF` | 4.17:1 | Pass (3:1 graphic) | Veg symbol |
| nonveg-mark `#7A3E12` | surface `#FFFFFF` | 8.32:1 | Pass (3:1 graphic) | Non-veg symbol |
| disabled-text `#8C7A8A` | disabled-bg `#EFE6EC` | 3.27:1 | Exempt (kept ≥ 3:1) | Disabled controls |
| ~~turmeric~~ `#F2A900` | ~~cream~~ `#FFF8EC` | 1.90:1 | **Fail: never use** | — |
| ~~turmeric~~ `#F2A900` | ~~white~~ `#FFFFFF` | 2.01:1 | **Fail: never use** | — |

---

## 4. Typography: three voices

A premium food brand reads like a good menu card: an elegant face for the food, a clean modern face for everything you tap, and Kutti's own friendly voice.

| Voice | Font (Expo package) | Use | Tamil |
|---|---|---|---|
| **Food & big moments** | **Fraunces** 600, Soft 100 (`@expo-google-fonts/fraunces`, or the bundled "72pt Soft" static files) | Dish names, screen titles, the user's name, stats numbers, the chef's quote (italic) | **Anek Tamil** 600 |
| **Interface** | **Plus Jakarta Sans** 500/600/700/800 (`@expo-google-fonts/plus-jakarta-sans`) | All UI text: buttons, labels, body, chips, prices | **Anek Tamil** 500/600 |
| **Kutti speaking** | **Baloo 2** 600/700 (`@expo-google-fonts/baloo-2`) | Anything Kutti says (guide lines, "Great pick!", toasts), and the logo wordmark | **Baloo Thambi 2** (same family) |

- Fraunces' "Soft" setting rounds its serifs, so it matches the rounded logo and Kutti and doesn't feel stiff or corporate.
- Plus Jakarta Sans is crisp at 14 dp on budget screens and has tabular numbers for money (`fontVariant: ['tabular-nums']`).
- Kutti always speaks in Baloo 2, so the user can tell at a glance that a line is from him.
- Load only the weights listed (about 7 files, ~550 KB) with `useFonts` behind the splash screen.

**Type scale (dp, line height)**

| Token | Size / line | Font | Use |
|---|---|---|---|
| `display` | 32 / 38 | Fraunces 600 | Big moments: "Order confirmed!" |
| `name` | 28 / 31 | Fraunces 600 | The user's name in the Home header |
| `h1` | 24 / 28 | Fraunces 600 | Screen titles: "What's for lunch, Rahul?" |
| `dish` | 23 / 26 | Fraunces 600 | Dish name on the food photo (white) |
| `h2` | 19 / 24 | Fraunces 600 | Section titles: "Your HomeBite", "This week" |
| `title` | 16 / 22 | Jakarta 700 | Card titles, list item titles |
| `body` | 16 / 24 | Jakarta 500 | Default text |
| `kutti` | 16 / 22 | Baloo 2 600–700 | Kutti's lines |
| `small` | 14 / 20 | Jakarta 600 | Secondary text, chip labels (minimum readable size) |
| `caption` | 12.5 / 18 | Jakarta 700, +0.08 em, uppercase | Eyebrows like "TOMORROW · MON 1 DEC" only |

- Respect the phone's font size setting. Cap growth at `maxFontSizeMultiplier={1.4}` on tight components (chips, tab labels), and let everything else wrap.
- Never truncate dish names. Wrap to 2 lines, then the card grows.
- Money is always written `₹479` (no decimals when whole), `₹101.80` when not.

---

## 5. Spacing, radius, elevation

**Spacing (4 dp grid):** `xs 4 · sm 8 · md 12 · lg 16 · xl 20 · 2xl 24 · 3xl 32 · 4xl 40`
- Screen side gutter **16**. Gap between cards **12**. Card padding **16**. Section gap **24**.
- Bottom action bar: 16 padding + safe-area inset.

**Corner radius:** `sm 10` (chips, inputs) · `md 16` (buttons, small cards) · `lg 20` (meal cards, sheets) · `xl 28` (hero panels) · `pill 999` (tags, countdown)

**Elevation:** shadows are soft and warm (aubergine-tinted), and cards *also* get a 1 dp `line` border because shadows disappear in sunlight.

| Token | iOS shadow | Android `elevation` | Use |
|---|---|---|---|
| `e0` | none | 0 | Flat sections |
| `e1` | 0 1 2 · rgba(74,37,69,0.08) | 1 | Cards |
| `e2` | 0 4 12 · rgba(74,37,69,0.12) | 4 | Selected meal card, sticky bars |
| `e3` | 0 12 28 · rgba(74,37,69,0.18) | 10 | Bottom sheets, dialogs |

---

## 6. Components

All components exist in the preview page with their states. Sizes are for 360 dp.

### 6.1 Buttons
| Variant | Look | Use |
|---|---|---|
| Primary | aubergine fill, white label, radius 16, height **52** | One per screen: Confirm, Subscribe, Save |
| Accent | turmeric fill, ink label | Money and joy moments: Pay now, Claim free meal |
| Secondary | white fill, 2 dp aubergine border, aubergine label | Second choice: Cancel · full refund, Change address |
| Text | aubergine label, no fill, min 48 tall | Low-priority links |
| Destructive | danger fill, white label | Mark delivery failed (refunds), Close kitchen (owner) |

States: **pressed** = darker fill (`aubergine-700`) + scale 0.98 for 100 ms · **disabled** = `disabled-bg` + `disabled-text`, with the reason in a line below ("Opens at 7 PM") · **loading** = spinner replaces the icon, label stays, button keeps its width.

### 6.2 Food mark
A 16 dp square with a 2 dp outline in the mark colour and a filled shape inside (veg: circle, non-veg: triangle pointing up). It always sits **before** the dish name and is followed by the word VEG / NON-VEG (or the dish type: CHICKEN, FISH, EGG) in `caption` style in the matching text colour. Minimum size 14 dp.

### 6.3 Food card (choose tomorrow)
The main card of the app, in the style of a food delivery app.
- White card, radius 22, `e1` + line border, full width, image on top, no padding around the image.
- **Photo** 16:10, full bleed, owner-uploaded per dish (`dishes.photo_url`). Until a photo exists: the illustrated steel-thali placeholder for that category. Lazy-loaded with a cream shimmer, cached on the phone.
- **On the photo:** white pill top-left with the food mark + type (VEG / NON-VEG · CHICKEN); aubergine "Fresh today" pill top-right; turmeric check badge (34 dp) bottom-right when selected.
- **Body** (padding 12/14): dish name `h2` (wraps), "what's in the box" in `small` ink-muted ("Steamed rice • Home-style chicken curry • Boiled egg").
- **Facts row** (chips, all optional, owner-entered): approx. kcal ("≈ 620 kcal"), spice (Mild / Medium / Spicy), portion ("Full meal"), and "Your usual" on their usual meal.
- **Price line** (dashed divider above):
  - Paid meal: the price in Fraunces 23 aubergine (**₹119**) + "Delivery free · pay by UPI" (or the area's delivery charge).
  - Free first meal: **"FREE first meal"** (aubergine) + "Worth ₹119".
- **Order button** on the right of the price line, 44 dp: "Order · ₹119" (aubergine-100). Tapping the card or the button goes to **Checkout**.
- **Unavailable** (sold out, closed): photo greyed (65 % grayscale), no "Fresh today", price line replaced by 🔒 and the reason. Not tappable.
- **Once ordered:** Home replaces the cards with the **booked card** (thumbnail, dish, date/slot, "✓ ₹119 paid · UPI", Cancel · full refund until 9 PM, Receipt). After 9 PM the cancel button becomes "🔒 Locked at 9 PM".
- Tapping the photo opens **Dish details** (bottom sheet): bigger photo, full description, what's in the box, allergens, chef, and "Order · ₹119".

**Cancellation rule line** under the cards: "Order and pay by 9 PM. Changed your mind? Cancel before 9 PM and you get a full refund to your UPI."

### 6.4 Countdown to cutoff
Pill under the header showing **server** time to 9 PM IST.
| Time left | Style | Text |
|---|---|---|
| > 60 min | `aubergine-100` fill, aubergine text, clock icon | "Order closes in 2 h 14 min · 9 PM" |
| ≤ 60 min | `turmeric` fill, ink text | "Closing soon · 42 min left" |
| ≤ 10 min | `danger-100` fill, danger text, pulsing dot | "Last 8 minutes!" |
| After cutoff | `success-100` fill, success text, lock icon | "Orders closed · yours is confirmed" |
| Kitchen closed | `surface-2` fill, ink-muted text | "Kitchen closed tomorrow (Pongal)" |
Updates once a minute (once a second only in the last 10 minutes). Announces changes to screen readers at 60 and 10 minutes only.

### 6.5 Checkout & payment
- **Checkout:** booked-style dish row, delivery address (Change), slot segmented control, bill (meal, delivery, **To pay** in Fraunces), cancellation rule, Kutti bubble, sticky **accent** button "🔒 Pay ₹119 with UPI" + "Secure payment by Razorpay · HomeBite never sees your UPI PIN".
- **Payment page** (Razorpay, in the in-app browser): amount card (aubergine gradient, ₹119.00, link expiry countdown in turmeric), UPI app rows 56 dp, "enter UPI ID" field.
- **Confirming:** Kutti thinking + spinner + "Confirming your payment…" until the order turns confirmed (1–3 s).
- **Failed:** Kutti oops, "No money was taken", Try again (accent) / Pay later. **Late payment:** Kutti surprised, "refunded automatically".

### 6.5a Quantity, cart & location
- **Quantity stepper** on food cards and in the cart: aubergine pill, − / + targets 40–48 dp, count in 800 weight. A card with quantity > 0 gets the selected outline and a turmeric "2×" badge on the photo. "＋ Add" (aubergine-100) when it's not in the cart.
- **Cart bar:** floating aubergine bar above the tab bar, "3 meals · ₹342 · incl. ₹15 delivery" + turmeric "View cart ›". Appears as soon as one meal is added.
- **Delivering-to bar** (glass, in the Home header): pin icon, "Delivering to · Work · Elnet Software City", chevron → saved addresses.
- **Location picker:** full-width OpenStreetMap map (free, no Google billing; "© OpenStreetMap contributors" credit always visible), fixed centre pin (aubergine teardrop with turmeric dot and ground shadow), tooltip "Move the map to your exact gate or tower", search field on top, "Use my current location" pill bottom-right, white sheet overlapping the map: address, distance chip, delivery-charge chip, Confirm. Outside range: grey pin, "outside our 5 km range" chip, Kutti surprised, "Save anyway".
- **Address card / saved address:** mini map with pin + label (Home / Work / Other) + details + distance + charge; selected = aubergine outline + turmeric tick; out of range = grey "Outside range" label.
- **Payment choice:** two large radio rows, Google Pay and PhonePe (generic letter tiles, not their logos), then "Other UPI app or UPI ID". The sticky button names the chosen app: "🔒 Pay ₹342 with Google Pay".
- **Owner delivery map:** numbered aubergine pins in delivery order, turmeric kitchen pin; list rows with the same numbers, Navigate (opens the Google Maps app at the exact coordinates via a free link), Delivered, Problem.
- **To-verify card (owner):** turmeric outline, order, timeline of what happened, Call / WhatsApp, then **Refund ₹134** · Part · No refund.

### 6.6 Order & payment status chips
Pill, radius 999, height 30, `small` 700 with an icon.
| State | Style |
|---|---|
| Paid | `success-100` / success + tick: "₹119 paid · UPI" |
| Payment not finished | `warning-100` / warning + clock |
| Free meal | `turmeric-100` / ink + gift: "FREE first meal" |
| Refund on the way | `aubergine-100` / aubergine |
| Refunded | `success-100` / success + tick |
| Expired (never paid) | `surface-2` / ink-muted: "Expired · not charged" |

### 6.7 Label + secondary tag (customer status, owner screens)
Main label = filled pill (`small` 700). Secondary tag = outlined pill, 1.5 dp border, `small` 600.
| Main label | Fill / text |
|---|---|
| Active | success-100 / success |
| Free Meal | turmeric-100 / ink |
| New Enquiry | aubergine-100 / aubergine |
| Inactive | surface-2 / ink-muted |
Secondary tags: "Payment not finished" · "Refund pending" · "Ordered for tomorrow ✓" · "Free meal tomorrow". Example: **Active** + `Refund pending`.

### 6.8 Notification item (inbox)
Row min height 72, padding 16. Left: 40 dp circle with the type icon (menu 🍱, confirmed ✅, payment ₹, credit, closure, feedback ⭐) on `aubergine-100`. Middle: title (`title`) + body (`small`, 2 lines max, tap to expand) + time ("8:30 PM", "Yesterday"). **Unread:** 8 dp aubergine dot on the right + title in 800. Swipe is not required (budget phones). "Mark all read" is a text button at the top.

### 6.9 Empty state with Kutti
Centered column: Kutti at 120 dp tall (state chosen by context), title `h2`, one line of `body` ink-muted, optional primary button.
| Screen | Kutti state | Copy |
|---|---|---|
| No menu yet | thinking | "Tomorrow's menu comes out at 7 PM." |
| Inbox empty | happy | "All caught up!" |
| No orders yet | sad | "No orders yet. Tomorrow's menu comes out at 7 PM. Your first lunch is free!" |
| Order cancelled | winking | "Cancelled. Your ₹119 refund is on the way." |
| Error / offline | oops | "Couldn't load. Check your internet and try again." + Retry |

### 6.10 Kutti guide bubble
Kutti (full body, 58 dp wide, state chosen by context) beside a white speech bubble (radius 18/18/18/6, the small corner pointing at him). Bubble: one bold line (`title`), one helper line (`small` muted), and an optional chip or countdown. Used at the top of Home and wherever the app needs to explain something (payments, refunds, closures). Max one bubble per screen.

### 6.11 Chef card
White card, 52 dp round avatar (chef photo, or the logo mark until there is one) with a turmeric ring, "Cooked by Chef ___" (`title`), "Home chef · HomeBite Kitchen" (`small`), and the average rating pill (★ 4.8, from feedback) on the right. Shown on Home under the food cards and in Dish details.

### 6.12 This week strip
Horizontal row of 66 dp rounded dish thumbnails, Mon–Fri, each with its food mark, day and status ("Ordered", "Confirmed", "Delivered", "Cancelled", or the dish name when the menu isn't out yet). Tomorrow has an aubergine ring. Future days without a published menu are faded. Tap → My orders.

### 6.13 Also standard
Inputs: height 52, radius 10, 1.5 dp `line` border, focused = 2 dp aubergine, error = 2 dp danger + message below. **Bottom tab bar:** Home, My week, **Kutti** (centre: 60 dp turmeric circle with Kutti's face, raised 24 dp; opens "Kutti's corner": today's status, tips, help, and the notifications inbox), Payments, Profile. 64 tall + safe area, active = aubergine icon + label + 4 dp turmeric indicator. Unread notifications show as a red dot on Kutti and on the bell in the Home header. Toasts: ink background, white text, bottom, 3 s, with Kutti's face on the left.

---

## 7. Kutti (mascot) usage

Kutti is used **everywhere**: he is the app's voice. Three sizes:
| Size | Crop | Where |
|---|---|---|
| **Face avatar** 40–60 dp | `viewBox 108 104 184 200` in a turmeric-ringed circle | Home header greeting, centre tab button, toasts, notification icons, chat-style tips |
| **Guide** 56–96 dp full body | full | Guide bubbles, saved/confirmed bars, list headers |
| **Hero** 120–200 dp full body | full | Onboarding, empty states, order confirmed, payment received, celebrations, errors |

**Where he appears (customer):** onboarding (welcome, waving) · sign-in (thinking while the OTP loads) · registration (happy on each step) · free meal (excited) · Home (face greeting + Kutti's line in the header, "Booked!" when paid) · checkout (happy "Almost there") · payment (thinking while confirming, oops if it fails, surprised for a late payment) · order confirmed (order-confirmed + confetti) · My orders (cooking in the morning, winking on a refund, sad when empty) · receipt (thank you when refunded) · kitchen closed (surprised) · inbox (face on each item) · feedback (thank you) · profile (welcome) · loading (cooking) · errors/offline (oops).
**Owner screens:** smaller and calmer. Face avatar in the header ("Kutti's counting: 18 lunches tomorrow"), cooking state on the kitchen summary, happy on "All delivered", oops on failed deliveries. Never animated loops on owner lists (speed first).

**Do**
- Pick the state that matches the moment (spec.md §2.2 table). Keep his colours exactly as drawn.
- Leave clear space around him of at least ¼ of his height.
- At most one *animated* Kutti on screen at a time (others stay still).

**Don't**
- Don't use him as the app icon (that's the logo).
- Don't stretch, recolour, outline, rotate more than 10°, or put text over him.
- Don't make him the bearer of bad money news alone: a failed or pending payment always has the plain facts in text next to him.
- Don't put him on aubergine or dark backgrounds without his turmeric/cream circle behind him (his ink outline needs a light ground).

**Animation** (spec in [mascot-parts.json](brand/mascot/mascot-parts.json); try it in the [playground](brand/mascot/playground.html))
- Build: one `Animated.View` per moving part (react-native-reanimated), animate **transforms and opacity only** so it runs on the UI thread. Pivots come from the manifest.
- **Blink:** eyes scaleY 1 → 0.08 → 1 over 150 ms, every 2.2–5.4 s at random, double blink 20 % of the time. Skip while eyes are closed (happy/wink).
- **Hat bounce** (his "lid"): on tap, hat jumps up ~48 % of its height with −16° tilt, falls back with a small overshoot (980 ms). Idle: ±2° wobble that trails the head by 140 ms.
- **Steam puff:** three wisps rise 34 % and fade, staggered 0.8 s, 2.4 s loop, only when he holds the bowl.
- **Happy reaction:** squash (1.07, 0.9) 110 ms → swap face → stretch up and settle with overshoot (600–780 ms), hat follows 70 ms late, mouth "talks", sparkles pop in with a spring.
- Idle loop per state (bounce / breath / jump), head tilt, glances every 4–8 s.
- **Reduce motion** (`AccessibilityInfo.isReduceMotionEnabled`): no loops or hops, face swaps only, with a 200 ms fade.
- Pause all mascot animation when the screen isn't focused or the app is in the background.

---

## 8. Iconography & imagery
- Icons: rounded line icons, 2 dp stroke, 24 dp (Phosphor "regular", available as `phosphor-react-native`). Filled variant for the active tab only.
- Emoji appear in copy and notifications, not as icons in buttons.
- **Food photos are in v1**, uploaded by the owner per dish (once per dish, reused every time it's on the menu). Guidelines for the owner: top-down or 45°, steel plate/katori, natural daylight, the real portion, no filters. The app crops to 16:10 and 1:1 and compresses to ~150 KB.
- Until a dish has a photo: an illustrated steel-thali placeholder in the brand style (wooden table, turmeric napkin), never a stock photo.
- Every food image carries the food mark badge.

---

## 9. Sample screen

"Order tomorrow's lunch" (customer Home) before cutoff, at 360 dp: see the right-hand phone in [brand/style/preview.html](brand/style/preview.html). Top to bottom: aubergine header with Kutti's face, "Good evening, Rahul", Kutti's line, time-to-order and free-delivery pills · "What's for lunch, Rahul?" · NON-VEG food card (photo, details, **₹119**, Order button, "You rated it 5★") · VEG food card (₹89) · Kutti bar · chef card · Your HomeBite stats · This week strip · floating tab bar with Kutti in the centre. The full flow (checkout, UPI payment, confirmed, My orders) is in the prototype: [brand/prototype/index.html](brand/prototype/index.html). Food images are placeholders until the owner uploads photos.

---

## 10. Premium & personal

**Premium feel**
- **Layered depth:** a rich aubergine header (soft radial gradient with a turmeric glow) that the first white card overlaps by 30 dp. Cards have soft, long, aubergine-tinted shadows.
- **Immersive food:** photos run edge to edge with a dark gradient at the bottom, and the dish name is set on the photo in Fraunces. Badges on photos are frosted glass.
- **Frosted floating tab bar** (blurred, rounded 24) with Kutti raised in the centre.
- **Motion that feels physical:** springs, not linear fades. Selecting a meal: card scales to 0.985 on press, the tick pops in with a spring (overshoot), a light haptic plays. Photos zoom 4 % slowly on press-and-hold. Screens slide with shared-element transitions (food card photo → Dish details).
- **Calm loading:** shimmer skeletons in the exact shape of the content, images fade in from a blurhash, never a bare spinner on a blank screen.
- **Haptics:** light on select, success on order confirmed and payment received, warning on errors (`expo-haptics`).
- **Generous space:** 16 dp gutters, 14 dp between cards, nothing crammed. One clear primary action per card.

**Personal touches** (all calculated by the app from the user's own data; never invented)
- Greets by name and time of day ("Good evening, Rahul").
- Kutti remembers: the lunch count ("your 23rd lunch"), dishes they rated highly ("You loved the chicken curry last Monday ❤️"), their usual slot, and their streak.
- "You rated it 5★" ribbon on dishes they loved. "Your default" chip on their default meal.
- "Your HomeBite" card: lunches with us, current weekday streak, favourite dish.
- Milestones get a Kutti celebration: 10th, 25th, 50th, 100th lunch; first full month.
- Chef card with a short personal note from the chef.
- Profile shows "Member since", favourite dish, and the user can add a nickname Kutti uses.

## 11. UI & motion libraries (for Step 5)

All work in **Expo Go**.

| Need | Library | Why |
|---|---|---|
| Styling with these tokens | **NativeWind v4** (Tailwind for React Native) | Tokens from this guide go into one `tailwind.config`; fast to build and keep consistent |
| Animation | **react-native-reanimated** + **Moti** | 60 fps animations on the UI thread; Moti for simple declarative springs and skeletons |
| Gestures | **react-native-gesture-handler** | Smooth press, swipe and bottom-sheet gestures |
| Bottom sheets | **@gorhom/bottom-sheet** | Dish details, slot picker, confirmations |
| Images | **expo-image** | Caching, blurhash placeholders, smooth fade-in for dish photos |
| Frosted glass | **expo-blur** | Tab bar and photo badges |
| Gradients | **expo-linear-gradient** | Header and photo scrims |
| Haptics | **expo-haptics** | Tactile feedback |
| Lists | **@shopify/flash-list** | Smooth long lists (owner orders, inbox) on budget phones |
| Icons | **phosphor-react-native** | Rounded, consistent icon set |
| Fonts | **@expo-google-fonts/** fraunces, plus-jakarta-sans, baloo-2, anek-tamil, baloo-thambi-2 | Section 4 |
| Kutti | **react-native-svg** (+ Reanimated) | Layered SVG parts from `brand/mascot/` |
| Maps | **react-native-webview** + **Leaflet** (OpenStreetMap tiles), **expo-location** | Pin exact coordinates with no Google billing; `Linking` opens the Google Maps app for navigation |
| Payments | **expo-web-browser** (Razorpay checkout page) | Google Pay / PhonePe via UPI |

The HomeBite components (FoodCard, BookedCard, Bill, PayButton, KuttiBubble, ChefCard, CountdownPill, StatusChip, StatusLabel, Timeline, NotificationItem, EmptyState, TabBar) are built on top of these and live in one `components/` folder, so every screen looks the same.

## 12. Open points for the owner
1. **Light theme only in v1?** Recommended for sunlight readability. A dark theme can be added later from these tokens.
2. **Icon set:** Phosphor (free, rounded) is suggested. Say if you prefer another style.
3. **Chef details:** who is shown as the chef (name, photo, one line about them)? "Chef Lakshmi" and the 4.8 rating in the mock-up are samples.
4. **Calories / spice:** do you want to enter approx. kcal for each dish? If not, that chip is simply hidden. The numbers in the mock-up are samples, not real values.
5. **Food photos:** will you photograph each dish? The app works with placeholders until you do.
