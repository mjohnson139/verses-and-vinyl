# Store listings

Draft text for the App Store and Google Play. Store copy is UI copy: it keeps its own voice, not Simplified Technical English. Each fenced block is the source of truth for its field. The character counts were checked on 2026-12-17; the listing issue adds a script that checks them on every change.

This draft assumes: automatic iCloud backup in 1.0, and Google Drive backup for Android after launch (owner, 2026-12-18), the name "Verses & Vinyl", and a free app with a one-time Pro unlock (business-model.md). Change the marked lines if the owner picks differently.

## Shared facts

| Field | Value |
|---|---|
| Name | Verses & Vinyl |
| Primary category | Music |
| Secondary category (App Store) | Productivity |
| Play category | Music & Audio |
| Price | Free, with an optional one-time Pro unlock |
| Ads | None |
| Bundle id / package | `app.versesandvinyl` |
| Support URL | `https://mjohnson139.github.io/verses-and-vinyl/support` (after Pages is on) |
| Privacy URL | `https://mjohnson139.github.io/verses-and-vinyl/privacy` |
| Marketing URL | `https://mjohnson139.github.io/verses-and-vinyl/` |
| Copyright | 2026 Matt Johnson (owner to confirm the legal name) |

## App Store

App name (30):

```text
Verses & Vinyl
```

Subtitle (30):

```text
Write lyrics, chords & songs
```

Promotional text (170, can change without a review):

```text
Write a verse, drop chords right on the words, and shape the song with reusable sections. Private by design: no account, no ads, no tracking. Your songs stay yours.
```

Keywords (100, comma-separated, no spaces after commas, do not repeat words from the name):

```text
songwriting,lyrics,chords,songwriter,lyric,notebook,guitar,chord,rhyme,demo,song,writer,ukulele
```

Description (4000):

```text
Verses & Vinyl is a cosy notebook for writing songs. Lyrics, chords and sections live together, so the song on your screen is the song you play.

WRITE THE WAY SONGS ARE BUILT
• Verses, choruses and bridges as sections you can move, repeat and reuse
• Linked sections: change the chorus once and every copy follows
• Arrange the song by dragging sections into place

CHORDS ON THE WORDS
• Tap a letter to drop a chord exactly where it changes
• Chords stay on their syllable when lines wrap, on phone and tablet
• Set the key and tempo, and switch between Lyrics and Chords views

NEVER LOSE A LINE
• Every change saves on its own, offline
• On iPhone and iPad, backs up on its own to your iCloud Drive. Nothing to press [Play text: leave out until Google Drive backup ships]
• New iPhone? Your whole library comes back from iCloud
• Undo and redo while you write
• History keeps saved versions: compare them and bring back the part you liked
• Back up your whole library as one file, and bring songs back in from Files, Mail or Drive

ALBUMS AND PRINT
• Gather songs into albums, in the order you play them
• Print a clean chord sheet or save it as a PDF

MADE FOR PHONE AND TABLET
• Two panes on iPad in landscape: your list and your song side by side

OPTIONAL HELPERS (OFF UNTIL YOU TURN THEM ON)
• Song helper: ask for a rhyme, a stronger line or a new verse, with your own Anthropic or OpenRouter key
• Song demos: hear a rough demo of your song made with Google Lyria, through your own OpenRouter account. You see the cost before every demo.
The helpers are off by default. When they are off, the app sends nothing to any AI service.

PRIVATE BY DESIGN
No account. No ads. No analytics. No trackers. We run no server, so we never see your songs.

VERSES & VINYL PRO [only if the owner picks the Pro unlock]
One purchase, no subscription: the song helper, song demos, albums without limits, and every new theme as it arrives.
```

What's New (1.0):

```text
The first release. Thank you for writing with us.
```

### App Privacy (nutrition label)

Apple counts data as "collected" when it leaves the device and the developer or a partner can get it. The app sends nothing to us. With the helpers on, the songwriter's own account at an AI provider gets the song.

- **Default answer: "Data Not Collected".** The AI calls go under the songwriter's own key, to a provider that the songwriter picked, only when they ask; we have no partner agreement and no access. This matches how other bring-your-own-key apps answer.
- **If App Review disagrees:** declare "User Content → Other User Content", Not Linked to You, Not Used for Tracking, purpose "App Functionality".
- Purchases (Pro): handled by Apple; we get no personal data. No change to the label.

### Age rating (2025 questionnaire)

| Question area | Answer |
|---|---|
| Violence, sexual content, profanity, drugs, gambling, horror | None |
| Medical or wellness | No |
| User-generated content shared with others | No (songs stay with the songwriter) |
| Messaging or chat with other people | No |
| Unrestricted web access | No (links open Safari) |
| AI assistant / chatbot | Yes, off by default, needs the user's own key |
| Advertising | No |
| Expected result | 4+ or 9+. Accept what the form gives. |

### App Review notes

```text
Verses & Vinyl has no account of its own. Songs save on the device and back up on their own to the user's own iCloud Drive. We run no server.

Optional AI features are off by default. To test them:
1. Open My Songs > menu (…) > Settings.
2. Turn on "Song helper", pick Anthropic, and paste this test key: <REVIEW_KEY_ANTHROPIC>
   (or pick OpenRouter and use <REVIEW_KEY_OPENROUTER>).
3. Open any song and tap the helper button.
4. For song demos: turn on "Song demos" (uses the OpenRouter key), open a song, Sound tab > Make demo, and confirm the cost.

Before any data goes to an AI provider, the app asks for permission and names the provider (guideline 5.1.2(i)).
The test keys have a small spend limit and will be revoked after review.
```

## Google Play

Title (30):

```text
Verses & Vinyl: Songwriting
```

Short description (80):

```text
Write lyrics and chords together. Private, offline, no account, no ads.
```

Full description (4000): the App Store description above, without the "[only if …]" note. Play allows the same text. Do not use emoji or "best/#1" claims (Play metadata policy).

### Data safety form

| Question | Answer |
|---|---|
| Does the app collect or share user data? | Yes, only when the songwriter turns on a helper and asks it |
| Data type | App activity: no. Personal info: no. **"Other user-generated content"** (the song text) |
| Collected or shared? | Shared? No: a transfer that the user starts and expects is not "sharing" in Play's terms. Collected: yes (it leaves the device) |
| Processing | Ephemeral: no (the provider can keep it under its own terms) |
| Required or optional | Optional |
| Purpose | App functionality |
| Encrypted in transit | Yes (HTTPS) |
| Can users ask for deletion? | No account and no data with us. Answer "No", and explain in the privacy policy |

### Content rating (IARC)

Category: "Utility, Productivity, Communication, or Other". Answers as in the Apple table. Expected: Everyone / PEGI 3.

### App access

"All features are available without an account. AI features need a key: use these test keys …" (same as the App Review notes).

### Target audience

13 and over. Do not pick the under-13 groups: the Families policy adds checks that do not fit an AI helper.

## Screenshots

### Sizes

| Store | Size (px) | Count |
|---|---|---|
| App Store iPhone 6.9" | 1320 × 2868 (portrait) | 6 (up to 10) |
| App Store iPad 13" | 2064 × 2752 (portrait) | 4 |
| Google Play phone | 1080 × 2340 | 6 (2 to 8) |
| Google Play 10" tablet | 1600 × 2560 | 4 (needed to show on tablets) |
| Google Play feature graphic | 1024 × 500 | 1 |
| Google Play icon | 512 × 512 | 1 |

### How we make them

1. Load the three sample songs (`sample-songs/`: "Porch Light Waltz", "Night Bus Home", "Paper Boats") into the web export.
2. Playwright takes each screen at the device size in CSS pixels times the scale (iPhone: 440 × 956 at 3x; iPad: 1032 × 1376 at 2x). This is the same e2e setup that the rubric checks use.
3. An HTML frame puts each screen in a device outline on a dark "vinyl" background with one headline. A script renders the frames to PNG at the exact store sizes.
4. The owner checks one real-device screenshot next to each web shot, so that the store does not show anything the phone does not do (App Store guideline 2.3.3).
5. The script and the frame live in the repo (`scripts/launch/`), so we can make them again after each look change.

### The six frames (story order)

| # | Screen | Headline |
|---|---|---|
| 1 | Editor, Chords view, "Porch Light Waltz" | Chords right on the words |
| 2 | Editor, section bar and Arrange | Build songs from sections |
| 3 | My Songs and albums | Every song, in order |
| 4 | History, compare two versions | Never lose a line |
| 5 | Sound tab with a demo ready | Hear a demo of your song (optional) |
| 6 | Settings, privacy lines | No account. No ads. No trackers. |

iPad: frames 1, 3 (two panes), 4 and 5.

## Preview video (optional, later)

A 15–30 second App Store preview: type a line, drop two chords, arrange, play the demo. It must be captured on a device (Apple does not allow made-up footage). The marketing demo video (marketing.md) can share the recording.
