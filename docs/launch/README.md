# Launch version 1

Status: draft plan (2026-12-17). Epic: #203, "epic: launch version 1 on the App Store and Google Play" (Phase 5: Launch). Sub-issues #189 to #202, and #82.

Owner, 2026-12-17: "We need to publish this app. I think it's pretty decent right now." The owner asked for a sweep of what blocks a launch, a marketing plan (how the app was built, and writing a song then hearing a demo), the App Store and Google Play listings, screenshots, a high-fidelity pass on the look, themes that appeal to more people (after launch is fine), where to find users, and how the app makes money.

| File | What it holds |
|---|---|
| [readiness.md](readiness.md) | The sweep: blockers, risks and checks, each with a fix and an owner |
| [store-listing.md](store-listing.md) | App Store and Google Play text, privacy answers, age rating, review notes, screenshot plan |
| [marketing.md](marketing.md) | Who it is for, the story, the demo video, channels, launch week, how we count results with no trackers |
| [business-model.md](business-model.md) | How the app makes money, the recommendation, and the app changes it needs |

## The order

The Google Play rule for new personal accounts (12 testers for 14 days in a closed test) is the longest wait. It starts first, and the other work happens inside those 14 days.

1. **Week 0 (now).** Decided 2026-12-18: free with a one-time Pro unlock, and automatic iCloud backup in 1.0 (Google Drive for Android after, so it does not hold up launch). Owner: the name, and the iCloud container (#6). Owner: Google Play account and the closed test track. Sessions: production config, privacy text, the AI consent step, store text in the repo.
2. **Weeks 1–2 (the 14-day Play test, and TestFlight).** Sessions: iCloud backup (epic #4), Pro unlock, look pass, screenshots, the small website (privacy and support pages). Owner: invite testers, run the launch gate on devices.
3. **Week 3.** Owner: production builds, submit to both stores. Sessions: marketing assets ready (demo video script, posts, press kit).
4. **Week 4.** Launch week (see marketing.md).
5. **After launch.** Google Drive backup for Android, themes (Night Mixtape first), hosted demos (if the owner picks it).

Cloud backup is the longest piece of work. If it is not done in weeks 1–2, launch moves out; the Play closed test still starts first.
