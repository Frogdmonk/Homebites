# HomeBite — project context (read this first)

> **For a new Claude Code session or a new developer.** This file is the hand-over: what HomeBite is, what's built, how to run it, the rules that were decided, and the traps already found. Last updated **30 Nov 2026**.
>
> **Read order:** this file → `spec.md` (the product spec; **wins over CLAUDE.md** where they differ, see its change log) → `style-guide.md` (design system, colour v2 + dark mode) → `README.md` (setup detail) → `CLAUDE.md` (the original brief and the 7-step playbook) → `screens.md` (early screen inventory).

---

## 1. What HomeBite is

An original **React Native + Expo (TypeScript) + Supabase** app for a homemade-lunch business in **Chennai (Sholinganallur / OMR)**. It started as one kitchen and is now a **marketplace of home chefs**:

- **Customers** buy a **weekly meal package** from one nearby home chef. They choose the number of non-veg days a week and 1–4 weeks. Every weekday the chef posts **today's menu**; the customer picks a dish or skips by the chef's cutoff (default **10:30 AM**). Lunch is delivered by the chef.
- **Chefs** sign up through a Kutti-guided onboarding and set their kitchen, delivery range and charge, dishes, package prices, add-ons and capacity. They post the menu each morning, see who chose what, cook, and deliver with a route planner.
- **Owner** (the business): collects all payments and pays chefs weekly (commission owner-editable, 0% now).
- **Kutti** is the brand mascot: a boy chef, an animated SVG rig. He hosts screens, guides onboarding, and reacts to actions.

Brand: **HomeBite – Homemade Meals**, "Your Daily Dose of Homemade Happiness". Logo: a chef hat inside a rounded house. Fonts: **Fraunces** (food and big moments), **Plus Jakarta Sans** (UI), **Baloo 2** (Kutti speaking).

---

## 2. Where we are (status)

The playbook (CLAUDE.md Part B) is at **Step 5: build the real app**. Customer and chef apps are built and working on a phone in Expo Go.

**Built (this order of evolution, see spec.md change log):**
1. Pay-per-meal single kitchen (retired).
2. **Marketplace** (spec §21): chef onboarding, nearby chefs, mixed-chef checkout (retired with pay-per-meal), verified reviews, payouts.
3. **Weekly packages** (spec §22, §22.3): same-day menus, reserved/consumed meal credits, a non-veg allowance (flexible or strict, per plan), skips (2 per week), add-ons paid from the **Kutti Wallet** first (an append-only ledger), kitchen progress (Cooking → Packed → On the way → Delivered), dish daily limits, a kitchen-wide cap, packages of 1–4 weeks, package prices set by the chef.
4. **Customer UI:**
   - Home = today: Kutti host card, a package card with a meal donut (veg / non-veg slices) and week strip, the Today card (Choose my lunch / Skip today). Chef offer cards only for people without a package; with one, a single “More home chefs near you” link to the Kutti tab.
   - Tabs: Home · Kutti · My orders · Profile. Kutti tab (most-used first, short sections with “See all”): Kutti host (refund → new messages → package running out → wallet), Kutti Wallet card (ⓘ explains it), Messages (latest 3), Explore home chefs (swipe shelf), Your package (compact row + Cancel package; the full package card lives on Home only), recently ended packages with refunds, Wallet activity (latest 3), Help.
   - Cancel package (`package-cancel.tsx`, RPCs `cancel_package_quote` / `cancel_package`): takes effect at once; today's lunch is cancelled too unless the chef has started (past the cutoff or a kitchen stage); unused meals × meal value refunded to the UPI it was paid with via the normal refund queue; optional reason goes to the chef.
   - My orders cards: date tile + dish photo (or Kutti's face on a day without a dish). A package day opens its own page (`PackageDayView` in `order/[id].tsx`): dish hero, Kutti status / review ask, kitchen progress, dish + add-ons, package left, delivery.
   - Choose screen, chef profile (ratings, menu served, reviews), My orders, Kutti Wallet, location picker (Kutti pin), profile with Appearance.
   - Kutti asks “how was the food?” (`components/ReviewAsk.tsx` + `lib/reviews.ts`): tap-to-rate stars inside his card, a Kutti reaction per star, Post or Add a note (opens feedback with the stars pre-set). Shown at the top of My orders, and on Home in place of the host card when nothing urgent is happening (not within 45 min of delivery). Covers the last 7 days; “×” = later, remembered on the phone (`hb.reviewLater`). Order cards show your stars or a Kutti “Rate” pill.
5. **Chef UI:**
   - Today board: counts, what to cook, needs-a-call, subscriber list, kitchen progress, and a delivery route that opens Google Maps (nearest first).
   - Menu: post today's menu, "Same as Monday", sold out / limits.
   - Library (dishes / plans / add-ons), Package prices, Subscribers and subscriber detail, Kitchen settings (capacity, cutoff, delivery).
6. **Design:** Apple-style native tabs and headers, spring motion, the Kutti "curtain" page transitions, **colour v2** ("calm canvas, one voice, one spark") and **dark mode** (System / Light / Dark).
7. **Dev tools:** a free test subscription, a test clock, "Start today over".

**Not done yet (backlog, in rough priority):**
- **W4 push notifications:** `expo-notifications` + a `send-push` Edge Function that drains `push_outbox`. Needs a **development build** (Expo Go can't receive remote push). The in-app inbox already works.
- Owner admin settings screen (commission, lunch windows, platform times); owner app is minimal (`(owner)/today.tsx`).
- **Step 6 (test & fix on devices)** and **Step 7 (launch pack)** of the playbook.
- Production: MSG91 + DLT for SMS OTP (Send SMS hook Edge Function `send-sms` exists), Razorpay live mode, FSSAI, store accounts.
- Nice-to-haves discussed: half-star ratings, "shortest overall route" option for delivery, kitchen photo galleries.

---

## 3. Product rules that are decided (don't re-ask)

Full detail: `spec.md` §21, §22, §22.3 and the change log. Key points:

| Topic | Rule |
|---|---|
| Ordering | **Packages only.** A package is with **one chef**. |
| Package options | Each chef offers plans = options (Pure veg, 1–5 non-veg days a week), **price set by the chef** (Package prices screen). Customer picks an option + **1–4 weeks**: price × weeks, lunches × weeks, **shared non-veg pool** (2/week × 2 weeks = 4 to use any day), **2 skips per week**. |
| Veg rule | Per plan, chef's choice: **flexible** (non-veg is a max, veg any day; default) or **strict** (up to meals−nv veg). Enforced on the server. |
| Start | The next weekday after payment (free test packages may start today). |
| Daily flow | The chef posts **today's** menu (never the day before) → subscribers are told at once; reminders **8:00** (only if posted before 8) and **9:30**; **9:45** "needs a call" to the chef + "please call your chef" to the customer; cutoff default **10:30** (chef-editable 10:00–11:30) → unanswered = "Not scheduled", **no meal used**. Never auto-confirm or auto-skip. |
| Credits | Reserved when a dish is confirmed, consumed when delivered, released on change/skip. Derived (`internal.sub_usage`), not stored. |
| Skips | Explicit only; the meal stays in the package and it runs a weekday longer. |
| Kutti Wallet | Money only from refunds/cancellations (e.g. the chef can't deliver). Pays add-ons first, then UPI. Append-only ledger with idempotency keys, never negative, closed-loop (not withdrawable; confirm with CA). Meal credits are shown separately and are **not money**. |
| No cancellation | Packages can't be cancelled; unused meals expire 2 weeks after the package ends. |
| Capacity | Per dish: optional daily limit ("N left", sold out at 0). Per kitchen: optional max subscribers ("Full" stops new sales; paid customers are never affected). |
| Kitchen progress | Separate `kitchen_stage` column (the order stays `confirmed` until delivered). Customer notified at **Out for delivery** and **Delivered** only. |
| Free first meal | **Removed.** |
| Chat | Call + WhatsApp deep links (no in-app chat). |
| Payments | Razorpay (test mode now, `PAYMENTS_MODE=test`), UPI, the owner collects, pays chefs weekly. |
| Privacy | A chef's exact kitchen pin is **never** sent to customers (rounded distances, area name only). Reviews show the first name + photo only. |

---

## 4. Tech stack & versions (pinned — read the gotchas)

- **Expo SDK 58**, `expo` pinned **exactly to `58.0.26`** (see §9), React Native 0.88, React 19.3, **Expo Router ~58** (typed routes, routes in `app/src/app`), React Compiler on.
- Reanimated 4.7 + react-native-worklets 0.13, react-native-svg, expo-image, expo-linear-gradient, expo-location, expo-image-picker, react-native-webview (OpenStreetMap via Leaflet; no Google Maps billing).
- **Supabase:** Postgres + RLS, security-definer RPCs with snake_case error codes, `internal` schema helpers, pg_cron `run_due_jobs()` every 5 min, Storage (`avatars`, `dishes`), Edge Functions (`create-payment`, `razorpay-webhook`, `process-refunds`, `geo`, `send-sms`).
- **DB tests:** PGlite (Postgres in WASM) in `supabase/tests/db` (**245 checks**, no Docker).

---

## 5. Repo map

```
CONTEXT.md          ← this file
CLAUDE.md           original brief + 7-step playbook (spec.md wins where they differ)
spec.md             product spec (§21 marketplace, §22 packages, §22.3 same-day; change log at top)
style-guide.md      design system: colour v2 + dark mode tables, type, components, Kutti rules
README.md           setup: Supabase, SQL order, test accounts, running in Expo Go, MSG91/DLT notes
screens.md          early screen inventory
brand/              logo + mascot sources (SVG parts), prototype, style artifacts
app/                the Expo app
  app.json          name, icons, splash, userInterfaceStyle "automatic"
  .env.example      copy to .env (Supabase URL + publishable key ONLY)
  src/app/          routes (Expo Router)
    _layout.tsx     fonts, AppearanceProvider (light/dark), AuthProvider, role-guarded route groups
    (auth)/         welcome, sign-in, otp
    (register)/     Kutti onboarding: customer or chef
    (customer)/     tabs: home, orders, kutti (wallet), profile; + today/[id] (choose), package-buy,
                    chef/[id] (profile), location (Kutti pin map), address(es), order/[id], pay/[id], dish/[id], feedback
    (chef)/         tabs: kitchen (Today), menu (Today's menu), earnings, chef-settings; + library, pricing,
                    plan-edit, addon-edit, dish-edit, record/[id], subscribers, subscriber/[id]
    (owner)/today   minimal owner admin
    dev-clock.tsx   DEVELOPMENT ONLY test clock + "Start today over"
  src/components/   ui (T, Button, Field, Chip, Segmented, Banner, FoodMark), Package (PackageCard, MealDonut,
                    WeekStrip, TodayHero, StageTracker), ChefOffer, KuttiHost, KuttiLive (animated rig), Kutti,
                    Chef (Avatar, Stars), Dish, List, Screen/TopBar, Motion, Press, PresetInput, MapView…
  src/lib/          api.ts (customer RPCs/types), chef.ts (chef RPCs/types), auth, supabase client, theme (appearance),
                    route.ts (delivery route ordering + Google Maps links), errors (code → friendly text), format, nav, curtain…
  src/theme/tokens.ts  colours (LIGHT/DARK palettes, roles), GRAD, SHADOW, TYPE, springs
supabase/
  migrations/       run IN ORDER (see §6)
  seed.sql          DEVELOPMENT ONLY test data (owner, 3 chefs, 5 customers, menus, reviews) — never in production
  seed-packages.sql DEVELOPMENT ONLY plans/add-ons for the test chefs (safe to re-run)
  dev-tools.sql     DEVELOPMENT ONLY: free subscribe, test clock, run jobs, reset today — never in production
  reset-dev.sql     DEVELOPMENT ONLY: wipes everything
  functions/        Edge Functions (deploy with Verify JWT off where noted in README)
  tests/db/run.mjs  the DB test suite
  archive/          old single-kitchen migrations (reference only, don't run)
```

---

## 6. Setting up on a new machine

1. **Clone**, then install:
   - `cd app && npm install`
   - `cd supabase/tests/db && npm install` (for the DB tests)
2. **Env:** `cp app/.env.example app/.env` and fill in `EXPO_PUBLIC_SUPABASE_URL` + `EXPO_PUBLIC_SUPABASE_KEY` (publishable key). **Never** put the service-role / secret key or the Razorpay secret in the app. `.env` is git-ignored.
3. **Supabase** (the owner pastes SQL in the dashboard SQL Editor by hand; no CLI). On a fresh project, run **in this order**:
   1. `20261201000001_schema.sql`
   2. `…002_functions.sql`
   3. `…003_security.sql`
   4. `…004_schedule.sql` (pg_cron)
   5. `…005_storage.sql`
   6. `20261202000006_package_states.sql` (enum values: must be its own run)
   7. `…007_packages.sql`
   8. `…008_package_contact.sql`
   9. `…009_dish_limit.sql`
   10. `20261203000010_same_day_flow.sql`
   11. `…011_package_weeks.sql`
   12. `…012_chef_profile.sql`
   13. `20261204000013_package_cancel_status.sql` (enum value on its own)
   14. `…014_package_cancel.sql`
   15. `…015_one_package.sql` (one package at a time, any chef)
   16. `…016_logic_audit.sql`, 17. `…017_missed_days_address_delete.sql`, 18. `…018_chef_closures.sql`
   19. Dev only: `seed.sql`, then `seed-packages.sql`, then `dev-tools.sql`

   Then turn on Phone auth with **test numbers** (README §1.3: `919000000000…919000000009` = OTP `123456`). Deploy the Edge Functions (README).
4. **Run:** `cd app && npx expo start --lan --port 8081`, and open it in **Expo Go**.
   - If the phone can't connect, set `REACT_NATIVE_PACKAGER_HOSTNAME=<this PC's LAN IP>`.
   - After changing `app.json`, restart the dev server.
5. **Checks before you say "done":**
   - `npx tsc --noEmit`
   - `npx expo lint`
   - `cd supabase/tests/db && npm test` (must stay all green)
   - an iOS bundle build: `curl` the Metro bundle URL, or `npx expo export --platform ios`

**Test accounts (dev seed):**
- Owner: `9000000000`
- Chefs: Lakshmi `9000000006` (Sholinganallur), Meena `…07`, Rahim `…08`
- Customers: `…01`–`…05`
- OTP is always `123456`.

Note: the live dev DB has been edited by hand during testing, so some seeded customers may no longer have profiles.

**Try the daily flow any day (dev):** Profile/Kitchen → **Test clock** → 7:30 AM. As a customer: a chef's package → **🧪 Subscribe free**. As the chef: Menu → Post. As the customer: choose. Step the clock forward (9:35 / 9:50 / 10:35 / 12:30). **Start today over** resets the day. The test clock is **global** for the whole database; set it back to real time when done.

---

## 7. Data & server conventions

- **Money in paise** (integers). **Dates in IST** (`internal.ist_today()`, `internal.app_now()` honours the dev test clock).
- Every package day is an `orders` row (`order_type='package'`). Statuses:
  - `awaiting_selection` → `confirmed` / `skipped` / `pending_chef` (after 9:45) / `unconfirmed` (cutoff passed) → `delivered` / `delivery_issue` / `resolved` / `cancelled`
  - plus `kitchen_stage` (preparing / prepared / out_for_delivery).
- Credits: `internal.sub_usage(sub)` gives used, reserved, remaining, nv_*, veg_* (veg_flexible, veg_max, veg_remaining), skipped. The skip limit comes from `internal.sub_max_skips(sub)` (per package = 2 × weeks).
- Key customer RPCs:
  - `package_chefs`, `buy_package(plan, address, window, weeks)`, `my_packages`, `package_day`
  - `package_choose`, `package_skip`, `package_day_contact`, `my_wallet`, `chef_profile`
  - `preview_location`, `register_customer`
- Key chef RPCs:
  - `chef_me`, `chef_publish_menu`, `chef_menu`, `chef_package_day` (board), `chef_set_stage`, `chef_record_choice`
  - `chef_set_menu_item` (sold out/capacity), `chef_save_plan`, `chef_set_plan_veg_rule`, `chef_save_addon`, `chef_save_dish`
  - `chef_set_dish_limit`, `chef_set_dish_active`, `chef_set_capacity`, `chef_kitchen_load`, `chef_set_selection_cutoff`
  - `chef_subscribers`, `chef_delivery_run`, `chef_mark_delivered`
- Jobs: `run_due_jobs()` (pg_cron) → `run_package_jobs()` + `run_same_day_jobs()`. Publishing today's menu opens the day via a trigger on `menu_days`.
- Security: RLS everywhere; customers see only their own data; chefs only their own kitchen. Error codes are mapped to friendly text in `app/src/lib/errors.ts`, so add new codes there.
- **Enum values must be added in a separate migration** from where they're used (Postgres rule). Changes after a migration has been run go in a **new** numbered migration; the owner runs each by hand.

---

## 8. App conventions

- **Colours:** always read at render time from `C` in `theme/tokens.ts`; never hard-code hex in screens. Roles:

  | Role | Use it for |
  |---|---|
  | `aub` | brand **fill** (buttons, selected, avatars; white text on it) |
  | `tint` | brand **text / icons / outlines** |
  | `surface` | card backgrounds (**not `white`**) |
  | `white` | always white: text on fills, photos |
  | `tur` | the accent "spark" (Kutti, stars, picks, one hero CTA) |
  | `onTur` | text on turmeric |
  | `veg` / `nv` | **food marks only** |
  | `ok` / `warn` / `bad` | status: teal / burnt orange / red |
  | `GRAD.hero` + `HERO_EDGE` | hero cards |
  | `SHADOW.e1` / `e2` / `e3` | hairline / raised / floating |

  Dark mode swaps the palette in place (`applyScheme`) and re-mounts the app; Appearance (System/Light/Dark) lives in `lib/theme.tsx`.
- **Type:** `<T v="display|h1|h2|title|body|callout|small|caption|kutti">`. Headings and prices are ink; aubergine means "tap".
- **Kutti:**
  - `KuttiHost` = the mascot card on Home / Wallet: one Kutti per screen, his hat popping out of the card, standing on a turmeric spotlight.
  - `KuttiFace` = small avatar; `KuttiLive` = full animated rig (moods: happy, excited, thinking, surprised, winking, sad, cooking, welcome, order-confirmed, oops, thank-you, celebration).
  - The curtain transition is `useCurtain().go(navigate, { mood, line })`.
- **Motion:** Reanimated springs via `appleSpring(response, damping)`; respect Reduce Motion.
- **Navigation:** NativeTabs (`expo-router/native-tabs`); native headers via `TopBar`; modals use `presentation: 'modal'` (**not** `formSheet`, see §9).
- **Lint rules** (React Compiler): no setState in effect bodies, no `Date.now()` in render (use the server clock offset), use `sv.set()` / `sv.get()` for shared values.

---

## 9. Gotchas already found (save yourself hours)

1. **Expo version pin.** `expo@58.1.0` (expo-modules-core 58.2) crashes the App Store Expo Go ("Cannot find native module 'ExpoAsset'", then a white screen). It's pinned to **`58.0.26`** with matching exact versions. **Don't run `npx expo install --fix`**: it bumps expo back. Only upgrade when Expo Go supports it.
2. **Silent Expo Go crash = a plain function called inside a Reanimated worklet** (e.g. `appleSpring()` inside `useAnimatedStyle`). Compute constants outside worklets; only call `'worklet'` functions inside. To find a silent crash: temporary `console.log` checkpoints, then a temporary route with one button per suspect.
3. **`formSheet` + ScrollView renders blank on iOS**: use `presentation: 'modal'`.
4. **Supabase blocks `DELETE` without `WHERE` from the app** (pg-safeupdate). Even single-row tables need `where id`.
5. **PostgREST ambiguous embeds:** `orders` ↔ `checkouts` have two FKs, so use `checkouts!orders_checkout_id_fkey(...)`. Error code `PGRST201`.
6. **Realtime channel names must be unique per mount** (e.g. append a random suffix); reusing a name returns an already-subscribed channel and `.on()` throws.
7. **Storage upload with `upsert: true` needs SELECT + UPDATE policies**; we use unique file names and `upsert: false`.
8. **Web build:** `Appearance.setColorScheme` doesn't exist (guarded); Reanimated entering animations are disabled on web (they pinned wrappers).
9. **The map blinked** when its container resized: the map is full-screen with a floating card; the WebView `source` object must be stable.
10. **The LAN IP changes** when the PC changes Wi-Fi: restart Expo with the new `REACT_NATIVE_PACKAGER_HOSTNAME`.
11. **Never put** the service-role key, Razorpay secret, or the owner's personal email in code or commits.
12. **The test clock is global**: reset to real time after testing.
13. **Don't use Reanimated layout animations (`entering=` / `exiting=`).** On iOS + new architecture + native-stack transitions they can leave an invisible view catching every tap ("the screen froze, had to restart Expo Go"). Use `<Appear>` / `<Rise>` / `<Stagger>` from `components/Motion.tsx`: plain shared values started on mount, same look.
14. **The Kutti curtain must never stick:** it has a 4 s watchdog, clears when the app returns from UPI or Maps, wraps navigation in try/catch, and lets a second tap through. Keep those if you change it.
15. **Tab-bar badge (Kutti tab):** keep `<NativeTabs.Trigger.Badge>` always mounted and toggle `hidden`. Mounting/unmounting it rebuilds the native tab bar mid-transition (that froze the Kutti tab). Pass text only when unread > 0, because expo-router ignores `hidden` once the badge has text. The unread count is debounced (600 ms), since marking messages read fires one realtime event per message.
16. **Tab freeze fix lives in `app/scripts/patch-native-tabs.mjs`** (runs on `npm install` via `postinstall`). expo-router NativeTabs blocked touches on a tab until a *deferred* render marked it focused; if that render lagged or was retried ("error during concurrent rendering… recover" warning), the tab you just opened was visible but dead. The patch keeps every tab touchable (iOS hides inactive tabs natively). If an expo-router update makes the script print "pattern not found", re-check this. `src/lib/devDiagnostics.ts` prints the real `[cause]` of that React warning in the Metro log (dev only).
17. **Never animate (transform / opacity) a whole tab page or wrap its ScrollView in an animated view.** `TabScene` is now a passthrough: its replay on every focus (incl. coming back from a pushed screen) moved the ScrollView under the iOS large title while it was tracking the scroll, and the page could stick when swiping to the top. Keep the ScrollView the direct child of the screen.
18. **Never mutate a style object in place** (e.g. in `applyScheme`). React Native freezes style objects a screen has used (dev), and mutating one throws mid-render ("attempted to set the key … immutable" → "error during concurrent rendering"). Assign new objects (`SHADOW.e1 = {…}`, `TYPE[k] = {…}`).
19. **One package at a time (any chef):** enforced in `internal.subscription_before_insert` (refuses `one_package_at_a_time`, closes other unpaid purchases) and `internal.activate_subscription` (a late payment while another package is active is refunded, not started). The buy screen shows Kutti's notice + "Cancel my … package".
20. **A screen's header must keep one shape while it's open**, especially in a modal: never go from `<TopBar sub=…>` (custom two-line title) to a plain title (or a different title) on the same screen, e.g. for a "done" step. Removing the custom title from the native iOS navigation bar crashed Expo Go (cancel package → thank-you). Use one fixed `TopBar` for all states.
21. **Sign-in codes go out on WhatsApp**, not Twilio: `supabase/functions/send-sms` is the Supabase Send SMS hook → Meta WhatsApp Cloud API (`SMS_MODE=whatsapp`, template `homebite_otp`, optional `whatsapp,msg91` SMS backup). Unset `SMS_MODE` = development, nothing sent (use test numbers). The code screen has Open WhatsApp + Paste code (expo-clipboard). Setup: README §5.

---

## 10. Working agreement with the owner

- The owner is non-technical-ish and tests on an **iPhone in Expo Go**. They **paste SQL into the Supabase dashboard by hand**: always give the exact file names and order, keep Edge Functions single-file, and say clearly when nothing needs running.
- **Ask before deciding anything about money, pricing or business rules** (offer a recommended option). Don't re-ask decided things (§3 / spec.md).
- Design bar: premium, Apple / big-brand quality, Kutti integrated, readable on small Android phones (360 dp), WCAG AA.
- After building: type-check, lint, DB tests, an iOS bundle, and visually check new UI where possible (web screenshots via a temporary `src/app/dev-host.tsx` preview route + puppeteer, then delete the preview).
- Don't run `seed.sql`, `reset-dev.sql` or `dev-tools.sql` in production.
- Commits: no AI co-author lines (owner's request).
