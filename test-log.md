# HomeBite test log (playbook Step 6)

Each round: business rules (database tests in `supabase/tests/db`, PGlite), then screens at small-Android width (360 × 780 dp, web build in a headless browser; phone checks noted separately), then fixes. Repeat until a round finds zero issues.

## Round 1 — 4 Dec 2026

### Rules (database tests: 201 passing, 0 failing)
New checks this round (all passed first time, no logic bugs found):
- Privacy: a customer can't read anyone else's packages, messages, addresses, checkouts, wallet entries, payments or refunds, and can't change another customer's package.
- A chef's price change doesn't touch packages already bought; new buyers see the new price.
- Cancelling a package on a day with a paid add-on: package refund (full price, nothing eaten) and the add-on's UPI payment both refunded, once each; the day leaves the chef's kitchen count.
- Unused credits past their expiry date → the package expires.
- (Earlier this week: cancel package 13 checks, one package at a time 7 checks.)

### Screens (360 dp) — issues found and fixed
| # | Where | Issue | Fix |
|---|---|---|---|
| 1 | spec.md | Still said "Cancelling a package: Not allowed"; missing one-package rule, weeks, WhatsApp codes | Added §22.4 with every decision since 30 Nov |
| 2 | Welcome slides | Described the old model ("pick tomorrow's meal by 9 PM", "first lunch free") | Rewritten: same-day choice by the cutoff, weekly package, cancel any time |
| 3 | Code screen | "Open WhatsApp" wrapped onto two lines next to "Paste code" | "Open WhatsApp" is a link in the instruction; full-width **Paste code** |
| 4 | Dark mode (11 places) | Unselected cards / chips / rows used "always white" backgrounds → white boxes with light text in dark mode (chef tiles, filters, menu chips, record choice, addresses, package picker, chef sign-up) | Theme card colour (`C.surface`) |
| 5 | Chef Today | Header said "3 meals to cook" after all 3 were delivered | "N lunches today", then "All N delivered 🎉" |
| 6 | Chef Today | "On the way" cut to "On the …", "Add-on orders" cut | Two-line progress labels; tile "Add-ons" |
| 7 | Chef Today | "Deliver No slot · 3 orders" | "Deliveries · 3 orders" (or "Deliver 12:30–1:00 · …") |
| 8 | Chef Today, Home, addresses, order pages | Raw coordinates shown as the address ("Pinned location (13.08963, 77.63438)") | "Pinned on the map" everywhere (`placeName`); new pins saved without coordinates in the text |
| 9 | Chef Today | Subscriber line used jargon "NV 0/5" | "non-veg 0/5" (or "veg") |
| 10 | Chef Today | "All lunches are out. Mark each one Delivered" shown when all were already delivered | "Every lunch is delivered. Great work today! 🎉" |
| 11 | My orders | Rate pill was a button inside the card's button (web error; screen readers can't reach it; taps can misfire) | Card split into tappable areas beside the pill |
| 12 | My orders | "Lunches enj…" cut | "Enjoyed" |
| 13 | Kutti tab | Package line cut ("Sanjay's Kitchen · ₹6…") | Dropped the "On Home" word; line can wrap |
| 14 | Payment screen | Error mentioned "the 9 PM cutoff" (old model) | Neutral wording |

Checked and fine at 360 dp: welcome, Kutti tab (centred chef shelf), package lunch page, cancel sheet, Profile, Home package card + Today card.

### Phone-only checks (Expo Go) still to confirm by the owner
- Tab switching / Subscribers → back → swipe to top: no freeze (fixes: native-tabs patch, no page animation, no frozen-style mutation).
- Cancel package → thank-you → Done: no crash (fixed header shape).
- Dark mode on a real phone after fix 4.

## Round 2 — 1–2 Dec 2026
| # | Where | Issue | Fix |
|---|---|---|---|
| 1 | Supabase Auth (setup) | **Nobody can sign in, test numbers included**: `sms_send_failed … auth account AC0000… does not exist`. Twilio was replaced with a dummy account and the test phone numbers are no longer configured, so test numbers also try to send a real SMS | Owner: re-add the test numbers (Authentication → Phone → Test Phone Numbers, `919000000001=123456,…`), plus testers' own numbers |
| 2 | Sign-in error text | Still said "We couldn't send the SMS" (codes now go by WhatsApp) | "We couldn't send your code" |

| 3 | Choose / skip | A customer could change or skip a lunch the chef had already started cooking (only the clock was checked) | Server refuses once a kitchen stage is set (`already_cooking`) — migration 016 |
| 4 | Reminders | The 8:00 reminder said "Open **Home Meals**" | "Open HomeBite" — 016 |
| 5 | Reminders | No "meals about to expire" reminder (CLAUDE.md D2) | Once per package, 2 days before, offers cancel → UPI — 016 |
| 6 | No menu posted | Chef forgets / is sick / pauses: subscribers got nothing and no message; days silently passed | 8:30 chef nudge; at the cutoff, subscribers with no lunch are told and the package runs a weekday longer — 017 (owner decision) |
| 7 | Never marked delivered | Lunch stayed *confirmed* forever: package never completes / expires, chef not paid | Auto-delivered at 4 PM; "not received" allowed until 9 PM for those — 017 (owner decision) |
| 8 | Package address | Couldn't change where a package is delivered | Kutti tab → Delivery address (range-checked, chef told) — 017 (owner decision) |
| 9 | Delete account | Missing; App Store and Play Store require it | Profile → Delete my account (package cancelled with refund, personal data erased, orders kept anonymised); chefs via HomeBite — 017 (owner decision) |
| 10 | My orders | Today's delivered / skipped lunch counted as "Coming up" | Only later days, or today while still being chosen / cooked |
| 11 | Profile → How packages work | Said "Packages can't be cancelled" | Rewritten (one package, cancel → UPI, missed days, reminders) |

| 12 | Chef days off | No way in the app for a chef to say "I'm sick today" (the database could close a kitchen, the app couldn't; the 8:30 nudge even told chefs to close) | Chef → Today → "Not cooking today?" / Kitchen → Days off — migration 018 |
| 13 | Closures + packages | Closing a kitchen only handled lunches already chosen: subscribers who hadn't chosen weren't told and their day wasn't protected; Home said "waiting for the menu" | Unchosen days removed, everyone told at once, package runs a weekday longer; Home shows "closed today" — 018 |

| 14 | Chef messages | Chefs had **no inbox**: new subscribers, cancellations (with reason), "not received" reports, reviews, the 8:30 menu nudge and address changes were invisible until push notifications exist | Chef → Today → **Messages** (unread count), tap leads to the right screen |
| 15 | Wording | "See you tomorrow!" (customer) and "Post tomorrow morning" (chef) are wrong on Fridays | "See you at the next lunch!" / "…the next weekday morning" |
| 16 | Chef Earnings | Header counted "delivered orders" | "N lunches delivered" |

Code review of the not-yet-captured screens (chef Menu / Earnings / Days off / Messages, customer package buy / address picker / dish detail): hard-coded colours only on purple hero cards (fine in both themes); no old-model text left on reachable screens (the pay-per-meal `ChefHeader` is unused).

Database tests: **245 passing** (44 new this round). **Still blocked:** signed-in screenshots and dark mode need the Supabase test numbers back (#1). Screens round 2 still to capture once sign-in works again (#1).
