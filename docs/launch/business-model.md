# How the app makes money

Owner decided, 2026-12-18: **free, with a one-time Pro unlock ($9.99)** (option B). The details below (launch price, what is in Pro, founders) are defaults until the owner changes them.

## What limits the choice

The hard lines in `AGENTS.md`: no accounts, no servers of ours, no trackers, no ads; AI only when the songwriter turns it on, with their own key. Any model that needs a server (hosted AI, accounts, cloud sync of our own) changes those lines and needs an owner decision recorded in `docs/decisions.md`.

The market (checked 2026-12-17): most songwriting apps charge a subscription. Examples: Songwriter's Pad ($5.99 to buy, plus subscriptions from $1.99 to $19.99 a month), Demo: Songwriting Studio (free, then $5.99 a month or $39.99 a year), RhymeBook ($12.99 / $24.99 tiers). Users complain about subscriptions for a notebook. That is our opening.

## The options

| | Model | Revenue | Fits the hard lines? | App work | Notes |
|---|---|---|---|---|---|
| A | **Paid up front** ($4.99) | Low, steady | Yes | None | Simple. Few people buy an unknown app without trying it. No free reviews to build on. |
| B | **Free + one-time Pro unlock** ($9.99, launch price $6.99) | Medium | Yes. The purchase goes through Apple or Google; we get no personal data | Medium: in-app purchase, a Pro screen, Restore, gating | Recommended. "No subscription" is a selling point. Works with no server: the stores keep the purchase, and the device checks it. |
| C | **Subscription** ($2.99/month or $19.99/year) | Higher per user, if they stay | Yes, if it unlocks only on-device features | Medium, plus a reason to pay each month | Hard to justify with no server costs and no hosted AI. Users of a notebook churn. |
| D | **Hosted AI credits** (demos and helper with no key; credits or a "Studio" subscription) | Highest potential | **No.** Needs a server of ours to hold the AI keys, count credits and check receipts | Large: a server, a key proxy, receipt checks, abuse limits, privacy rewrite | Removes the biggest barrier (most songwriters have no API key). Best as a 1.x step after launch, if the owner accepts a server. |
| E | **Tip jar / pay what you want** | Very low | Yes | Small (consumable purchases) | Good add-on to B, not a model by itself. |

## Recommendation

**B now, D later if the owner wants it.**

- **Free:** everything a songwriter needs to write and play a song. Unlimited songs, lyrics and chords, sections and linked sections, Arrange, key and tempo, undo, History (the last 10 versions of each song), print and PDF, the zip backup and import, one album.
- **Pro, one purchase ($9.99; $6.99 in launch month), "Family Sharing" on:**
  - Unlimited albums (set lists).
  - Full History: every version, compare and partial restore.
  - The song helper and song demos (still with the songwriter's own key in 1.0).
  - Themes, as they arrive (Night Mixtape first).
  - Automatic cloud backup when it ships? **No: keep backup free.** Never charge for safety of the songwriter's own work.
- **Founders:** anyone who installs before Pro ships gets Pro free (a flag on the device when the first Pro build runs and finds songs older than its release date). This keeps early testers happy.
- **Later (owner decision):** "Studio" credits for demos with no key (option D). That is a new epic, and it changes the hard lines.

Why not gate core writing: reviews come from people who write a full song for free. Pro sells to the ones who come back.

Expected numbers are guesses, not data: paid conversion for one-time unlocks in small productivity apps is often 2–5% of active users. Count it with the store reports after launch and change the price then.

## App changes for B

Each is a sub-issue of the launch epic.

1. **Decision record:** `docs/decisions.md` entry: the app may talk to the Apple App Store and Google Play billing through the OS for purchases only. Update the hard-line text in `AGENTS.md` and `PRIVACY.md` ("Purchases are handled by Apple or Google. We get no personal data.").
2. **In-app purchase module:** `expo-iap` (StoreKit 2 and Play Billing 7+) through `npx expo install`. A native change: builds for `main` and `preview`. Check the Expo SDK 58 docs and the module's support first (a small spike).
3. **Entitlement on the device:** a `pro` store that reads the purchase from StoreKit / Play Billing at launch and after a purchase; works offline from the last known state; no server receipt check (accept the small risk of piracy). Pure logic in `domain/` or `app/src/store` with tests.
4. **Pro screen:** one calm sheet: what Pro adds, the price from the store (never a hard-coded price), Buy, Restore. Opened from Settings and from each gated place ("Albums: one free; Pro for more").
5. **Gating:** albums after the first, History beyond 10 versions, the helper switch, the demo switch, themes. When Pro is off, the gated parts say what Pro gives; nothing is hidden in a way that confuses.
6. **Restore purchases** in Settings (Apple requires it).
7. **Store products (owner):** App Store Connect non-consumable `app.versesandvinyl.pro`; Play one-time product `pro`; the Paid Apps agreement, tax and bank details; the Small Business Program.
8. **Tests:** a tier A test for each gate with a fake store; an e2e row that the Pro screen shows the store's price; a device row (sandbox purchase, restore on a second device).
9. **Listing:** the "Pro" lines in store-listing.md; "In-App Purchases" shows on the store page.

## Open questions for the owner

1. Pick a model: B (recommended), A, C, or B now and D later.
2. The Pro price and the launch price.
3. What goes in Pro (the list above is a default).
4. Founders get Pro free: yes (default) or no.
