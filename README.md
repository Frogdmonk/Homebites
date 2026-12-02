# HomeBite – Homemade Meals

Homemade weekday lunches in Sholinganallur (OMR), Chennai. Customers order tomorrow's lunch and pay by UPI before 9 PM; the chef publishes menus, cooks exact quantities and delivers.

| Folder | What's in it |
|---|---|
| [`app/`](app/) | Expo (SDK 58) React Native app, TypeScript, Expo Router |
| [`supabase/`](supabase/) | Database migrations, seed data, Edge Functions, database tests |
| [`brand/`](brand/) | Logo, Kutti mascot parts and playground, style guide preview, clickable prototype |
| [`spec.md`](spec.md) · [`style-guide.md`](style-guide.md) · [`screens.md`](screens.md) | Product spec (wins over CLAUDE.md), design system, every screen and state |

Build status: **Marketplace (spec §21) built**: many home chefs, nearby menus, mixed-chef checkout, verified reviews, chef onboarding + chef app, weekly payouts. Earlier: **Step 5 · Phase 2 done** (customer flow: map location, saved addresses, menu with quantities, cart, UPI payment, order receipt, cancel + refund, free meal, feedback, Kutti inbox, profile). Next: Phase 3 owner flow.

---

## 1. Supabase setup (one time, about 15 minutes)

You need a free Supabase account. Nothing has to be installed on your computer for steps 1–5.

### 1.1 Create the project
1. Go to <https://supabase.com> → **Start your project** → sign in.
2. **New project** → name `homebite-dev`, choose a strong **database password** (save it), region **South Asia (Mumbai)**.
3. Wait until the project is ready.

### 1.2 Create the database (run the migrations)
In the dashboard open **SQL Editor** → **New query**, then for each file below, in this order: open the file from this repo, copy everything, paste, press **Run**, and check it says *Success*.

> **Already ran the old single-kitchen files?** (December 2026 switch to the marketplace) First run [`supabase/reset-dev.sql`](supabase/reset-dev.sql) once. It removes the old HomeBite tables, functions and the job schedule (sign-in accounts stay). **Development only, never on production.**

1. `supabase/migrations/20261201000001_schema.sql`
2. `supabase/migrations/20261201000002_functions.sql`
3. `supabase/migrations/20261201000003_security.sql`
4. `supabase/migrations/20261201000004_schedule.sql` (turns on the 5-minute job runner; if it complains about `pg_cron`, enable it under **Database → Extensions → pg_cron** and run the file again)
5. `supabase/migrations/20261201000005_storage.sql` (photo storage: `avatars` + `dishes`)
6. `supabase/migrations/20261202000006_package_states.sql` (weekly packages: new order states; run it **on its own**, before 7)
7. `supabase/migrations/20261202000007_packages.sql` (weekly packages, add-ons, Kutti Wallet, same-day choice, 8:00 / 9:30 / follow-up / cutoff jobs)
8. `supabase/migrations/20261202000008_package_contact.sql` (chef's phone for call / WhatsApp on package days, menu controls, same-day cutoff)
9. `supabase/migrations/20261202000009_dish_limit.sql` ("how many can you cook a day" on each dish)
10. `supabase/migrations/20261203000010_same_day_flow.sql` (same-day menu + reminders, chef's veg rule per plan, kitchen progress, kitchen cap)
10b. `supabase/migrations/20261203000011_package_weeks.sql` (choose non-veg days a week + 1–4 weeks when subscribing)
10c. `supabase/migrations/20261203000012_chef_profile.sql` (a chef's public profile: ratings, menu served, reviews)
10d. `supabase/migrations/20261204000013_package_cancel_status.sql` then `20261204000014_package_cancel.sql` (customers can cancel a package; unused meals refunded to UPI)
10e. `supabase/migrations/20261204000015_one_package.sql` (one weekly package at a time, any chef)
10f. `supabase/migrations/20261205000016_logic_audit.sql` (no changes once cooking starts, meals-expiring reminder)
10g. `supabase/migrations/20261205000017_missed_days_address_delete.sql` (missed days, 4 PM auto-delivery, package address, delete account)
10h. `supabase/migrations/20261205000018_chef_closures.sql` (chef days off: close today / a coming day, reopen)
11. **Development only:** `supabase/seed.sql` (you as owner, 3 test chefs with dishes and menus, HB001–HB005, past orders with reviews). Never run this in production.
12. **Development only, optional:** `supabase/dev-tools.sql` (free test packages + a test clock, see "Try the daily flow on any day" below). Never run it in production.

The old single-kitchen files are kept in `supabase/archive/v1-single-kitchen/` for reference only; don't run them.

### 1.3 Turn on phone sign-in with test numbers (no SMS cost)
1. **Authentication → Sign In / Providers → Phone** → enable **Phone**.
2. In the same panel, under **Test phone numbers and OTPs**, paste:
   ```
   919000000000=123456,919000000001=123456,919000000002=123456,919000000003=123456,919000000004=123456,919000000005=123456,919000000006=123456,919000000007=123456,919000000008=123456,919000000009=123456
   ```
3. Supabase asks for an SMS provider. Instead of paying for one during development, use HomeBite's **Send SMS hook** (it sends nothing in development):
   - **Edge Functions → Deploy a new function → Via editor**, name it `send-sms`, paste [`supabase/functions/send-sms/index.ts`](supabase/functions/send-sms/index.ts), deploy. Turn **off** "Verify JWT" for this function.
   - **Authentication → Hooks → Send SMS hook → Add**, type **HTTPS**, URL = the function URL shown on the function page, **Generate secret**, save.
   - **Edge Functions → Secrets**: add `SEND_SMS_HOOK_SECRET` = the secret you just generated.

Test numbers never trigger a real SMS, so development costs nothing.

### 1.4 Copy the keys into the app
**Project Settings → API Keys**: copy the **Project URL** and the **Publishable key** (starts with `sb_publishable_`; older projects call it the `anon` key).
Then in the `app/` folder copy `.env.example` to `.env` and fill both values:
```
EXPO_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_xxxxxxxx
```
Never put the **secret / service_role** key in the app.

### 1.5 Payments, map search and refunds (Phase 2)
**a. Deploy four Edge Functions.** For each folder below: **Edge Functions → Deploy a new function → Via editor**, use the folder name as the function name, paste its `index.ts`, deploy, then open the function's **Details** and turn **"Verify JWT" OFF**. Each function checks the caller itself: the signed-in user, Razorpay's signature or the cron secret.

| Function | What it does |
|---|---|
| [`create-payment`](supabase/functions/create-payment/index.ts) | Creates the Razorpay order for a placed order (amount from the database) |
| [`razorpay-webhook`](supabase/functions/razorpay-webhook/index.ts) | The only thing that can confirm a paid order (checks Razorpay's signature) |
| [`process-refunds`](supabase/functions/process-refunds/index.ts) | Sends queued refunds to Razorpay (each refund once) |
| [`geo`](supabase/functions/geo/index.ts) | Free OpenStreetMap address search + "address at this pin" |

**b. Secrets** (**Edge Functions → Secrets**):
- `CRON_SECRET` = any long random text (e.g. from a password manager). Used by the 5-minute refund run.
- **No Razorpay account yet?** Add `PAYMENTS_MODE` = `test`. The app then shows a **Test payment** card instead of Google Pay / PhonePe, and no real money moves. This is ignored automatically once Razorpay keys are set.

**c. Razorpay test mode** (free, no KYC needed to test):
1. <https://razorpay.com> → sign up → switch to **Test mode** → **Account & Settings → API keys → Generate test key**.
2. Secrets: `RAZORPAY_KEY_ID` = `rzp_test_…`, `RAZORPAY_KEY_SECRET` = the secret. The secret stays only in Supabase, never in the app.
3. **Webhooks → Add new webhook**: URL `https://<your-project-ref>.supabase.co/functions/v1/razorpay-webhook`, type a **secret**, tick `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`, `refund.failed`. Then add secret `RAZORPAY_WEBHOOK_SECRET` = that same secret.
4. In the app, pay with test UPI ID `success@razorpay` (or `failure@razorpay` to test a failed payment).

**d. Refunds every 5 minutes** (safety net; refunds also start right away when someone cancels). In **SQL Editor**, replace the two placeholders and run:
```sql
create extension if not exists pg_net;
select cron.schedule('homebite-refunds', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://<your-project-ref>.supabase.co/functions/v1/process-refunds',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<your CRON_SECRET>'),
    body := '{}'::jsonb);
$$);
```

---

## 2. Run the app on your phone (Expo Go)

1. Install **Node.js 20+** on your computer and **Expo Go** on your phone (Play Store / App Store). Use the newest Expo Go (it must support SDK 58).
2. In a terminal:
   ```bash
   cd app
   npm install
   npx expo start
   ```
3. Scan the QR code: Android → in Expo Go; iPhone → with the Camera app. Phone and computer must be on the same Wi-Fi (or run `npx expo start --tunnel`).
4. After changing `.env`, restart with `npx expo start -c`.

### Test accounts (from `seed.sql`, OTP `123456`)
| Phone | Who | What you'll see |
|---|---|---|
| 90000 00000 | You (owner / admin) | Money, chefs (suspend / reopen), weekly payouts |
| 90000 00001 | Priya S · HB001 (Sholinganallur) | Home with **Lakshmi's Kitchen + Rahim Bhai's Biryani**, a paid order for tomorrow, reviews on dishes |
| 90000 00002–00004 | Arjun, Karthik, Sneha | Different chefs depending on where they are |
| 90000 00005 | Vikram T (Navalur) | Only **Meena Amma's Veg** delivers there |
| 90000 00006 | Chef Lakshmi · CH001 | Chef app: Today, Menu, Earnings, Kitchen |
| 90000 00007 / 00008 | Chef Meena / Chef Rahim | Chef app |
| 90000 00009 | New person | Kutti asks: order lunch or cook? → customer or chef onboarding |

---|---|---|
| 90000 00000 | Kitchen owner | Owner "Today": tomorrow's paid meals, money |
| 90000 00001 | Priya S · HB001 | Customer Home with tomorrow's menu (has a paid order) |
| 90000 00002–00005 | Arjun, Karthik, Sneha, Vikram | Other customers (Vikram's address is outside the 5 km range) |
| 90000 00009 | New person | Registration screen (gets the next ID, HB006) |

---

## 3. Database tests (no Supabase account needed)

The migrations, seed data, business rules and security rules are tested in PGlite (real Postgres compiled to WebAssembly):
```bash
cd supabase/tests/db
npm install
npm test        # 245 checks: weekly packages (8 AM menu, reminders, chef follow-up, cutoff, credits, non-veg limit, skips, add-ons, wallet ledger), nearby chefs, mixed-chef checkout, per-chef cutoffs, refunds, free meal, verified reviews, chef sign-up, payouts, RLS, kitchen-pin privacy
```

## 4. App checks
```bash
cd app
npx tsc --noEmit     # types
npx expo lint        # lint (incl. React Compiler rules)
```

---

## 5. Sign-in codes on WhatsApp (before launch)

HomeBite sends the 6-digit sign-in code as a **WhatsApp message** (Meta WhatsApp Cloud API, about ₹0.115 + GST per code in India, no DLT paperwork). Supabase creates and checks the code; the `send-sms` function only delivers it. Twilio is not used: once the hook below is on, Supabase stops sending through Twilio.

**A. Meta / WhatsApp (one time)**
1. <https://business.facebook.com> → create (or use) your **Business portfolio**. Meta may ask you to **verify the business** (GST / PAN / utility bill); start early, it can take a few days.
2. <https://developers.facebook.com> → **My Apps → Create app** → type **Business** → add the **WhatsApp** product → link your business portfolio.
3. **WhatsApp → API Setup → Add phone number**. Use a number that can receive an SMS or call for verification. A number already used in the WhatsApp Business *app* can be connected too (Meta calls this *coexistence*), or use a new number just for codes. Set the display name **HomeBite**.
4. Copy the **Phone number ID** (a long number shown under the phone number, not the phone number itself).
5. **WhatsApp Manager → Message templates → Create template**:
   - Category **Authentication**, type **One-time passcode**, name **`homebite_otp`**, language **English**.
   - Code delivery: **Copy code** button. Tick "Add security recommendation" if you like.
   - Submit; authentication templates are usually approved within minutes.
6. **Business settings → Users → System users → Add** (role Admin) → **Assign assets**: your app + WhatsApp account (full control) → **Generate token** with the permissions `business_management`, `whatsapp_business_management` and `whatsapp_business_messaging`, expiry **Never**. Copy the token (it is shown once).
7. Add a payment method in **WhatsApp Manager → Payment settings** (Meta bills the per-message charge).

**B. Supabase (production project)**
1. **Edge Functions → `send-sms`** → paste the latest [`supabase/functions/send-sms/index.ts`](supabase/functions/send-sms/index.ts) → deploy. **Verify JWT: off.**
2. **Edge Functions → Secrets**:
   - `SMS_MODE` = `whatsapp`
   - `WHATSAPP_TOKEN` = the system-user token (A6)
   - `WHATSAPP_PHONE_NUMBER_ID` = the Phone number ID (A4)
   - `WHATSAPP_TEMPLATE` = `homebite_otp` (only if you named it differently: set that name)
   - `WHATSAPP_TEMPLATE_LANG` = the template's language code: `en` for "English", `en_US` for "English (US)" (default `en`)
   - `SEND_SMS_HOOK_SECRET` = the hook secret (next step)
3. **Authentication → Hooks → Send SMS hook → Add** (if not already): type **HTTPS**, URL = the `send-sms` function URL, **Generate secret**, save. The **Phone** provider stays enabled; the hook replaces Twilio, so you can delete the Twilio credentials.
4. Remove all **test phone numbers** from the production project.
5. Sign in once with your own real number: the code should arrive in WhatsApp from HomeBite within a few seconds. If not, open **Edge Functions → send-sms → Logs** (errors show the WhatsApp error code, never the code itself).

**Development:** leave `SMS_MODE` unset. Nothing is sent; sign in with the test numbers (`919000000001…`, code `123456`). This costs nothing.

**Optional SMS backup (MSG91 + DLT):** for people without WhatsApp. Register on DLT (entity, sender ID like `HMBITE`, OTP template `{#var#} is your HomeBite login code. Do not share it with anyone. - HomeBite`, category *Service Implicit*), create an MSG91 OTP template mapped to it, then add `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` and set `SMS_MODE` = `whatsapp,msg91`. Note: Meta accepts a message for any number and fails later if the number isn't on WhatsApp, so the SMS backup only kicks in when Meta refuses the request outright (for example an expired token).

---

## 6. Production Supabase checklist
- Separate project `homebite-prod` (Mumbai). Run migrations 1–4 only (**not** `seed.sql`).
- Make yourself the owner: sign in once with your phone in the app, then in **SQL Editor** run
  `update public.customers set role = 'owner' where phone = '91XXXXXXXXXX';`
  (or insert your row first: `insert into public.customers (code, name, phone, role) values ('OWNER', 'Your name', '91XXXXXXXXXX', 'owner');` before you sign in).
- Turn on backups (Pro plan) before real customers.
- Razorpay **live** keys (after KYC) + a live-mode webhook, same steps as 1.5c. Do **not** set `PAYMENTS_MODE` in production.

## 7. Brand tooling (optional)
Regenerate brand files after editing the generators (run inside `brand/`): `node mascot/build-mascot.mjs`, `node logo/build-logo.mjs`, `node style/build-style.mjs`, `node prototype/build-prototype.mjs`. Then `node app/scripts/gen-brand.mjs` copies Kutti and the logo into the app.

## Try the daily flow on any day (development only)
1. Run `supabase/dev-tools.sql` once in the SQL Editor.
2. In the app (development build / Expo Go): Profile → **Test clock** (chefs: Kitchen → Test clock) → **7:30 AM · before the menu**. The server now thinks it's a weekday morning, for everyone on this database.
3. As a customer (e.g. 9000000002): Home → a chef's plan → **🧪 Subscribe free (test only)**. The package starts today.
4. As that chef (e.g. Lakshmi, 9000000006): Menu → pick dishes → **Post**. The customer gets "Today's menu is ready" and can choose.
5. Step through the day with the Test clock (8:05 reminder, 9:35, 9:50 needs-a-call, 10:35 cutoff, 12:30 delivery), then **Back to real time**.
6. Want to try the same day again? Test clock → **Start today over**: today's lunches are removed, today's menus un-posted and the clock goes to 7:30 AM. The chef posts again and customers choose again.

To remove the tools: `drop function public.dev_subscribe_free(uuid), public.dev_set_clock(time), public.dev_clock(), public.dev_run_jobs(), public.dev_reset_today(time);`
