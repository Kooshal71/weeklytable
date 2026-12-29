# Regression test pack

Every page of the site and Admin, what to check, and which automated test
covers it. Run the automated pack before merging any pull request; do the
manual checks at the end before a release.

## How to run

1. Start the site locally: `npx next dev -p 3001`
2. In another terminal: `npm test`
3. See the results page: `npm run test:report`

| Command | What it runs |
|---|---|
| `npm test` | Everything: business rules, then every page at laptop size and phone size |
| `npm run test:logic` | Business rules only (under a second, no browser) |
| `npm run test:laptop` | Pages at laptop size (1366 × 900) |
| `npm run test:mobile` | Pages at phone size (Pixel 7, touch) |

Notes:

- The tests use the Chrome installed on the machine, so no browser download is needed.
- They only run against a **local database** (`DATABASE_URL` must point at localhost). They refuse anything else.
- Each run creates three throwaway Admin logins (owner, kitchen, delivery) with random passwords, and made-up customers (`E2E Tester`, `…@example.test`, `E2E Test Road`, postcode `SS9 9ZZ`). Everything is deleted at the end of the run, and maintenance mode is switched off.
- To test somewhere else, set `E2E_BASE_URL`, for example `E2E_BASE_URL=http://100.73.232.0:3001 npm test`.
- Tests marked **known issue** are expected to fail until the issue is fixed (see the end of this page). When one is fixed, its test reports "unexpectedly passed": remove the `test.fail`/`test.fixme` line then.

Each case below lists L (laptop) and P (phone): ✓ means automated on that size.

---

## Every public page

| ID | Check | L | P |
|---|---|---|---|
| REG-NAV-01 | Home, Menu, How it works, Contact and Order load (200), show their main heading, don't scroll sideways, have "Order now" and a footer with working phone (`tel:`) and email (`mailto:`) links | ✓ | ✓ |
| REG-NAV-02 | Main navigation reaches every page (on phones through the menu button) | ✓ | ✓ |
| REG-NAV-03 | Phone menu button opens and closes the menu | – | ✓ |
| REG-NAV-04 | "Order now" goes to the order page | ✓ | ✓ |
| Every test | No uncaught JavaScript errors on any page visited; no analytics sent | ✓ | ✓ |

## Home `/`

| ID | Check | L | P |
|---|---|---|---|
| REG-HOME-01 | Shows the four selling points (own days, time slot, pay your way, no subscriptions); "How it works" link works | ✓ | ✓ |
| REG-REV-02 | Review strip appears once 3 or more reviews are approved; shows approved comments; Pause/Play works | ✓ | ✓ |
| REG-REV-03 | A review removed in Admin disappears from the strip | ✓ | ✓ |

## Menu `/menu`

| ID | Check | L | P |
|---|---|---|---|
| REG-MENU-01 | Dishes are listed in category sections | ✓ | ✓ |
| REG-MENU-02 | Search narrows the list; a search with no match says "No dishes match these filters." | ✓ | ✓ |
| REG-MENU-03 | Day filter: "Any day" by default, choosing a day selects it | ✓ | ✓ |
| REG-MENU-04 | Category links jump to their section | ✓ | ✓ |
| REG-MENU-05 | "Add … to your order" opens the order page with that dish already picked | ✓ | ✓ |
| REG-ADM-20 | A dish switched off in Admin doesn't show on the menu | ✓ | – |

## How it works `/how-it-works`

| ID | Check | L | P |
|---|---|---|---|
| REG-HOW-01 | Shows the five steps; "Start your order" goes to the order page | ✓ | ✓ |

## Contact `/contact`

| ID | Check | L | P |
|---|---|---|---|
| REG-CONTACT-01 | Call, WhatsApp and Email links point to `tel:`, WhatsApp and `mailto:`; delivery hours shown; delivery area lists "postcodes SS0 to SS7 and SS9" | ✓ | ✓ |

## Order `/order`

| ID | Check | L | P |
|---|---|---|---|
| REG-ORDER-01 | Shows the 25% offer and "one per household" wording; the smallest plan is chosen; no sideways scroll | ✓ | ✓ |
| REG-ORDER-02 | Choosing a plan updates the summary; on phones the bottom button says what's next ("Pick 1 more") | ✓ | ✓ |
| REG-ORDER-03 | Day and category: **dropdowns on phones** (phone's scrolling picker), buttons on laptops; changing the day changes the menu and the "Delivery time for meals on …" line; category starts on "All dishes" | ✓ | ✓ |
| REG-ORDER-04 | Picking a meal updates "1 of N"; on phones the day says "· 1 chosen"; Remove takes it out | ✓ | ✓ |
| REG-ORDER-05 | Changing the delivery time changes the "Arrives …" window | ✓ | ✓ |
| REG-ORDER-06 | Pressing pay with an empty form shows a message under each field and doesn't leave the page | ✓ | ✓ |
| REG-ORDER-07 | Wrong email, short phone and incomplete postcode each get specific help | ✓ | ✓ |
| REG-ORDER-08 | Phone field opens the phone keypad (`tel`), email field the email keyboard, postcode autocompletes | ✓ | ✓ |
| REG-ORDER-09 | Details survive a reload; coming back from a cancelled card payment shows "Payment cancelled, and you haven't been charged" with the order still filled in | ✓ | ✓ |
| REG-ORDER-10 | Card is the default payment; cash on delivery is offered | ✓ | ✓ |
| REG-ORDER-11 | Postcodes outside the delivery area (SS11, SS8) get "Sorry, we don't deliver to SS11 yet. We deliver to postcodes SS0 to SS7 and SS9." under the postcode, before paying; SS0 is accepted | ✓ | ✓ |
| REG-ORDER-12 | With a postcode error, none of the pay buttons (cash, card, or the sticky bar) sends the order or opens Stripe; each one takes the customer to the postcode. No order is saved. Fixing the postcode lets them pay | ✓ | ✓ |
| REG-REV-02 | Review strip shows (compact) under the header once 3 reviews are approved | ✓ | ✓ |

### First-order discount (on the order page)

| ID | Check | L | P |
|---|---|---|---|
| REG-DISC-01 | New household: "First order 25% off (one per household)" in the summary, confirmation says "including £… first-order discount", and the order is saved with the discount | ✓ | ✓ |
| REG-DISC-02 | Same house written differently ("Road" → "rd.", postcode lower case, no space) from another phone: "one per household, and this address has already used it", full price, order goes through on second press | ✓ | ✓ |
| REG-DISC-03 | A phone that has had the discount (written as +44) at a new address: "This mobile number has already used…", full price | ✓ | ✓ |
| REG-DISC-04 | Landline and 07700 900xxx (TV/film) numbers: "needs a valid UK mobile number", full price | ✓ | ✓ |
| REG-DISC-05 | Flat 2 at an address that has ordered is a new household and gets the discount | ✓ | ✓ |

## Order confirmation `/order-confirmed`

| ID | Check | L | P |
|---|---|---|---|
| REG-CONF-01 | Shows "Thanks, <first name>", plan, meals, "Delivering to" address and the cash note | ✓ | ✓ |
| REG-CONF-02 | "How easy was it to order?": 1–3 stars asks "What got in the way?", 4–5 asks "Anything we could make even easier?"; Send saves it | ✓ | ✓ |
| REG-CONF-03 | "Ask me how my meals were" switch is on by default; turning it off stores the opt-out; turning it back on removes it | ✓ | ✓ |
| REG-ERR-02 | With no order reference: "No order reference was given." and a link home | ✓ | ✓ |

## Review page `/review/<link>` and stop page `/review/<link>/stop`

| ID | Check | L | P |
|---|---|---|---|
| REG-REV-01 | "How was your dinner, <name>?"; a star rating per meal; low ratings ask "What could we do better?", high ones "What did you enjoy?"; first name, consent and dish idea; "Send feedback" saves each review as waiting for approval | ✓ | ✓ |
| REG-REV-04 | Stop page: "Stop these emails" → "Review emails stopped"; "Turn them back on" reverses it | ✓ | ✓ |
| REG-REV-05 | Meals not delivered yet can't be rated ("haven't been delivered yet") | ✓ | ✓ |
| REG-REV-06 | Links older than 14 days no longer offer the form | ✓ | ✓ |
| REG-ERR-03 | A made-up link says "This link isn't working" | ✓ | ✓ |

## Other pages

| ID | Check | L | P |
|---|---|---|---|
| REG-ERR-01 | Unknown address gives a 404 page that fits the screen | ✓ | ✓ |
| REG-MAINT-01 | `/maintenance` shows its message | ✓ | ✓ |
| REG-ADM-31 | Turning maintenance on sends visitors to `/maintenance` (Admin still works); turning it off reopens the site | ✓ | ✓ |

---

## Admin

### Login and roles

| ID | Check | L | P |
|---|---|---|---|
| REG-ADM-01 | Signed-out visits to any Admin page go to "Admin login" | ✓ | ✓ |
| REG-ADM-02 | Wrong password: "Invalid email or password." | ✓ | ✓ |
| Setup | Owner, kitchen and delivery logins work and land on the right page | ✓ | ✓ |
| REG-ADM-03 | Owner sees Orders, Upcoming deliveries, Dishes, Plans, Feedback, Settings, Admin users, and each page loads | ✓ | ✓ |
| REG-ADM-04 | Kitchen staff only get Orders and Upcoming deliveries; owner pages send them back to Orders | ✓ | ✓ |
| REG-ADM-05 | Drivers only get Upcoming deliveries; everything else sends them there | ✓ | ✓ |
| REG-ADM-06 | Log out ends the session | ✓ | ✓ |
| REG-ADM-07 | **Known issue F1.** A deactivated staff member should see the login page | ✓ | ✓ |
| REG-ADM-08 | Every Admin page fits the screen (**known issue F2** on phones for Orders, Dishes, Admin users) | ✓ | ✓ |

### Orders `/admin/orders`, `/admin/orders/<id>`

| ID | Check | L | P |
|---|---|---|---|
| REG-ADM-10 | Orders list loads; an order page shows the customer's details | ✓ | ✓ |
| REG-ADM-11 | Cash order: "Mark paid (cash received)" sets it to paid; "Cancel order" cancels it | ✓ | ✓ |

### Upcoming deliveries `/admin/orders/upcoming`

| ID | Check | L | P |
|---|---|---|---|
| REG-ADM-12 | Phone cards: "Call <number>" (`tel:`), "Open in Maps", "Mark delivered" ↔ "Undo delivered" | – | ✓ |
| REG-ADM-13 | Drivers see the card but no "Mark delivered" button (see question Q1) | – | ✓ |
| REG-ADM-14 | Laptop/print table lists time, dish, customer, phone and address | ✓ | – |

### Dishes, Plans

| ID | Check | L | P |
|---|---|---|---|
| REG-ADM-20 | Add a dish (hidden from customers), edit it, it stays off the menu | ✓ | known issue F2 |
| REG-ADM-21 | Empty dish form doesn't submit | ✓ | ✓ |
| REG-ADM-22 | Add a plan (hidden), edit its price; it doesn't appear on the order page | ✓ | ✓ |

### Feedback `/admin/feedback`

| ID | Check | L | P |
|---|---|---|---|
| REG-ADM-40 | Shows "Waiting for you", "Ratings by dish", "Dish ideas from customers" and the strip rule | ✓ | ✓ |
| REG-REV-02/03 | "Show on site", "Remove from site", "Move back to waiting"; dish ideas listed | ✓ | ✓ |

### Settings, Admin users

| ID | Check | L | P |
|---|---|---|---|
| REG-ADM-30 | Order and delivery settings show the saved cut-off and delivery window | ✓ | ✓ |
| REG-ADM-31 | Maintenance mode on and off (see above) | ✓ | ✓ |
| REG-ADM-32 | Add a kitchen user, deactivate them | ✓ | known issue F2 |

---

## Server checks (laptop run only)

| ID | Check |
|---|---|
| REG-API-01 | Review-email job refuses calls without the secret (401) |
| REG-API-02 | Orders API rejects an empty order with a message (400) |
| REG-API-03 | Reviews API rejects an unknown link (4xx) |
| REG-API-04 | Site status and top-reviews endpoints answer |
| REG-API-05 | Admin pages redirect to login without a session |
| REG-API-06 | The server refuses an order to a postcode outside the delivery area (SS14), even if the form is bypassed |

## Business rules (no browser)

| ID | Check |
|---|---|
| REG-LOGIC-01 | 25% discount rounded to the penny |
| REG-LOGIC-02 | Offer ends at the end of 28 Feb 2027, UK time |
| REG-LOGIC-03 | "07911 123456", "+44 7911 123456", "0044 (0)7911-123456" are the same number |
| REG-LOGIC-04 | "10 High Street" / "10 high st." / extra spaces in the postcode are the same household |
| REG-LOGIC-05 | Different flats, house numbers or postcodes are different households |
| REG-LOGIC-06 | Named houses without numbers use their name |
| REG-LOGIC-10–12 | Order cut-off at 6pm UK time, including summer time |
| REG-LOGIC-13 | 7-day ordering window, closed days (24, 25 Dec) skipped |
| REG-LOGIC-14 | Christmas notice shows until 25 Dec |
| REG-LOGIC-15 | Delivery slots every 30 minutes inside the window; 12-hour labels; 1-hour arrival window |
| REG-LOGIC-16 | Postcode shape check |
| REG-LOGIC-17 | Delivery area: SS0–SS7 and SS9 accepted, matched on the whole district, so SS11–SS17 (Wickford, Basildon, Stanford-le-Hope) and SS8 (Canvey Island) are refused |
| REG-LOGIC-20 | Times convert correctly in winter, summer and on clock-change days |
| REG-LOGIC-21 | Review email due 30 minutes after the delivery window ends |
| REG-LOGIC-22 | One review email per order per day, after the latest meal; never more than 12 hours late |

---

## Manual checks (not automated)

Do these on the live site or a deploy preview before a release.

| ID | Check | Why it's manual |
|---|---|---|
| MAN-01 | Card payment end to end with Stripe test card 4242 4242 4242 4242 (test mode), and Cancel on Stripe's page brings you back with your order | Needs a Stripe test key |
| MAN-02 | Order confirmation email arrives and looks right on a phone | Emails only send from the live site |
| MAN-08 | "New order" email reaches the business mailbox and every `ORDER_ALERT_EMAILS` address, for a cash and a card order; "Open in Admin" opens the order | Emails only send from the live site |
| MAN-03 | Review email arrives about 30 minutes after the delivery window; its button opens the review page; "Stop these emails" works | Runs on Netlify's schedule, live site only |
| MAN-04 | On a real iPhone and Android: day, category and time open the phone's picker; the keyboard doesn't cover the Pay button | Real-device feel |
| MAN-05 | Dish photo upload in Admin from a phone camera | Needs a real photo |
| MAN-06 | Print the Upcoming deliveries page | Printer layout |
| MAN-07 | Order page with "Reduce motion" turned on: review strip doesn't move | Device setting |

---

## Known issues found by this pack

| ID | Issue | Where | Test |
|---|---|---|---|
| F1 | A deactivated staff member gets an endless redirect ("too many redirects") instead of the login page. They still can't get in, so it isn't a security hole. Exists on the live site today. | `src/proxy.ts`, `src/lib/dal.ts` | REG-ADM-07 (`test.fail`) |
| F2 | Orders, Dishes and Admin users tables are wider than a phone; Edit/Deactivate are cut off | Admin pages | REG-ADM-08, REG-ADM-20, REG-ADM-32 on phones |
| F3 | On phones the menu's links sit outside the "Main" navigation landmark, so screen readers don't announce them as navigation | `src/components/SiteNav.tsx` | – |
| F4 | Tapping "Cash on delivery" straight after typing a wrong postcode can miss: the error message appears and pushes the options down at that moment | Order form | – |
| F5 | A landline that has already used the discount is told "This mobile number has already used…" | Orders API wording | – |

## Open questions

| ID | Question |
|---|---|
| Q1 | Drivers (delivery role) can't press "Mark delivered"; only owner and kitchen can. Is that intended? |
