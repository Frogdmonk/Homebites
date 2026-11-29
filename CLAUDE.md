> **Start here: read `CONTEXT.md` first.** It's the current hand-over (status, setup, decided rules, gotchas). This file is the original brief; `spec.md` wins where they differ.

# HomeBite — Project Context for Claude Code

> Read this whole file before doing anything.
> We build the app step by step using the 7-step playbook in Part B. Step prompts are in Part G.
> When I say "Run Step N", carry out that step's prompt from Part G.
> Once `spec.md` exists: **if CLAUDE.md and spec.md disagree, spec.md wins.**

---

## Part A — What we are building

**HomeBite** is an original **React Native + Expo (TypeScript)** mobile app for my homemade lunch subscription business in **Chennai, India** (starting around Sholinganallur, OMR).

Today I run everything by hand on WhatsApp Business and a Google Sheet. The app replaces that:

- **Customers** subscribe to a weekly plan, get tomorrow's menu every evening, choose VEG / NON-VEG / SKIP before the 9 PM cutoff, see their balance and credits, pay, renew, pause and give feedback.
- **I (owner / kitchen)** publish menus, see orders, get exact kitchen quantities, track payments, deliveries and credits, and manage customers.

Goals: cook exact quantities (no wastage), never let customers go over their plan, look professional, and make customers feel they're eating **real home-cooked food**.

This is **my own original product**: own name, art and screens. Do not copy any existing app or brand (Swiggy, Zomato, Zepto, etc.).

---

## Part B — How we work (7-step playbook)

Adapted from the "Build a Mobile App with Claude Code — 7-Step Playbook":
https://app.notion.com/p/Build-a-Mobile-App-with-Claude-Code-7-Step-Playbook-4254398ce5bc81e3bd0ad23f943317b6

The original playbook rebuilds an existing app. We're building our own business app, so Step 1 is a spec instead of competitor research. Many decisions are already made (Parts C–F).

| # | Step | Output |
|---|------|--------|
| 1 | Product spec from the decisions in this file | `spec.md` |
| 2 | Logo & mascot (tiffin-carrier direction, Part F) | 3 variations → I pick one |
| 3 | Style guide (palette already chosen, Part F) | `style-guide.md` |
| 4 | Design every screen + clickable prototype | prototype |
| 5 | Build the real app in phases | Expo project |
| 6 | Test & fix until a clean round | `test-log.md` |
| 7 | Launch pack | `/launch` |

**Working rules**
- All steps run in one Claude Code session so later steps can read earlier files.
- **Stop at the end of each step** and wait for my approval.
- No app code before Step 5.
- If something is unclear or missing, ask me. Don't guess, especially about money.
- Separate mascot parts (Step 2) are what let Step 5 animate the mascot in plain code.

**Practical notes**
- Test notifications and motion on a real phone, not only a simulator.
- If Expo Go updates and the app stops opening, upgrade the project's Expo SDK.
- Music for promo videos must be royalty-free and sourced separately.

**Reference docs**
- Expo: https://docs.expo.dev
- Supabase phone sign-in (incl. test phone numbers): https://supabase.com/docs/guides/auth/phone-login
- MSG91 (production SMS OTP, India): https://msg91.com

---

## Part C — Business context

### C1. Brand
- **Name:** HomeBite – Homemade Meals
- **Tagline:** "Your Daily Dose of Homemade Happiness"
- **Who it's for:** bachelors, IT professionals and busy working people away from home
- **Promise:** fresh, hygienic, affordable homemade food, like lunch packed from home
- **Hours:** 7 AM – 10 PM · **Meals:** lunch only, Mon–Fri
- **Tone:** warm, friendly, simple English, light emoji (🍱 ❤️ 🌱 🍗)

### C2. The four plans (main products)
All plans = **5 weekday lunches per week**. Customers pick the dish each day from the daily menu, within their plan.

| Plan | Weekly entitlement | Seed weekly price |
|------|-------------------|-------------------|
| Pure Veg | 5 veg | ₹425 |
| 2-Day Non-Veg | up to 2 non-veg, rest veg | ₹479 |
| 3-Day Non-Veg | up to 3 non-veg, rest veg | ₹509 |
| Full Non-Veg | up to 5 non-veg (veg allowed any day) | ₹565 |

- Seed per-meal prices: **Veg ₹89, Non-Veg ₹119**. Used only for mid-week joins, the free meal's value and future extras.
- Weekly prices ≈ 5% below the per-meal total. **Delivery is included.**
- **Every price is seed data. The owner sets the real prices in the app.**

### C3. Daily menu
Each day has one veg option and one or more non-veg options (chicken / fish / egg). The owner marks one non-veg option as the **default**.

Sample rotation (seed data):

| Day | Veg | Non-veg |
|-----|-----|---------|
| Mon | Sambar rice, potato fry, curd | Rice, chicken curry, boiled egg |
| Tue | Lemon rice | Egg curry |
| Wed | Rasam rice | Chicken gravy |
| Thu | Chapati kurma | Fish curry |
| Fri | Veg biryani | Chicken biryani |

Tone reference for menu notifications and screens (from my current WhatsApp broadcast):
```
🍱 HOMEBITE – TOMORROW'S MENU IS READY!
Hello Foodies! ❤️ Fresh homemade food, prepared with love and delivered to your doorstep.
🌱 VEG – Sambar Rice • Potato Fry • Curd
🍗 NON-VEG – Steamed Rice • Homemade Chicken Curry • Boiled Egg
⏰ Order closing time: 9:00 PM today.
HomeBite – Your Daily Dose of Homemade Happiness.
```

Tone reference for order confirmation:
```
✅ ORDER CONFIRMED! Hi Rahul, your homemade meal has been booked.
📅 Monday · 🍗 Chicken Curry Combo · 📍 Sholinganallur · ⏰ 12:30 – 1:00 PM
Thank you for choosing HomeBite! Eat well. Stay happy. ❤️
```

### C4. Daily cycle (Asia/Kolkata, all times owner-editable)

| Time | What happens |
|------|-------------|
| 7:00 PM | Tomorrow's menu published + notification (Monday's menu goes out **Sunday** 7 PM) |
| 8:30 PM | Reminder to customers who haven't chosen |
| 9:00 PM | **Cutoff** (Sun–Thu): server job confirms all orders |
| 9:15 PM | Kitchen summary ready (dish counts) |
| 7:00 AM | Cooking starts |
| 10:30 AM | Packing & quality check |
| 11:30 AM | Deliveries start |
| 1:00 PM | All deliveries confirmed |
| 2:00 PM | Feedback request |

Delivery slots (seed): **12:00–12:30** and **12:30–1:00**.

### C5. Business rules
1. Orders close at 9 PM for the next day. Before 9 PM an order is **selected** (changeable); after 9 PM it is **confirmed** (locked).
2. Veg and non-veg are prepared, stored and packed separately.
3. Payment is weekly, in advance.
4. Subscription meals are tracked against actual deliveries.
5. Delivery completion is confirmed with the customer.

### C6. Free first meal
- One free standard meal per new customer: the customer's choice of **veg or standard non-veg**.
- Customer must register name and delivery location, inside the delivery area.
- No cash alternative. Premium items are chargeable (premium is off in v1).
- Daily cap: **3 free meals/day** (owner-editable).
- Feedback request after delivery.

### C7. Customer IDs and labels
- ID **HB001, HB002…** assigned at **registration** (New Enquiry customers get one too).
- Labels worked out **automatically** from plan, subscription and payment status: New Enquiry, Free Meal, Active (plan name), Payment Pending, Paused, Inactive.
- Show **one main label + a small secondary tag** (e.g. "Active 3-Day NV" + "Payment pending – next week").
- Plus one **manual owner note** per customer.

### C8. What the app replaces (my current Google Sheet). The data must cover all of this
Customer Database (ID, name, plan, phone) · Daily Orders (date, customer, meal, status) · Subscription Payments (customer, plan, validity, paid/pending) · Daily Kitchen Summary (veg / chicken / fish / egg counts).

WhatsApp quick replies that become in-app messages: menu, order confirmed, payment reminder, free meal, welcome, feedback request, renewal.

### C9. Launch & growth
Start with ~10 customers → 25 → 50 → 100. The app runs **alongside WhatsApp** at first: the 7 PM WhatsApp broadcast continues and carries the app download link.

---

## Part D — Decided business logic

### D1. Ordering & allowance
- **No choice by 9 PM** → customer gets their saved default meal; if their non-veg allowance is used up → veg.
- Non-veg counts are a **maximum**: a 2-Day NV customer may take 5 veg.
- **Egg counts as non-veg.**
- **Pure Veg** customers never see non-veg options.
- **Full Non-Veg** customers may pick veg on any day.
- Allowance is used **at the cutoff** (when the order is confirmed).
- Changes (meal, skip) allowed until 9 PM; locked after.

### D2. Credits (one credits table, each credit has a source)
| Source | Counts toward 2/week skip limit? | Expiry | If customer stops subscribing |
|--------|-------------------------------|--------|------------------------------|
| Skip before cutoff (customer's choice) | Yes, max **2 per week** | 2 weeks | Expires, no cash back |
| Kitchen closed (owner) | No | 2 weeks | Owner can refund (UPI/cash) and mark refunded |
| Failed / cancelled delivery (owner) | No | 2 weeks | Owner can refund (UPI/cash) and mark refunded |

- Skips **after** the cutoff are lost (no credit).
- **Credit value = the plan price the customer paid that week ÷ 5.** Credits are **money off next renewal**. They never add meals or change the non-veg allowance.
- Unused credits are **applied automatically** to the renewal amount, shown as a line item.
- Reminder **2 days before** a credit expires.
- The payments screen explains the credit rules in 1–2 plain sentences.

### D3. Payments & renewal
- **v1: no payment gateway.** Show the owner's UPI ID / QR code. Accept **UPI and cash**; the owner marks payments as paid. Structure the code so **Razorpay** can be added later.
- **No ordering while payment is pending**, with an owner override per customer ("allow orders while pending").
- **Renewal:** next week's subscription is auto-created **Friday** as *pending*. Payment due **Sunday 9 PM**. Reminders Friday evening and Sunday 6 PM. Unpaid → no Monday meal; paying later counts as a mid-week join.
- **"Pause next week"** button: no renewal, no reminders; the customer is told credits keep expiring on schedule.
- **Mid-week join:** non-veg allowance = min(plan's non-veg count, days left). Price = that mix at the owner's **current per-meal prices** (no plan discount). Show the breakdown before payment.
- **Price changes:** already-paid subscriptions keep the price they were bought at. **Store the price on every subscription and payment record.** New prices apply from the next renewal.

### D4. Delivery
- Delivery areas = owner-editable list. Seed: **Sholinganallur** (I'll add the rest, roughly 5 km around the kitchen). Optional per-area delivery charge field, seeded at ₹0.
- Customer sets a **preferred slot**; the owner can move them; no slot limit in v1. The owner's delivery list shows the **order count per slot**.
- Owner can mark a delivery **failed** → credit (D2) + customer notified.

### D5. Kitchen-closed days
- The owner marks dates closed (festivals like Pongal, holidays). Customers are notified **at least 2 days ahead** → that day becomes a credit (doesn't count toward the skip limit).
- **Emergency closures** with less than 2 days' notice are allowed with a warning to the owner; customers are notified immediately; same credit.

### D6. Scope for v1
- Only the **owner** logs in on the business side. Store `role` (customer / owner) so a delivery-staff role can be added later.
- Kitchen summary = **dish counts only** (no ingredient quantities).
- **Premium upgrades off:** keep `is_premium` and `extra_price` fields on menu items, switched off.
- **One-off single-meal orders** for non-subscribers: not in v1; keep the data model ready.

### D7. Owner-managed vs calculated
- **Owner enters (nothing hardcoded):** plan and per-meal prices, dishes and daily menus, default dishes, delivery areas, slots, delivery charges, cutoff and reminder times, free-meal cap, kitchen-closed days, payment status, refunds, customer notes and overrides.
- **App calculates:** non-veg allowance left, credit value, mid-week join price, renewal amount after credits, kitchen counts, customer labels.
- All values in this file are **seed data for development**.

---

## Part E — Technical requirements

### E1. Stack
- **Expo (latest stable SDK) + React Native + TypeScript**, **Expo Router**
- **Supabase**: auth, Postgres, row-level security (RLS), scheduled jobs / Edge Functions
- Must run in **Expo Go** during development (Android and iPhone)

### E2. Auth
- Phone number + OTP. **Development:** Supabase test phone numbers (no SMS cost).
- **Production:** MSG91. Supabase has no built-in MSG91 provider, so use a Supabase **Send SMS auth hook** (Edge Function) that calls MSG91. Production SMS in India needs **DLT registration** (sender ID + OTP template).

### E3. Security & server-side rules
- Customers see only their own data; only the owner sees kitchen/admin screens (RLS).
- Enforce on the **server** (DB functions / constraints / scheduled job), not only in the UI:
  - 9 PM cutoff in IST, whatever timezone the phone is set to
  - non-veg allowance per plan; Pure Veg never orders non-veg
  - one free meal per customer + daily cap
  - skip-credit limit (2/week) and credit expiry
  - no ordering while payment is pending (unless owner override)
- **Cutoff job** at 9 PM IST Sun–Thu: apply defaults to anyone who hasn't chosen, confirm orders, use up allowance, turn pre-cutoff skips into credits.

### E4. Data model (starting point; refine in spec.md)
customers (HB### ID, name, phone, address, area, preferred slot, default meal, role, owner note, allow-pending override) · plans (name, veg max, non-veg max, current price) · subscriptions (customer, plan, week start/end, **price paid**, status pending/active/paused/expired, veg used, non-veg used) · menu_days (date, published) · menu_items (day, veg/non-veg, dish type chicken/fish/egg/veg, name, is_default, is_premium, extra_price) · orders (customer, date, item, status selected/confirmed/skipped/delivered/failed, slot) · credits (customer, source, value, created, expires, used/refunded) · payments (customer, subscription, amount, method UPI/cash, status, credits applied) · delivery_areas (name, charge) · delivery_slots · kitchen_closures (date, reason, emergency flag) · free_meals · feedback (order, rating, comment) · notifications (in-app inbox) · settings (times, caps, UPI ID/QR).

### E5. Notifications
- **In-app notifications inbox** (works in Expo Go) for menu published, order confirmed, reminders, credits, closures, renewal.
- **Local notification** for the 8:30 PM reminder (works in Expo Go).
- Remote push needs a development build: explain the steps when we get there.

### E6. Design constraints
- Many customers use **small budget Android phones** (~360dp wide): big tap targets, readable text, works in bright sunlight.
- Standard Indian **veg (green) / non-veg (brown)** food marks on every meal.
- All text meets **WCAG AA (4.5:1)**.

---

## Part F — Brand decisions already made

### F1. Colour palette: "A · Turmeric & Aubergine" (chosen)
| Role | Colour | Hex |
|------|--------|-----|
| Primary (buttons, headings, primary text) | Aubergine | #4A2545 |
| Accent (fills, badges, highlights, mascot background) | Turmeric | #F2A900 |
| Background | Rice cream | #FFF8EC |
| Text / ink | Ink | #2A1A2B |

Rules:
- Aubergine on cream = 12.8:1. Use it for buttons and text.
- **Turmeric is never used for text on cream (only 1.9:1).** Text on turmeric must be Ink (8:1+).
- Brand colours must never look like the veg (green) / non-veg (brown) marks.
- Why this palette: turmeric = the colour of South Indian home cooking and auspicious in Tamil homes. Aubergine = trust, and it stands out against Swiggy orange and Zomato red. Best contrast of the options.

### F2. Logo direction: steel tiffin carrier (chef-hat logo rejected)
- **Rejected:** chef hat (signals restaurant/professional chef, the opposite of "homemade") and bite mark (signals snacking, not a proper meal).
- **Direction:** a **stacked steel tiffin carrier (dabba)** with:
  - the carrying handle on top shaped like a **small roof** (home)
  - **one soft curl of steam** (freshly cooked today)
  - **fully rounded corners and soft curves** (warmth and care; rounded logos read as soft and warm)
- Wordmark "HomeBite" in a rounded font.
- Must stay recognisable at **24px, 40px and 72px**.
- **Avoid:** chef hats, cutlery, scooters, **green leaves / banana leaf** (would read as "veg only" and clash with the veg mark), words like "diet". "Healthy" should feel like *real food like home*, not salads.

### F3. Mascot: the tiffin carrier itself
- The tiffin carrier as a friendly character, built from **separate animatable parts** (lid, stacked boxes, eyes, steam) so it can blink, bounce its lid and puff steam in code.
- Logo and mascot must look like one family.
- Used inside the app (empty states, order confirmed, onboarding), not as the app icon.

---

## Part G — Step prompts

### Step 1 — Product spec
```
Read this whole CLAUDE.md. Write spec.md from Parts C, D, E and F with sections:
Overview · Roles · Plans & Allowance · Daily Cycle & Cutoff Job · Credits · Payments & Renewal · Delivery · Kitchen Closures · Free Meal · Labels · Owner-managed vs Calculated · Data Model (tables, key fields, statuses) · Screen List (both roles) · Notifications · Security/RLS · Out of scope for v1 · Launch checklist.

Most decisions are already made, so don't re-ask them. Only ask me about:
- anything missing or contradictory you find
- my actual delivery areas
- whether the seed prices should stay (I'll check them against my costs)
Then stop.
```

### Step 2 — Logo & mascot
```
Using spec.md and Part F of CLAUDE.md, design the logo in the tiffin-carrier direction (F2) with palette A (F1).
Show 3 variations side by side (e.g. steam as a plain curl vs steam forming a small heart; roof handle subtle vs obvious), each:
- as an app icon at 24px, 40px and 72px
- with the HomeBite wordmark in a rounded font
Then design the tiffin-carrier mascot (F3) from separate animatable layers (lid, boxes, eyes, steam) and show it next to each logo.
Nothing may resemble Swiggy, Zomato, Zepto or any existing brand. Stop so I can choose.
```

### Step 3 — Style guide
```
I choose logo variation [1/2/3].
Create style-guide.md using palette A (F1), with:
- colour tokens + a contrast table for every text/background pair (all must pass WCAG AA)
- typography (rounded, friendly, readable on small Android screens; include Tamil-friendly fallback fonts)
- spacing, corner radius, shadows
- components: buttons, meal card with veg/non-veg marks, countdown to cutoff, allowance meter, credit chip, label + secondary tag, notification item, empty state with mascot
- mascot usage rules and animation notes (blink, lid bounce, steam puff, happy reaction)
Show one sample "Choose tomorrow's meal" screen. Stop for approval.
```

### Step 4 — Design every screen
```
Using spec.md and style-guide.md, design every screen for both roles.

Customer: onboarding + phone sign-in · registration (name, address, area, preferred slot, default meal) · claim free meal · choose plan / subscribe (incl. mid-week join price breakdown) · home (tomorrow's menu with VEG / NON-VEG / SKIP, countdown to 9 PM, non-veg left this week) · order confirmed · my week (selected / confirmed / skipped / delivered / failed) · credits (source, value, expiry) · payments & renewal (UPI QR, credits applied, pause next week, credit rules text) · notifications inbox · feedback · profile & settings.

Owner: publish tomorrow's menu (veg, non-veg options, default, prices) · today's orders (filter by status) · kitchen summary (veg / chicken / fish / egg) · delivery list (count per slot, move slot, mark delivered / failed) · customers (main label + secondary tag, note, allow-pending override, refund credit) · payments (paid / pending, mark UPI/cash, reminder) · kitchen closures (incl. emergency warning) · settings (prices, areas, slots, charges, times, free-meal cap, UPI ID/QR).

For each screen list states: empty, loading, error, success, after cutoff, allowance used up, payment pending, kitchen closed.
Build a clickable prototype linking all screens. List open questions. Stop.
```

### Step 5 — Build the real app
```
Build the app following Part E of CLAUDE.md, spec.md and style-guide.md exactly.
Work in phases and stop after each one so I can test in Expo Go:
1. Project setup, Supabase schema + RLS + DB functions + cutoff job, seed data (HB001–HB005, one week of menus, seed prices), phone auth with test numbers
2. Customer flow
3. Owner flow
4. Credits, renewal, pause, closures, notifications inbox + local reminder
5. Mascot animation and polish
When finished, give me the exact commands to run it and open it in Expo Go, plus a README covering Supabase setup and the production MSG91 + DLT steps.
```

### Step 6 — Test & fix
```
Test thoroughly.
Screens: small Android (360dp), large Android, smallest iPhone, largest Pro Max. Look for clipped text, overlaps, safe-area problems, keyboard covering inputs, broken taps, contrast.
Logic: automated tests + manual checks for:
- cutoff at 9 PM IST even with the phone in another timezone; selected → confirmed
- default meal applied; falls back to veg when allowance is used up
- non-veg allowance per plan; Pure Veg never sees non-veg; egg counts as non-veg
- skip credits max 2/week; closure and failed-delivery credits don't count; 2-week expiry; expiry reminder
- credit value uses the price paid; credits auto-applied at renewal
- Friday auto-renewal, Sunday 9 PM deadline, unpaid → no Monday meal, pause next week
- mid-week join allowance and price
- price change doesn't affect already-paid subscriptions
- no ordering while pending unless override
- free meal once per customer + daily cap
- kitchen counts match orders
- a customer cannot read another customer's data
Fix everything, log it in test-log.md, and repeat until a round finds zero issues.
```

### Step 7 — Launch pack
```
Create the launch pack in /launch:
1. Google Play + App Store screenshots at required sizes, each with a short headline
2. 15–30s preview video of the app in use
3. 2–3 vertical promo videos for Instagram / WhatsApp Status
4. Store copy: name, short + full description, keywords
5. Plain-language privacy policy matching what we collect (name, phone, address, orders, payments)
6. WhatsApp message + printable poster inviting existing customers to download, with the free first meal offer
7. Launch checklist: FSSAI registration, MSG91 + DLT (sender ID, OTP template), Supabase production setup, store accounts
List what's inside.
```
