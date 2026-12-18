# Launch readiness sweep

Swept on 2026-12-17 against `main` at c7f5e20, the open issues, `PRIVACY.md`, `app/app.json`, `app/app.config.ts`, `app/eas.json`, and the current store rules. Each item has a severity:

- **Blocker:** the stores reject the app, or the app breaks a promise it makes in its listing.
- **Risk:** the stores can accept the app, but a rejection or a bad first review is likely.
- **Check:** probably fine; confirm once.

## Blockers

| # | Item | What we found | Fix | Who |
|---|---|---|---|---|
| B1 | **Automatic cloud backup is not built** | The concept, the README and `PRIVACY.md` promise songs that back up on their own to iCloud Drive or Google Drive. Phase 1 issues #13, #14, #15, #16 are still open, and #6 (Apple iCloud container, Google OAuth client) is not done. Today the app keeps songs on the device, and "Back up my songs" shares one zip. | **Owner decided, 2026-12-18: "We should def have the iCloud backups."** 1.0 ships automatic iCloud Drive backup on iPhone and iPad: finish epic #4 (#9, #10, #13, #14, #15, #16) for iCloud. Owner first: #6 (the iCloud container on the App ID). Owner, same day: Google Drive must not hold up the app. Android 1.0 keeps songs on the device, with the zip and Android Auto Backup (confirm the songs folder is in it and the helper key is not); Google Drive backup comes in an update. | Owner (#6), then sessions |
| B2 | **Privacy text does not match the app** | `PRIVACY.md` describes iCloud/Google Drive backup and Google Docs export (#118 is open). The stores check the policy against the app. | Rewrite `PRIVACY.md` for exactly what 1.0 ships. Publish it at a public URL. | Session |
| B3 | **No public privacy policy URL or support URL** | Both stores need a privacy policy URL. The App Store also needs a support URL. The repo is public, but a GitHub file view is a weak support page. | A small static site from the repo (GitHub Pages: `docs/site/`): home, privacy, support (an email address and a link to GitHub issues). No trackers, no cookies, no analytics script. | Session builds, owner turns on Pages and picks the email |
| B4 | **Google Play: 12 testers for 14 days** | A personal Play developer account made after 13 Nov 2023 must run a closed test with at least 12 testers, opted in for 14 days in a row, before it can publish to production. An organization account (needs a D-U-N-S number) does not have this rule. | Owner: make the Play account (or confirm which kind it is), make the app in Play Console, upload the first production-profile build to a closed test track, and invite at least 14 testers (a margin above 12). Start this first. | Owner |
| B5 | **Production build is not set up for the stores** | `app.json` has version `0.1.0`. There is no `ITSAppUsesNonExemptEncryption` key, so every TestFlight upload asks the export question. The `production` profile builds an Android APK only if told; the store needs an AAB (the default, so this is fine). The `submit.production` block is empty. | Set version `1.0.0`; add `ios.infoPlist.ITSAppUsesNonExemptEncryption: false` (the app uses only HTTPS from the OS); fill `submit.production` with the App Store Connect app id and the Play track (`internal` first). A native change: builds for `main` and `preview` after merge. | Session, then owner for the production build and submit |
| B6 | **AI consent before data goes to a third-party AI** | App Store guideline 5.1.2(i) (Nov 2025) says an app must clearly say what personal data goes to a third-party AI, name who gets it, and get permission first. Settings already says what is sent and to whom, under the switch. But there is no explicit "Allow" step. | When the songwriter turns on the song helper or Song demos for the first time, show a short sheet: what is sent, to whom (Anthropic, or OpenRouter and the model's company, or Google Lyria), when, and two buttons ("Allow and turn on", "Not now"). Keep the record on the device. A tier A e2e row: no request to an AI host before Allow. | Session |
| B7 | **App Review cannot test the AI features** | The helper and demos need the songwriter's own key. A reviewer without a key sees features that do nothing, which can fail guideline 2.1 (app completeness). | Owner makes a review-only Anthropic key and OpenRouter key, each with a small spend limit, and puts them in the App Review notes and the Play "App access" form. Revoke them after review. | Owner |
| B8 | **The Phase gates have not passed on devices** | #17 (Phase 1 gate), #37 (Phase 2 gate), #95 (feel native), #150 (app-wide helper) and #179 (music helper) are open owner checks. | Replace them with one launch gate (a device checklist, tier C rows) that the owner runs on the TestFlight and Play closed-test builds. Close or fold the old gates. | Session writes it, owner runs it |

## Risks

| # | Item | What we found | Fix |
|---|---|---|---|
| R1 | **App name not final** | "Verses & Vinyl" is a working name (#3). A search of the App Store found no app with this name on 2026-12-17. This is not a trademark search. | Owner decides. Before the listing: a USPTO trademark search and a search on both stores. Reserve the name in App Store Connect early (making the app record reserves it). |
| R2 | **Age rating with AI** | Apple's age rating questions (2025 form) ask about AI chat and generated content. Google's IARC form asks the same. The helper writes lyrics on request. | Answer honestly: no user-to-user content, no web browsing, AI assistant present but off by default. Expect 4+ / Everyone, or 9+ / Teen if a form counts the AI. Record the answers in store-listing.md. |
| R3 | **The look is narrow** | The owner: the look reads "like a teenage girl". The store screenshots show it first. | Before launch: a high-fidelity polish pass inside the current look (type, spacing, icons, empty states), and screenshot frames on a neutral dark "vinyl" background so the store page reads wider. After launch: themes, with "Night Mixtape" (`docs/plans/2026-12-06-bold-looks.md`) first. |
| R4 | **No first-run experience** | A new user opens an empty My Songs. Reviewers and new users see nothing to try. | Add a short first run: one sample song (from `sample-songs/`), already in the library, that shows sections, chords and the Sound tab. The user can delete it. |
| R5 | **Bring-your-own-key is a barrier** | Most songwriters do not have an Anthropic or OpenRouter key. "Write a song and hear a demo" is the best marketing hook, but it needs an OpenRouter key and credit. | Fine for 1.0 (the core app is complete without AI). Be honest in the listing. The hosted-demo option in business-model.md removes the barrier later. |
| R6 | **MIT licence, public repo** | Anyone can build and publish the same app. | Not a blocker. The value is the store app, the updates and the brand. Keep the name and icon out of the licence (a short `TRADEMARKS.md`). Owner decides (#3, Licence). |
| R7 | **Flaky e2e test** | #82: "build your own chord" fails at random. | Fix before release builds, so that a red check means something. |
| R8 | **Google Docs export is half-built** | #118 is open. It needs Google sign-in and OAuth verification. | Leave it out of 1.0. Do not mention it in the listing. |

## Checks

| # | Item | Result |
|---|---|---|
| C1 | Android target API | React Native 0.88 targets API 36. Google Play needs API 36 for new apps from 31 Aug 2026. Pass. |
| C2 | Production builds contact no update server | `app.config.ts` turns updates off for every variant except `main` and `preview`. Pass; keep the test. |
| C3 | Permissions | No microphone, no camera, no location, no contacts. `expo-audio` has the microphone turned off. Confirm in the built `Info.plist` and merged `AndroidManifest.xml` (no `RECORD_AUDIO`). |
| C4 | iOS privacy manifest | Expo modules ship their own `PrivacyInfo.xcprivacy`. Confirm that the production build has no "missing required reason" warning in App Store Connect after the first upload. |
| C5 | iPad | `supportsTablet: true`, and two-pane layouts exist. iPad screenshots are then required (13-inch). |
| C6 | App icon | `assets/icon.png` is 1024 × 1024, RGB with no alpha. Pass for iOS. Play needs a 512 × 512 export. |
| C7 | Accessibility | Not swept in depth. Run a VoiceOver and TalkBack pass on My Songs and the editor as part of the launch gate; fix labels on icon buttons. |
| C8 | Account deletion rules | Not needed: the app has no accounts. |
| C9 | Encryption export | HTTPS only, from the OS. Exempt. B5 sets the key. |
| C10 | Web build | Never shipped. Pass. |

## Owner-only list

1. Pick: backup at launch (B1), money model, app name.
2. Google Play developer account and the closed test with 14 testers (B4).
3. App Store Connect: make the app record (reserves the name), the Paid Apps agreement, tax and bank details (needed for any paid feature), and the App Store Small Business Program (15% fee instead of 30%).
4. Review-only AI keys with a spend limit (B7).
5. Turn on GitHub Pages, and pick a support email.
6. Production builds and submits (sessions never run these).
