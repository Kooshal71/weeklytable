# Mobile UX checklist

Fixes for phones, worked on in branch `claude/mobile-ux`. Most visitors come from Facebook and Instagram ads, so they arrive on a phone, usually inside the app's own browser.

**Status:** every item below is done in the pull request for `claude/mobile-ux`. Still to do after merging: try the order flow on a real iPhone and a real Android phone (use the Netlify preview).

Checked at 320, 360 and 390px wide: no sideways scrolling. The menu opens and closes. A cash test order went through, and the saved order cleared afterwards. The driver screen (M17) was type-checked but not viewed, because there's no local admin login.

Checked on 22 December 2026 with screenshots at 390px wide (an iPhone 14 is 390px). Still to do: a pass on a real iPhone and a real Android phone. IDs in brackets link to [AUDIT.md](AUDIT.md). Tick an item when it's merged, and name the PR.

## 1. Order page: getting to Pay

- [x] **M1 Header fits on a phone** (D1). The nav pill runs off the right edge, and "How It Works" wraps onto three lines. Under 640px, show the logo, Order now, and a Menu button that opens the links.
- [x] **M2 Bottom bar fits** (A5). "Select 1 more meal to continue" runs off the screen, and "0 of 1 meals selected" wraps onto three lines. Use a short button label, put the guidance on the left, and leave room for the iPhone home bar (safe area).
- [x] **M3 Phone autofill** (A3). Put the delivery details in a real `<form>` with `autocomplete` (name, tel, email, address-line1/2, address-level2, postal-code) and the right keyboards (`type="tel"`, `inputmode`, `enterkeyhint`). Phones can then fill the whole form in one tap.
- [x] **M4 No zoom when typing.** Inputs are 14px, and iPhones zoom the page in when a field under 16px is tapped. Make inputs 16px.
- [x] **M5 Time picker** (A9). Each day shows 13 small time buttons. Use one dropdown per meal, defaulting to the day's time.
- [x] **M6 Tap targets at least 44px** (D4). The remove ✕, time buttons, day tabs and filter chips are about 26–36px tall.
- [x] **M7 Category filters on one row.** Eight category chips wrap into four rows above the dishes. Use one row that scrolls sideways.
- [x] **M8 Plan cards line up.** Plan cards shrink to their text, so they end up different widths. Use a two-column grid on phones.
- [x] **M9 Order kept after Stripe cancel or Back** (A1). Phone users switch apps and come back, and the page starts empty. Save the order in progress on the device and restore it, with a "Payment cancelled, your order is still here" note.
- [x] **M10 Errors next to the field** (A2, A11). Show errors in plain English under each field. Keep Pay enabled; when it's pressed with something missing, scroll to the first problem.
- [x] **M11 Plan full message** (A8). When the plan is full, other dishes fade with no explanation. Say "Your plan is full. Remove a meal to swap it".
- [x] **M12 Friendly dates** (A10). Show "Wed 23 Dec", not "2026-12-23" or "Wed 23/12".

## 2. Look and speed

- [x] **M13 Contrast on the order page** (D2). Terracotta text and buttons are below the 4.5:1 minimum. Use `terracotta-dark`, as on `/menu`.
- [x] **M14 Icon names flash as text** (E1). Until the icon font loads on a slow connection, words like "lock" and "schedule" show in place of the icons. Load only the icons used, or use inline SVG.
- [x] **M15 Smaller dish images** (E2). Dish images on `/order` have no `sizes`, so phones download files larger than they need.
- [x] **M16 Reduced motion** (D6). Respect "Reduce motion" for hover lifts, press scaling and smooth scrolling.

## 3. Staff on phones

- [x] **M17 Driver screen** (F3). Upcoming deliveries uses wide tables. Use cards with tap-to-call, an address that opens in Maps, cash paid or unpaid, and a "Delivered" button. The Delivered button shows for owner and kitchen logins. The delivery role is still read-only, as designed; letting drivers mark meals delivered would need that permission changed.
- [x] **M18 Admin nav wraps** (F4).

## Open question

- Merge `/menu` into `/order`, so ads land on one page where people browse and order? Recommended earlier, not yet confirmed.
