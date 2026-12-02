# HomeBite — Product Spec (v1.1 · home-chef marketplace)

> Source: CLAUDE.md Parts C–F, the owner's brand reference image, and the owner's decisions in this session (28 Nov 2026).
> **This file wins over CLAUDE.md** where they disagree.
> All prices, times, caps and names are **seed data**. The owner (chef) can change every one of them in the app.
> Items marked **⚠ OPEN** are waiting for the owner's answer (§18).

**Change log**
- 28 Nov 2026 · Mascot = boy chef "Kutti"; logo = chef hat inside a rounded house (replaces CLAUDE.md F2/F3).
- 28 Nov 2026 · **v1 = pay per meal, paid online. An order is confirmed only when it is fully paid.** Weekly plans, allowances, skip credits, renewals and pausing are not in v1 (§17). Free first meal stays.
- 28 Nov 2026 · Owner answers: delivery location is **pinned on a map** (like Zomato/Swiggy); **delivery charges set by the chef**; **prices set by the chef**; cancel before 9 PM = full refund; failed deliveries are **refunded only after the chef verifies**; customers can order **any number of meals** if fully paid; Razorpay fee absorbed; **no cash on delivery**, UPI via Razorpay with **Google Pay and PhonePe first**; calories optional (chef enters).
- 28 Nov 2026 · Owner answers: **one delivery charge per order**; max 10 meals per order; free-delivery threshold off; **no Google Maps billing**: the in-app map is **OpenStreetMap** (free), the pin gives exact coordinates + address, distance is straight-line, and the chef navigates by opening the coordinates in the **Google Maps app** (free link, no API). The chef enters their details, kitchen location, prices and charges in a **first-run setup** in the owner app.
- 1 Dec 2026 · **HomeBite becomes a marketplace of home chefs** (§21 wins over every single-kitchen rule above). Owner answers: **you collect all payments and pay chefs weekly** (commission owner-editable, **0% for now**); a chef's dishes go **live immediately** after Kutti's chef onboarding (you can pause/suspend later); **each chef delivers** with their own kitchen pin, range, charges, slots and cutoff; **customers can mix chefs in one checkout** (one payment, one order per chef); the **free first meal is opt-in per chef** and given free by that chef (no payout for it); **verified reviews** (stars, comment, reviewer photo) only from people who received that dish.
- 2 Dec 2026 · **Weekly meal packages replace pay-per-meal ordering** (§22 wins over §4–§7 and §21.4 where they differ). Owner answers: a package is **with one chef** (chef sets plans, e.g. ₹500 · 5 meals · 2 non-veg); customers **choose each meal on the day** (menu push 8:00 AM, reminder 9:30 AM, then the chef follows up); the package pays for the meal and **add-ons cost extra** (Kutti Wallet first, then UPI) — the wallet only receives money from refunds/cancellations; **skips carry forward** (max 2 per package, extend the package by one weekday; unused credits expire 2 weeks after the package ends); an unanswered day keeps its credit and is **not** a skip; nothing is deducted for missed notifications.
- 3 Dec 2026 · **Same-day menus, chef-set veg rule, kitchen progress, kitchen cap** (§22.3 wins over §22.1 where they differ). Owner answers: the chef posts **today's** menu (never the day before); subscribers are told **the moment it's published**, with reminders at 8:00 (only if published before 8) and 9:30; choices close at **10:30 by default** (chef-editable 10:00–11:30); whether a plan's veg days are flexible or strict is **the chef's decision per plan**; kitchen progress **Preparing → Packed → Out for delivery → Delivered**, with customer notifications for **Out for delivery** and **Delivered** only; chefs may set a **kitchen-wide cap** (max subscribers) and each dish has an optional **daily limit**.
- 3 Dec 2026 · **Colour v2** (style-guide.md §2): a calmer warm off-white canvas (#F8F5F0), ink headings and prices, aubergine only for actions and hero cards, turmeric only as the accent, teal / burnt-orange / red status colours that never look like the veg / non-veg marks, hairline cards instead of shadows.
- 3 Dec 2026 · **Dark mode**: a warm aubergine-black theme with the same roles (style-guide.md §2); Appearance = System / Light / Dark in Profile (customers) and Kitchen settings (chefs).

---

## 1. Overview

**HomeBite – Homemade Meals** · *"Your Daily Dose of Homemade Happiness"*

A React Native + Expo (TypeScript) app for a homemade weekday-lunch business in Chennai, starting around Sholinganallur (OMR). It replaces today's WhatsApp Business + Google Sheet setup.

- **Customers** pin their delivery spot on a map, see tomorrow's menu every evening at 7 PM, add as many meals as they like, **pay by UPI (Google Pay / PhonePe) in the app** before the 9 PM cutoff, and get it delivered. They can cancel before 9 PM for a full refund, see orders and refunds, and give feedback.
- **The owner (chef)** sets prices and delivery charges, publishes menus from a dish library, sees paid orders come in live, gets exact dish counts at 9 PM, delivers with map directions, verifies failed deliveries before refunding, and manages closures and customers.

**Goals:** cook exact quantities (only paid meals are cooked) · no chasing payments · look professional · feel like *real home-cooked food*.

**Audience:** bachelors, IT professionals, busy working people away from home. Many use small budget Android phones (~360 dp).

**Service:** lunch only, Mon–Fri. Business hours 7 AM – 10 PM. All times are **Asia/Kolkata (IST)**.

**Tone:** warm, friendly, simple English, light emoji (🍱 ❤️ 🌱 🍗).

**Stack:** Expo app (Expo Router, TypeScript) on a **Supabase backend** (auth, Postgres, RLS, database functions, scheduled jobs, Edge Functions, storage), **Razorpay** for UPI payments and a **free OpenStreetMap** map for locations (§7, §8, §20).

---

## 2. Brand summary

### 2.1 Palette
| Token | Hex | Use |
|---|---|---|
| Aubergine | `#4A2545` | Primary: buttons, headings, primary text (12.12:1 on cream) |
| Turmeric | `#F2A900` | Accent fills, badges, highlights. **Never text on cream.** Text on turmeric = Ink |
| Rice cream | `#FFF8EC` | Background |
| Ink | `#2A1A2B` | Body text |
| Skin tone | `#DDA16F` | Mascot illustration only |

Full tokens, contrast table, type and components: [style-guide.md](style-guide.md).

### 2.2 Logo & mascot (decided)
- **Logo:** chef hat inside a rounded house. Files in [brand/logo/](brand/logo/).
- **Mascot: Kutti**, a young South Indian boy chef, original layered vector character in [brand/mascot/](brand/mascot/). Kutti is the app's voice on every screen (style-guide §7).

| Kutti state | Where |
|---|---|
| Welcome | Onboarding, first sign-in, profile |
| Happy | Order placed, location saved, all caught up |
| Thinking | Home before ordering, waiting for payment, finding your location |
| Excited | Free meal claimed |
| Order confirmed | Payment success |
| Cooking | Morning "being cooked", loading |
| Winking | Tips, refunds on the way |
| Surprised | Closures, outside delivery range |
| Oops! | Errors, payment failed, delivery problem |
| Sad | Order cancelled, empty states |
| Thank you | Feedback sent, refund processed |
| Celebration | Milestones (10th, 25th lunch…) |

---

## 3. Roles

| Role | v1 | Notes |
|---|---|---|
| `customer` | ✅ | Phone + OTP. Sees only their own data. |
| `owner` | ✅ | The chef/business. Only business-side login. Sees everything. Set manually in the database. |
| `delivery_staff` | ❌ | `role` column exists for later. |

---

## 4. Menu, prices & cart

### 4.1 Prices (set by the chef)
- The chef sets the **veg meal price** and **non-veg meal price** (seed placeholders ₹89 / ₹119), and can give any dish **its own price** (e.g. biryani ₹139).
- The **delivery charge** comes from the chef's distance slabs (§8.3).
- Prices are **copied onto every order line** when the order is placed. Later changes never affect existing orders.

### 4.2 Daily menu
- Each service day has **one veg dish and one or more non-veg dishes** (chicken / fish / egg), picked from the dish library.
- The chef marks one non-veg dish as the **standard non-veg** (used for the free first meal).
- Customers can order **only for the next service day**, once that day's menu is published.

### 4.3 Cart: any number of meals
- Each food card has a **quantity stepper** (− 1 +). Customers can mix dishes, e.g. 2 × Chicken Curry Meal + 1 × Sambar Rice Meal (for colleagues).
- A **cart bar** shows "3 meals · ₹327 · View cart".
- One order = one delivery address + one slot + one payment. The delivery charge applies **once per order**, not per meal.
- Customers can place **more than one order** for the same day (e.g. one to the office, one to a friend's office).
- Safety limit: **max meals per order** (owner setting, default 10).
- The order is confirmed only when it is **paid in full**.

### 4.4 Usual meal (preference only)
Customers save a **usual meal** (veg / non-veg). It highlights a card and powers Kutti's tips. **Nothing is ordered or charged automatically.**

---

## 5. Daily cycle, order life cycle & cutoff

### 5.1 Daily cycle (IST, owner-editable)
| Time | What happens |
|---|---|
| 7:00 PM | Tomorrow's menu published + notification (Monday's menu on **Sunday**) |
| 7:00–9:00 PM | Customers order and pay. Paid orders are confirmed instantly |
| 8:30 PM | Reminder to recent customers who haven't ordered |
| **9:00 PM** | **Cutoff** (Sun–Thu). Unpaid orders expire. Orders lock |
| 9:15 PM | Kitchen summary final |
| 7:00 AM | Cooking starts |
| 11:30 AM | Deliveries start · slots 12:00–12:30 and 12:30–1:00 |
| 2:00 PM | Feedback request |

### 5.2 Order states
```
awaiting_payment ──paid in full──▶ confirmed ──▶ delivered
       │                              │  └──▶ delivery_issue ──chef verifies──▶ refunded | resolved (no refund)
       │                              └──cancel before 9 PM──▶ cancelled ──▶ refunded
       └──payment window / cutoff passes──▶ expired (nothing charged)
free meal: confirmed straight away (₹0)
emergency closure: confirmed ──▶ cancelled ──▶ refunded
```

### 5.3 Ordering rules (enforced on the server)
- Ordering opens when the menu is published and **closes at 9 PM IST** (server clock).
- `place_order(items[], address_id, slot_id)` checks the menu, the address is within range, quantities ≤ limit, then creates an `awaiting_payment` order with all amounts worked out **on the server** (items + delivery charge).
- **Paid in full → `confirmed`** immediately (Razorpay webhook). Only confirmed orders count in the kitchen summary and delivery list.
- **Unpaid** orders expire after the payment window (15 min) or at the cutoff, whichever comes first. Nothing is charged.
- **Cancel before 9 PM:** the whole order, **full refund** (automatic). To change dishes or quantity, cancel and order again.
- **After 9 PM:** locked. No cancellation.
- **Late payment** (after expiry or cutoff): refunded automatically, customer told.
- Blocked if: kitchen closed that day, menu not published, address outside the delivery range, or after cutoff.

### 5.4 Cutoff job (9:00 PM IST Sun–Thu, idempotent)
1. `awaiting_payment` → `expired` for tomorrow.
2. Lock all `confirmed` orders.
3. Final kitchen summary (sum of quantities) + delivery list (with map pins and route order).
4. Owner notification: "27 meals in 19 orders confirmed for Monday".

---

## 6. Refunds

No wallet, no credits. Money goes back to the customer's UPI through Razorpay.

| Reason | Trigger | Amount | Approval |
|---|---|---|---|
| `customer_cancel` | Customer cancels before 9 PM | Full order | Automatic |
| `late_payment` | Payment arrives after expiry/cutoff | Full payment | Automatic |
| `kitchen_closed` | Emergency closure after orders were paid | Full order | Automatic |
| `delivery_issue` | Chef marks delivery failed, or customer taps "Not received?" | Full order or part (e.g. 1 of 3 meals) | **Chef verifies first** (calls/WhatsApps the customer), then taps **Approve refund** or **No refund** with a reason |
| `owner_goodwill` | Anything else | Any amount up to the order total | Chef |

- Delivery-issue refunds wait in the chef's **"To verify"** list (Today + Money). The customer sees "We're checking what happened. You'll hear from us today."
- Refund states: `pending_review` (delivery issues only) → `requested` → `processed` | `failed` (retried; chef alerted).
- UPI refunds usually arrive within minutes, at most 5–7 working days.
- The Razorpay fee is **absorbed by the business** (also on refunded payments).

---

## 7. Payments (Razorpay UPI, Google Pay & PhonePe first)

### 7.1 Methods
- **UPI only, through Razorpay.** Google Pay and PhonePe are shown first (big buttons); "Other UPI app" and "Enter UPI ID" are the fallback.
- **No cash on delivery.** No cards, wallets or net banking in v1 (can be switched on in Razorpay later).

### 7.2 Flow (works in Expo Go)
1. Customer taps **Pay ₹327**. App calls `place_order` → order `awaiting_payment` with server-computed amount.
2. App calls Edge Function **`create-payment`**: creates a Razorpay **Order** (amount, `receipt` = order id, 15-min window) and saves a `payments` row.
3. App opens **Razorpay Standard Checkout inside the app** (a `react-native-webview` page built by the app from the `create-payment` answer: `method: upi`, display blocks putting **Google Pay and PhonePe** first). UPI app links (`upi://`, `tez://`, `phonepe://`, Android `intent://`) are handed to the phone, so the UPI app opens directly; on iPhone the chosen app opens or a collect request is shown. *(Changed in Phase 2 from a hosted `checkout-page` Edge Function: Supabase serves Edge Function HTML as plain text, so the page is built in the app instead. Nothing secret is in it: only the public key id, the Razorpay order id and the amount from the database.)*
4. Razorpay calls **`razorpay-webhook`** (`payment.captured` / `order.paid`). It **verifies the signature**, records the event once, checks the amount equals the order total, and calls `confirm_paid_order()` → `confirmed` + "Order confirmed" notification.
5. The checkout reports back to the app. The app shows **"Confirming…"** and listens to the order (Realtime) until it is `confirmed` (normally 1–3 s), then **Order confirmed**.
6. Closed without paying → Home shows "Payment not finished · Pay ₹327" with retry until it expires.

### 7.3 Rules
- Amounts always come from the database. Only the signed webhook can confirm a payment. Each webhook event is processed once.
- Razorpay keys live only in Supabase secrets. **Development uses Razorpay test mode** (test UPI `success@razorpay` / `failure@razorpay`).
- `PaymentProvider` interface (`createPayment`, `refund`) so the provider can change later.

### 7.4 Refund execution
Refund rows in `requested` are sent by Edge Function **`process-refunds`** (called immediately via `pg_net`, plus every 5 min as a safety net) to the Razorpay Refunds API; `refund.processed` / `refund.failed` webhooks update them.

### 7.5 Owner money view
Paid, refunds, net by day/week/month; refunds to verify; failed refunds with retry. Razorpay pays out to the chef's bank (usually T+2 working days) minus its fee.

---

## 8. Delivery location & charges

### 8.1 Customer location (like Zomato/Swiggy)
- **Set delivery location** screen: full-screen **OpenStreetMap** map (free, no account or billing) with a fixed centre pin; the customer drags the map to their exact spot (building gate / office tower). The app stores the **exact coordinates**.
- **"Use my current location"** (GPS via `expo-location`) and a **search bar** (free OpenStreetMap search, Nominatim/Photon).
- Under the map: the address found for the pin (free OpenStreetMap reverse lookup; the customer can correct it) + **distance from the kitchen** + **delivery charge**, or "Sorry, we don't deliver here yet" if outside the range.
- Then **address details**: flat / desk / floor, building / tower, landmark, delivery instructions ("Call at the reception"), label (**Home / Work / Other**).
- Customers can **save several addresses** and pick one at checkout. The first one is set during registration.

### 8.2 Delivery range
- The chef pins the **kitchen location** on a map and sets a **maximum delivery distance** (seed 5 km).
- The kitchen is the chef's home, so its **exact pin is never sent to customers**: the map starts at a rough area centre (~1 km) and `preview_location(lat, lng)` returns only the distance (rounded to 100 m), in/out of range and the charge for the dragged pin.
- Distance = **straight-line distance** from the kitchen pin to the customer's pin, calculated in the database (free) when the address is saved, and re-checked if the chef moves the kitchen pin or changes the range. Straight-line is usually a bit shorter than the road route, so the chef sets the bands with that in mind.
- Addresses outside the range can be saved but can't be ordered to ("We don't deliver here yet. I'll let you know when we do!").

### 8.3 Delivery charges (set by the chef)
- The chef sets **distance slabs** for transport costs, e.g. seed placeholders: 0–2 km **₹0**, 2–4 km **₹15**, 4–5 km **₹25**.
- **Free delivery above** an order value: available as a setting, **off** for now.
- The charge is shown on the map screen, the food cards ("Delivery ₹15") and checkout, and is stored on each order.
- The free first meal has **no delivery charge**.

### 8.4 Delivering (owner)
- Delivery list grouped by slot, sorted by distance, each with the pinned location, address details, phone and **"Navigate"**, which opens the **Google Maps app** at the exact coordinates (`https://www.google.com/maps/dir/?api=1&destination=LAT,LNG`, a free link, no API key), plus an in-app **map view** of all of today's pins (OpenStreetMap).
- Mark **Delivered**, or **Problem** → order goes to **To verify** (§6).
- Customer can tap **"Not received?"** until 2 PM → also goes to To verify.

---

## 9. Kitchen closures

- Chef marks dates closed with a reason. Closed days get **no menu**, so nobody can order or pay.
- Customers are told **at least 2 days ahead** (inbox + Home banner).
- **Emergency closure** (less than 2 days): allowed after a warning; already-paid orders for that day are cancelled and **refunded automatically**, customers notified immediately.

---

## 10. Free first meal

- One free meal per new customer: **1 × veg or the standard non-veg** of the next service day.
- Needs name + a saved delivery address **within range**.
- Its own order at ₹0, **no payment, no delivery charge**, confirmed straight away (`order_type = free_meal`). Paid meals go in a separate order.
- **Daily cap: 3 free meals/day** (chef setting), first come first served until 9 PM.
- If its delivery fails and the chef verifies it, the customer can claim the free meal again.
- Feedback request after delivery, then Kutti invites them to order.

---

## 11. Customer IDs & labels

Customer ID **HB001, HB002…** at registration, sequential, never reused.

| Main label | When |
|---|---|
| New Enquiry | Registered, no orders yet |
| Free Meal | Only the free meal so far |
| Active | Has a paid order in the last 14 days |
| Inactive | No order in the last 14 days |

Secondary tag (one, highest priority first): "Delivery issue to verify" · "Payment not finished" · "Refund pending" · "Ordered for tomorrow ✓" · "Free meal tomorrow" · "Outside delivery range".
Plus one free-text **owner note** per customer.

---

## 12. Owner-managed vs calculated

**Chef enters (first-run setup, editable later in Settings):** kitchen name, chef name, photo and one-line note, owner name, WhatsApp number, kitchen location pin,  veg / non-veg meal prices and per-dish prices, dishes (photo, details, optional calories), daily menus + standard non-veg, **kitchen location, max delivery distance, delivery-charge slabs, free-delivery threshold**, slots, publish / reminder / cutoff / feedback times, payment window, max meals per order, free-meal cap, closures, delivery status, refund approvals, goodwill refunds, customer notes, chef profile, WhatsApp number.

**App calculates:** distance and delivery charge for each address, order totals, cutoff countdown, kitchen counts (sum of quantities), delivery route order, labels, refunds due, customer ID, personal touches (lunch count, streak, favourite dish, "You rated it 5★", usual slot, member since) from the customer's own records only.

---

## 13. Notifications

**In-app inbox** (Expo Go) for all below; **local notification** for the 8:30 PM reminder. Remote push later (development build).

| Type | Trigger | Sample copy |
|---|---|---|
| `welcome` | Registration | "Welcome to HomeBite, {name}! 🍱 Your ID is HB007. Your first meal is on us ❤️" |
| `menu_published` | Menu published | "🍱 Tomorrow's menu is ready! 🌱 Sambar Rice • Potato Fry · 🍗 Chicken Curry. Order before 9 PM." |
| `order_reminder` | 8:30 PM | "⏰ 30 minutes left to order tomorrow's lunch!" |
| `order_confirmed` | Paid / free meal | "✅ Order confirmed! 📅 Monday · 2 × Chicken Curry Meal, 1 × Sambar Rice Meal · ⏰ 12:30–1:00 PM · ₹327 paid. Eat well. Stay happy ❤️" |
| `payment_unfinished` | 10 min after an unpaid order | "Your lunch isn't booked yet. Tap to finish paying ₹327 before 9 PM." |
| `order_cancelled` | Customer cancels | "Cancelled. Your ₹327 refund is on the way 💸" |
| `refund_processed` | Refund done | "₹327 refunded to your UPI ✓" |
| `late_payment_refunded` | Payment after cutoff | "Your payment came in after 9 PM, so we've refunded ₹327." |
| `delivery_issue` | Marked failed / not received | "So sorry about today's lunch 😔 We're checking what happened and will sort it out today." |
| `delivery_issue_resolved` | Chef decides | "We've refunded ₹119 for today's lunch." / "We checked: {reason}. Message us if anything's wrong." |
| `feedback_request` | 2 PM after delivery | "How was today's lunch? Tap to rate ⭐" |
| `kitchen_closed` | Closure created | "🪔 Kitchen closed on {date} for {reason}." (+ refund line if they had paid) |
| `free_meal` | Free meal booked | "🎁 Your free homemade meal is booked for {day}!" |
| `out_of_range` | Address saved outside range | "We don't deliver to {area} yet. I'll tell you when we do!" |

---

## 14. Data model

Money in **paise (integer)**. Distances in metres. Timestamps `timestamptz`. IST dates as `date`. Primary keys `uuid` unless noted.

| Table | Key fields | Notes |
|---|---|---|
| `customers` | `id` (= auth user id), `code` (HB###), `name`, `nickname`, `phone`, `default_address_id`, `preferred_slot_id`, `usual_meal`, `role`, `owner_note`, `created_at` | |
| `addresses` | `id`, `customer_id`, `label` (home/work/other), `lat`, `lng`, `formatted_address`, `flat_floor`, `building`, `landmark`, `instructions`, `distance_m`, `in_range` (bool), `checked_at`, `is_deleted` | Pinned on the map; distance computed on the server |
| `dishes` | `id`, `name`, `category` (veg/non_veg), `dish_type` (veg/chicken/fish/egg), `sides`, `description`, `photo_url`, `price_override` (nullable), `kcal_approx` (optional), `spice`, `allergens` (text[]), `tags` (text[]), `is_active` | Dish library |
| `menu_days` | `date` (PK), `published`, `published_at` | |
| `menu_items` | `id`, `menu_date`, `dish_id`, `is_standard_nonveg`, `is_premium` (false), `extra_price` (0) | |
| `orders` | `id`, `number` (HB-1042), `customer_id`, `date`, `order_type` (paid/free_meal), `address_id`, `address_snapshot` (jsonb incl. lat/lng), `distance_m`, `slot_id`, `items_total`, `delivery_fee`, `amount`, `status` (awaiting_payment/confirmed/cancelled/expired/delivered/delivery_issue/resolved), `expires_at`, `created_at`, `confirmed_at`, `cancelled_at`, `cancel_reason`, `delivered_at`, `issue_reported_by` (owner/customer), `issue_note` | Several orders per customer per day allowed |
| `order_items` | `id`, `order_id`, `menu_item_id`, `dish_name`, `dish_type` (snapshot), `quantity`, `unit_price`, `line_total` | |
| `payments` | `id`, `order_id`, `customer_id`, `provider` ('razorpay'), `rzp_order_id`, `rzp_payment_id`, `amount`, `status` (created/paid/failed/expired), `method` (upi), `upi_app` (gpay/phonepe/other), `paid_at`, `raw` | Several attempts per order possible |
| `refunds` | `id`, `order_id`, `payment_id`, `amount`, `reason`, `status` (pending_review/requested/processed/failed/declined), `decision_note`, `decided_by`, `rzp_refund_id`, `created_at`, `processed_at`, `error` | |
| `webhook_events` | `event_id` (PK), `type`, `received_at`, `payload` | |
| `delivery_fee_slabs` | `id`, `from_m`, `to_m`, `fee` | Chef-edited |
| `delivery_slots` | `id`, `label`, `start_time`, `end_time`, `is_active`, `sort` | |
| `kitchen_closures` | `id`, `date` (unique), `reason`, `is_emergency`, `created_at` | |
| `free_meals` | `customer_id` (PK), `order_id`, `date` | |
| `feedback` | `id`, `order_id` (unique), `customer_id`, `rating`, `tags`, `comment`, `created_at` | |
| `notifications` | `id`, `customer_id` (null = broadcast), `type`, `title`, `body`, `data`, `read_at`, `created_at` | |
| `settings` | single row: `setup_completed_at`, `kitchen_name`, `veg_price`, `nonveg_price`, `kitchen_lat`, `kitchen_lng`, `kitchen_address`, `max_delivery_m` (5000), `free_delivery_above` (nullable), `max_meals_per_order` (10), `payment_window_minutes` (15), `menu_publish_time`, `reminder_time`, `cutoff_time`, `feedback_time`, `free_meal_daily_cap`, `closure_notice_days`, `timezone`, `chef_name`, `chef_photo_url`, `chef_bio`, `owner_name`, `whatsapp_number` | |
| `job_runs` | `job`, `run_for`, `ran_at`, `result` | |

**RPC functions (`security definer`, all checks inside):** `register_customer`, `save_address(lat, lng, details)` (calls the distance check), `delete_address`, `quote_order(items[], address_id)` (live total for the cart), `place_order(items[], address_id, slot_id)`, `cancel_order(order_id)`, `report_not_received(order_id)`, `claim_free_meal(menu_item_id, address_id)`, `owner_publish_menu`, `owner_mark_delivered(order_id)`, `owner_report_issue(order_id, note)`, `owner_decide_refund(order_id, amount | 0, note)`, `owner_create_closure`, `owner_goodwill_refund`, `owner_move_slot`, `owner_set_kitchen_location`; service-role only: `confirm_paid_order`, `expire_order`, `set_address_distance`; scheduled: `run_cutoff`, `expire_stale_orders`, `send_due_reminders`, `request_feedback`.

**Views:** `kitchen_summary(date)` (sum of confirmed quantities: veg / chicken / fish / egg, per slot) · `delivery_run(date)` (confirmed orders with pins, sorted by slot then distance) · `customer_labels` · `customer_insights` (own row only) · `owner_money(range)`.

**Deferred (designed, not built in v1):** `plans`, `subscriptions`, `credits` (§17).

---

## 15. Screen list

### 15.1 Customer (tabs: Home · My orders · **Kutti** · Profile)
1. **Onboarding** (3 Kutti slides) → **Phone sign-in** → **OTP**
2. **Registration:** name, preferred slot, usual meal → **Set delivery location** → ID HB###
3. **Set delivery location** (map + pin + search + current location + distance/charge) → **Address details** (flat/desk, building, landmark, instructions, label)
4. **Saved addresses** (pick, add, edit, delete; out-of-range ones marked)
5. **Claim free meal** (₹0, no payment)
6. **Home:** Kutti greeting, delivering-to address bar (tap to change), tomorrow's menu as food cards with **price and − 1 + quantity**, **cart bar**, countdown, chef, stats, this week. States: menu not out, ordered, payment not finished, after cutoff, kitchen closed, outside range
7. **Dish details** (sheet): photo, description, in the box, allergens, kcal, spice, chef, quantity + Add
8. **Cart & checkout:** items with steppers, address (change), slot, bill (items + delivery charge = total), cancellation rule, **Pay with Google Pay / PhonePe**
9. **Payment:** HomeBite checkout page (Razorpay) → UPI app → **Confirming…** → success / failed / late
10. **Order confirmed**
11. **My orders:** tomorrow (cancel before 9 PM), this week, history; payment and refund status; rate; "Not received?"
12. **Order receipt:** items, timeline, payment id, refund status
13. **Kutti's corner:** tips, help, WhatsApp, notifications inbox
14. **Feedback**
15. **Profile:** name, nickname, saved addresses, slot, usual meal, reminder toggle, help, privacy, sign out

### 15.2 Owner (tabs: Today · Menu · Kitchen · Delivery · More)
0. **First-run setup** (owner only, once): ① kitchen & chef (kitchen name, chef name, photo, one-line note, owner name, WhatsApp) ② kitchen location (pin on the map) ③ prices & delivery (veg/non-veg price, max distance, charge bands) ④ slots & times ⑤ payments (Razorpay status) → done. Everything stays editable in Settings.
1. **Today:** tomorrow's paid meals so far, unfinished payments, money, **To verify** (delivery issues), alerts, quick actions
2. **Publish menu** · **Dish library** (photo, details, own price, optional calories)
3. **Orders** by date/status (with item counts)
4. **Kitchen summary** (sum of quantities, per slot)
5. **Delivery:** list by slot sorted by distance + **map of today's pins**, Navigate, Delivered / Problem
6. **Customers** → **Customer detail** (contact, addresses on a map, orders, payments, refunds, note)
7. **Money & refunds:** paid / refunds / net, **To verify** list (approve full / part / no refund), failed refunds with retry
8. **Kitchen closures** (emergency warning shows paid orders to refund)
9. **Settings:** meal prices, **Delivery** (kitchen pin on map, max distance, charge slabs, free-delivery threshold), slots, times, payment window, max meals per order, free-meal cap, chef profile, WhatsApp, Razorpay status

Designs: [brand/prototype/](brand/prototype/) · states per screen: [screens.md](screens.md).

---

## 16. Security / RLS

- RLS **on** for every table. `is_owner()` helper.
- **Customers** read/write only their own `addresses` (through RPCs for create/update so distance is server-computed); read their own orders, order items, payments, refunds, feedback, notifications, insights; read published menus, dishes, slots, fee slabs, public settings (prices, kitchen area name, not exact kitchen coordinates), future closures.
- **Customers never write** orders, payments, refunds or free_meals directly; RPCs check cutoff (IST), menu published, kitchen open, address in range, quantity limits, free-meal uniqueness + cap.
- **Payments are confirmed only by the signed webhook** (service role).
- Customer locations are personal data: visible only to that customer and the owner; never in logs or analytics.
- **Owner:** full access. Edge Functions and scheduled jobs use the service role.
- Maps: no Google keys or billing. OpenStreetMap tiles in the app (with the required "© OpenStreetMap contributors" credit); address search / reverse lookup go through the **`geo` Edge Function** (cached, max 1 request per second, proper app identification, as OpenStreetMap's usage policy asks). If usage grows, switch the tile source to a free-tier provider (e.g. MapTiler) without changing the app's screens.
- Phone OTP: dev = Supabase test numbers; prod = MSG91 via Send SMS hook.

---

## 17. Out of scope for v1

- Weekly plans / subscriptions, allowances, skip credits, renewals, pausing (deferred; would sit on the same orders/payments tables).
- **Cash on delivery** (not offered). Cards, wallets, net banking (UPI only).
- Wallet / stored credits; UPI AutoPay.
- Live delivery tracking on a map for customers (owner gets directions only).
- Editing a paid order (cancel and re-order instead); partial cancellation by customers.
- Ordering more than one day ahead.
- Remote push, delivery-staff login, premium upgrades (fields kept, off), ingredient quantities, slot capacity limits, dinner/weekends, automatic WhatsApp sending, Tamil UI copy.

---

## 18. Open questions for the owner

**All closed (28 Nov 2026):**
Q1 logo/mascot · Q2–Q5 weekly model not in v1 · Q6/Q7 map location + chef-set charges · Q8 chef sets prices · Q9 full refund before 9 PM · Q10 chef verifies failed deliveries · Q11 any number of meals · Q12 fee absorbed · Q13 free meal for the next day · Q14 no cash, UPI via Razorpay with Google Pay/PhonePe first · Q15 chef enters all details in first-run setup · Q16 optional calories · Q17 one delivery charge per order · Q18 max 10 meals per order · Q19/Q21 no Google billing: OpenStreetMap in the app, straight-line distance, Navigate opens the Google Maps app · Q20 free-delivery threshold off.

New questions will be added here if building raises any.

---

## 19. Launch checklist

**Business & compliance**
- [ ] FSSAI registration and number in the app/store listing
- [ ] Privacy policy (name, phone, **location**, orders, payments) and **refund & cancellation policy** pages at public URLs

**Razorpay**
- [ ] Account + KYC (PAN, bank, business details, website/app link, policies)
- [ ] UPI enabled; checkout shows Google Pay and PhonePe first
- [ ] Webhook → `razorpay-webhook` with secret (`payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed`)
- [ ] Live keys in Supabase secrets; one real ₹1 payment + refund tested on Android and iPhone

**Maps (no billing)**
- [ ] Chef finished first-run setup: kitchen pin, delivery range and charge bands set
- [ ] OpenStreetMap credit visible on every map; `geo` Edge Function rate limit on
- [ ] "Navigate" tested on the chef's phone (opens the Google Maps app at the pin)

**SMS / Auth**
- [ ] MSG91 + DLT (sender ID, OTP template); Send SMS hook; test numbers removed in production

**Supabase production**
- [ ] Production project (Mumbai), migrations, no seed data; owner `role = owner`; backups; RLS + payment tests passed

**Stores**
- [ ] Play + App Store accounts; EAS builds; location permission texts; data-safety / privacy labels (location, phone, payments)

**Go-live**
- [ ] 10 pilot customers; WhatsApp 7 PM broadcast with the download link
- [ ] One week in parallel with the Google Sheet; counts compared
- [ ] Grow 25 → 50 → 100

---

## 20. Backend & infrastructure

### 20.1 Environments
| Env | Supabase | Razorpay | Maps | Auth |
|---|---|---|---|---|
| Development | `homebite-dev`, ap-south-1 (Mumbai) | Test mode | OpenStreetMap (free, no key) | Test phone numbers |
| Production | `homebite-prod`, ap-south-1 | Live | OpenStreetMap (free, no key) | MSG91 |

### 20.2 Repository layout (Step 5)
```
supabase/
  migrations/  seed.sql  tests/
  functions/
    create-payment/     # order → Razorpay order
    razorpay-webhook/   # verify signature → confirm orders / refund status
    process-refunds/    # Razorpay Refunds API
    geo/                # OpenStreetMap search + reverse lookup (cached, rate-limited)
    send-sms/           # MSG91 OTP hook (production)
```

### 20.3 App libraries for location
`react-native-webview` + **Leaflet** with OpenStreetMap tiles (map + draggable pin; works in Expo Go and production with no Google key), `expo-location` (current location), `Linking` to open the Google Maps app for navigation, `expo-web-browser` (checkout), Supabase Realtime (order status). Distance: haversine formula in a database function.

### 20.4 Scheduled jobs
One cron entry runs `run_due_jobs()` every 5 minutes (times from `settings`, IST; each job once per day via `job_runs`).

| Job | When | Does |
|---|---|---|
| `expire_stale_orders()` | Every 5 min | Unpaid past `expires_at` → `expired` |
| `send_due_reminders()` | 8:30 PM; +10 min after unpaid orders | Reminders |
| `run_cutoff(tomorrow)` | 9:00 PM Sun–Thu | §5.4 |
| `process_refunds()` | Every 5 min | Retry requested/failed refunds |
| `request_feedback()` | 2:00 PM Mon–Fri | Feedback per delivered order |

### 20.5 Monitoring
`job_runs` and `webhook_events` are the logs. The owner dashboard warns if the cutoff hasn't run by 9:10 PM, a refund failed, a delivery issue is waiting to be verified, or a paid order has no confirmation.

---

## 21. Marketplace (v1.1) — wins over §1–§20 where they differ

### 21.1 Roles
| Role | Who | Signs up via |
|---|---|---|
| Customer | Orders lunch | Kutti's customer onboarding (name → veg/non-veg → lunch time → map pin) |
| Chef | Cooks and delivers from home | Kutti's chef onboarding (name → kitchen name & note → photo → kitchen pin & delivery range → delivery charge → order cutoff → free-meal offer → UPI ID for payouts) |
| Owner (HomeBite admin, you) | Runs the platform | Pre-created (seed / SQL) |
After the OTP, a new person picks **"I want to order lunch"** or **"I cook and want to sell"**; Kutti then runs the matching onboarding. One phone number = one role in v1.

### 21.2 Chefs
- Each chef has: kitchen name, one-line note, photo, area name (public), **exact kitchen pin (private, never sent to customers)**, max delivery distance, delivery-charge bands, delivery slots, **order cutoff time** (≤ the platform's latest cutoff, 9 PM), max meals per order, free-meal offer (on/off + daily cap), FSSAI number (optional in v1), UPI ID for payouts, status **live / paused / suspended**.
- **Live immediately** after onboarding. The owner can suspend; the chef can pause (no new orders).
- Chefs keep their own **dish library** (photo, price, category, type, sides, description, calories, spice, allergens) and **publish a menu per service day** (any number of dishes; mark a **Chef's special**; tick which dishes count as a **free first meal** if they offer it).
- Kitchen-closed days are per chef (the owner can also close the whole platform for a date).

### 21.3 Customers see food nearby
- Tomorrow's menu = every **live chef whose delivery range covers the customer's pinned address**, nearest first, with the chef's photo, name, note, rating and delivery charge, and each dish's photo, price and details. The usual meal (veg / non-veg) is highlighted and a **Veg only** filter is one tap.
- **Dish details** (sheet): photo, price, details → **Cooked by** (chef photo, name, note) → **Reviews** (stars, comment, date, reviewer's first name and photo).

### 21.4 Cart, checkout, payment
- One cart may hold **several chefs**. Checkout shows one section per chef (dishes, delivery slot, that chef's delivery charge) and one total. **One UPI payment** pays the whole checkout; behind it there is **one order per chef**.
- Each chef's rules apply to their part: in range, menu published, before **that chef's cutoff**, not closed, ≤ their max meals. The unpaid checkout expires after the payment window or at the earliest cutoff among its chefs.
- Paid → every order confirmed (a part that missed its chef's cutoff meanwhile is refunded automatically).
- Cancelling before a chef's cutoff cancels **that chef's order** and refunds its amount. Before payment, cancelling drops the whole unpaid checkout.

### 21.5 Money
- All payments land in **HomeBite's Razorpay account**. **Weekly payouts** (Mon–Sun, created by the owner): per chef = food + delivery charges of delivered/resolved orders − refunds − commission. The owner pays by UPI and marks each payout paid (method + reference).
- **Commission = owner setting, % of food price (0% now).** Delivery charges go fully to the chef. Free meals pay nothing to the chef.

### 21.6 Free first meal
- One free meal per customer, ever, from **any chef who offers it**, using a dish that chef ticked as free-meal eligible. Each chef sets a daily cap. No delivery charge.

### 21.7 Reviews
- Only for a dish in an order that was **delivered** (or resolved) to that customer: one review per ordered dish line — 1–5 stars + optional comment. Shown on the dish with the reviewer's first name and **profile photo** (customers can add a photo in Profile). Dish and chef ratings are averages of these.

### 21.8 Owner (admin) screens
Chefs (status, rating, orders, pause/suspend), weekly payouts (preview → create → mark paid), platform settings (commission, payment window, latest cutoff, lunch windows, support WhatsApp), platform-wide closures, money overview, customers.

### 21.9 Data model changes
`chefs`, `chef_fee_slabs`, `delivery_slots.chef_id`, `lunch_windows`, `dishes.chef_id + price`, `menu_days (chef_id, date)`, `menu_items.chef_id/is_special/free_meal_ok`, `kitchen_closures.chef_id (null = platform)`, `checkouts` (one payment, many orders), `orders.chef_id/checkout_id/slot_label/commission_bps`, `payments.checkout_id`, `reviews` (replaces `feedback`), `payouts`, `customers.photo_url`, storage buckets `avatars` + `dishes`. Address distance is worked out per chef at query time.

---

## 22. Weekly meal packages (v1.2) — wins over §4–§7 and §21.4

### 22.1 Decided (2 Dec 2026)
| Topic | Rule |
|---|---|
| Ordering model | **Packages only.** Pay-per-meal next-day ordering is retired. |
| Package scope | One package = **one chef**. Each chef offers plans (price, meals, non-veg allowance); all values chef-set. |
| Daily choice | Same day: chef's menu is pushed at **8:00 AM**, reminder **9:30 AM** if no answer, then the chef sees the customer in **Pending** and can call/WhatsApp and record a customer-approved choice (who + when is stored). Unresolved at the chef's cutoff → **Unconfirmed – not scheduled**; no credit used. |
| Entitlements | Reserved at confirmation, **consumed when delivered**, released on eligible cancellation. Non-veg allowance tracked separately (reserved/consumed/released the same way), never exceeded (row-locked checks). Chef's daily capacity per dish enforced separately. |
| Add-ons | Chef-managed (name, photo, price, availability, max qty). Package covers the meal only; add-ons are **charged on top**, paid from Kutti Wallet first, then UPI. Cancelled add-ons are refunded (to wallet, or to UPI if paid by UPI). |
| Skips | Explicit skip keeps the meal credit and extends the package by one weekday; **max 2 skips per package**; unused credits **expire 2 weeks after the package end**. Unanswered days keep the credit but don't count as skips. |
| Kutti Wallet | Money only from refunds/cancellations (never an "unused allocation"). Append-only ledger with idempotency keys; balance = sum of entries; never negative; usable only inside HomeBite (closed-loop, not withdrawable — confirm with CA). Meal credits are shown separately from money. |
| Notifications | Server-scheduled push (expo-notifications, needs a development build) + the in-app inbox as fallback; each send logged once (no duplicates on retry). |
| Chat | Call + WhatsApp deep links (no in-app chat in this version). |
| Free first meal | **Removed** (2 Dec 2026). |
| Start & validity | Starts on the **next weekday after payment**; covers that chef's next **5 weekdays**; each explicit skip extends it by one weekday (max 2). |
| Cancelling a package | ~~Not allowed.~~ **Changed: customers can cancel any time, see §22.4.** Kitchen closed / verified failed delivery still → **Kutti Wallet**. |
| Selection cutoff | Default **10:30 AM** (changed 3 Dec, §22.3), chef-editable; 8:00 AM and 9:30 AM reminders are platform settings. |

### 22.3 Same-day flow & chef controls (3 Dec 2026)
| Topic | Rule |
|---|---|
| Menu timing | The chef publishes **today's** menu each weekday morning. Publishing opens the day at once: one order per active subscriber + "Today's menu is ready" (once each). |
| Reminders | **8:00** to anyone told before 8 who hasn't chosen; **9:30** second reminder; **9:45** the chef sees "Needs a call" and the customer is asked to call / WhatsApp the chef. Never auto-confirmed, auto-skipped or charged. |
| Cutoff | Default **10:30 AM**, chef-editable 10:00–11:30. After it: unresolved → "Not scheduled" (no meal used); the chef can still record a customer-approved choice. |
| Veg rule (per plan, chef's choice) | **Flexible** (default): non-veg is a maximum, veg any day. **Strict**: up to *meals − non-veg* veg and up to *non-veg* non-veg; enforced on the server when a choice is saved. Copied onto each package at purchase. |
| Kitchen progress | Separate from the order status (the order stays *confirmed* until delivered, so credits/limits/earnings are unchanged): **Cooking → Packed → On the way**, set for all meals at once, never backwards. Customers are notified at **On the way** and **Delivered**. |
| Capacity | Per dish: optional **daily limit** ("N left", sold out at 0, safe when two people take the last one). Per kitchen: optional **max subscribers**; when full, plans show "Full" and new purchases are refused. Paid customers are never affected. |

### 22.4 Decided since (30 Nov – 4 Dec 2026) — wins over §22.1 where they differ
| Topic | Rule |
|---|---|
| Plans & weeks | A chef's options are plans with the chef's own prices (pure veg, 1–5 non-veg days a week). Customers buy **1–4 weeks**: price × weeks, lunches × weeks, one shared non-veg pool, **2 skips per week**. |
| One package at a time | A customer has at most **one active package, with any chef**. To switch chefs they cancel first. Server: a second purchase is refused (`one_package_at_a_time`); starting a purchase closes their other unpaid ones; a late payment for an older purchase while another package is active is **refunded to UPI**, not started. |
| Cancelling a package | Allowed any time, takes effect **at once**. Today's lunch is cancelled too if the chef hasn't started it (before the chef's cutoff and no kitchen stage); otherwise today's lunch still comes. **Unused meals × (price ÷ meals)** (all of them = the full price) are refunded **to the UPI the package was paid with** (normal refund queue). Add-ons on a cancelled day are refunded as usual. Optional reason goes to the chef. Free test packages: nothing to refund. |
| Ratings | After delivery Kutti asks "How was the food?" on Home (not within 45 min of delivery, never while choosing / cooking / on the way) and in My orders: tap-to-rate stars, post or add a note. Last 7 days; "×" = ask later (per phone). |
| Sign-in codes | The 6-digit code is sent on **WhatsApp** (Meta WhatsApp Cloud API authentication template, ~₹0.115 + GST each) through the Supabase Send SMS hook. MSG91 SMS optional backup (needs DLT). Development sends nothing (test numbers). Google sign-in: not offered (phone OTP is needed anyway). |
| Lunch already cooking | Once the chef sets a kitchen stage (Cooking…), the customer can't change or skip that lunch, even before the cutoff (`already_cooking`). |
| No lunch offered | 8:30 AM nudge to a chef with subscribers and no menu. At the chef's cutoff, each subscriber who got no lunch that day (no menu, closed, paused kitchen) is told "your meal is saved" and the package runs one weekday longer (`missed_days`). |
| Not marked delivered | Lunches still *confirmed* at **4 PM** (`settings.auto_deliver_time`) are marked delivered automatically (`delivered_auto`); the customer can report "not received" for those until **9 PM**. |
| Meals about to expire | Reminder once per package, 2 days before the use-by date, offering to choose or cancel for a UPI refund. |
| Delivery address | The customer can move a package to another saved address (Kutti tab); applies to lunches not chosen yet; refused outside the chef's range; the chef is told. |
| Days off (chef) | Chef → Today → "Not cooking today?" (or Kitchen → Days off): pick today or a coming weekday + a reason. Chosen lunches are cancelled with the meal value to Kutti Wallet; unchosen days are removed and every subscriber is told at once ("your meal is saved"), then the package runs a weekday longer. Short notice (< 2 days) needs a confirmation. A coming closure can be reopened (subscribers told). Home shows "closed today" with the reason. |
| Delete account | Profile → Delete my account (store requirement): cancels an active package with the normal UPI refund, erases name / phone / photo / addresses / messages / review text, keeps orders and payments anonymised, removes the login; the number can sign up again. Chef accounts: deleted by HomeBite on request (subscribers / payouts first). |
| Customer tabs | **Home · Kutti · My orders · Profile.** Home = today (package card, Today card). Kutti = messages, Kutti Wallet, other chefs (shelf), package management (Cancel). |

### 22.2 How it maps onto the existing system
- Each package day is an **order** (`order_type = 'package'`) created at 8 AM for every active subscription, so the chef's delivery run, Delivered / Problem, refunds-to-verify and verified reviews all keep working.
- New order states: `awaiting_selection` → `confirmed` (by customer or chef) / `skipped` / `pending_chef` (after 9:30) / `unconfirmed` (cutoff passed) → `delivered` …
- A credit is **reserved** while an order is `confirmed`, **consumed** when `delivered`/`resolved`, **released** on cancellation; the same for the non-veg allowance.
- Package purchase uses the existing Razorpay checkout (a checkout linked to the subscription); add-on top-ups use Kutti Wallet first, then a small UPI checkout for the rest.


