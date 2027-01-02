# Decisions

Product decisions the owner has made, with the reason, newest first. Below them, the defaults the work proceeds on until the owner answers the matching item on #3.

## Decided

### 2027-01-01: Suno is in the app, on the songwriter's own account
Owner, 2027-01-01: "Suno mcp access is free to use with a song writing app. We need that asap." Epic: #266. Feature: #267.
- **This replaces the default of 2026-12-25** ("no songs sent before Suno's answer"). On this day we read Suno's terms again. The text is the same. It does not name MCP, and we found no page of Suno that gives this permission. The owner decided to go on.
- **Suno is a second provider for Song demos.** Lyria stays. Song demos stay off by default, and nothing goes to Suno before the songwriter taps Connect Suno.
- **The app calls Suno's official MCP server directly**, with no AI chat and no server of ours. Never an unofficial Suno API.
- **One static web page brings the sign-in back to the app** (`docs/site/suno/`), because Suno does not accept an app address.
- **A take plays from Suno.** Keep downloads the file, and asks first, because each download uses one of the songwriter's Suno downloads.
- **The app leaves the Suno model out**, so Suno uses the default model of the songwriter's plan.
- **Suno takes are not in the backup**, the same as other demos. They stay in the songwriter's Suno library.

### 2027-01-01: Songs go in and out as text: ChordPro, with our details in `x_vv_` directives
The owner asked for ChordPro "or maybe our own format", to bring songs in from Suno and to pass them back, and to keep the prompt and the instruments with the song (epic #261).
- **ChordPro is the exchange format.** The sound prompt, the players, the section kinds and the start times go in directives with names that start with `x_vv_`. Other ChordPro apps ignore names that start with `x_`, so one file serves both needs and we have no second format.
- **Suno gets three texts:** lyrics with `[Section]` tags, styles, and title. Suno has no place for chords, so the chords stay in the app.
- **Chords and key are the shapes the player uses, relative to the capo,** as in ChordPro. A prompt for a music tool uses the key that the listener hears.
- **We read charts that hold the plan in comments** (`{comment: Chorus | 1:03.0}`, then `{comment: | G | G |}`), because ChatGPT writes them so and the owner pasted one. **We write standard ChordPro only:** `start_of_verse`, `start_of_chorus`, `start_of_bridge`, `start_of_grid` and `copyright`. Start times go in `x_vv_start`, because ChordPro has no standard for them.
- **With no labels, the block that comes again is the chorus.** A label can have marks around it, such as `**Chorus**` or `(Chorus)`.
- **One screen reads all text:** ChordPro, Suno lyrics, chords above lyrics, and plain lyrics. The app finds the type, shows what it found before it adds the song, and says what it left out.
- **The sound prompt can have 1000 characters** (it was 600), because Suno's style box takes 1000.
- **The new fields need no new `schemaVersion`.** All of them are optional. A device with an older app version drops them when it saves the song again. We accept this: songs do not sync between devices yet, and the saved versions keep the fields.
- **All of this stays on the device.** The songwriter copies and pastes. Nothing is sent and no AI is used. The live Suno connection is #242.

### 2026-12-18: The licence is PolyForm Shield 1.0.0
Owner, 2026-12-18: "I want one where someone can not compete with me." The owner picked PolyForm Shield 1.0.0 from four options (PolyForm Shield, Functional Source License, all rights reserved, keep MIT).
- **People can read, use, change and share the code, but not to make a product that competes with Verses & Vinyl.** The licence has no end date.
- **It is source-available, not OSI open source.** The README says so.
- **Versions published before 2026-12-18 stay under MIT** for people who got them then. The new licence covers this version and all later versions.
- The SPDX id `PolyForm-Shield-1.0.0` is in the root `package.json`. This replaces the default "Licence: MIT" that was open on #3.

### 2026-12-25: A test of Suno through its MCP server, and no songs sent before Suno's answer
The owner chose "Yes, test the Suno connection" from three options (test the connection, copy and import only, park Suno). Research: `docs/solutions/spikes/suno-mcp-demos.md`. Issue: #242. Epic: #168.
- **This is permission for a test, not for a released feature.** The hard line on hosts does not change yet.
- **Default, until the owner says otherwise:** the app sends no song to Suno before Suno confirms in writing that an app like ours can use the server. Suno's terms prohibit use for "competing products or services" and do not name MCP.
- **Never use an unofficial Suno API.**

### 2026-12-18: "Instruments" becomes "Band", and one band can serve many songs
Owner, 2026-12-18: "instead of instruments, maybe that should be called band. And it'd be nice to be able to have like one band available across multiple songs." Epic: #211. Plan: `docs/plans/2026-12-18-bands.md`.
- **The Sound tab says "Band".** A band is a named group of players. Each player has an instrument and qualities, and an optional name.
- **A band is saved one time and many songs use it.** An edit to the band changes every song that uses it.
- **A song with no saved band has its own players.** Old songs with instruments load as their own players, with the same sound.
- **Default, until the owner says otherwise:** a player name is only a label and never goes into a prompt.
- **Default, until the owner says otherwise:** deleting a band gives each song that used it a copy of the players, so no song loses its sound.
- **Bands go in the backup**, as albums do. Demos keep a copy of the band, not a link.
- **Limits and prompt text (#212):** at most 8 players; an instrument and the qualities hold 80 characters each, a player name and a band name 40. A player gives "instrument (qualities)" to a prompt. The brief says "Band:". The demo request keeps "Instruments:", so an old song sends the same request.

### 2026-12-19: A free test demo, made on the device
Owner, 2026-12-19: "Testing these things is getting pricy." Then: "Yeah a test mode that we can just test with makes sense." Issue: #229. Epic: #168 (R12).
- **"Test sample" is one more row in the music model picker**, with the price "Free". It is on the demo card and in Settings, like the Lyria rows. It is not a separate switch.
- **The app makes the test demo on the device**: a WAV of about 20 seconds, from the song's chords and tempo. It sends nothing and costs nothing. The app bundles no audio file.
- **The rest of the flow does not change.** The demo card still shows only with Song demos on and an OpenRouter key saved. A test demo is saved, played, shared and listed in Demos like a Lyria demo.
- A cheaper paid provider (ACE-Step or MiniMax on fal) needs a new host, so it waits for an owner decision.

### 2026-12-16: Play song demos in the app with expo-audio
Owner, 2026-12-16, after testing #183 on V&V Preview: "We can't play the song in The app. I think this is a successful pass but you need to plan another pass for adding a player." The iOS share sheet showed the MP3 but did not play it. Issue: #176. Epic: #168.
- **`expo-audio` plays the demo in the app.** Each demo row has Play and Pause, a position bar the songwriter taps to seek, and the time. Share stays as an icon on the row.
- **Play only.** The config plugin turns off the microphone permission (iOS and Android) and background playback (no `audio` background mode on iOS, no foreground service on Android). Playback reads only the local demo file.
- **It plays with the iPhone silent switch on**, because the songwriter tapped Play to hear it. Other audio stops while a demo plays.
- **One demo at a time.** Playback stops when the songwriter leaves the song or deletes the demo that plays.
- This is a native change: new `preview` and `main` builds come before the update reaches the test apps.

### 2026-12-16: The first song demos come from Lyria through OpenRouter
Owner, 2026-12-16: "I really want to try out the open router google Lyra song generation." OpenRouter serves Google's Lyria models (`google/lyria-3-pro-preview`, `google/lyria-4`, `google/lyria-3-clip-preview`) on Chat Completions with audio output. The app already sends to `openrouter.ai` for the helper (epic #162). Issue: #183. Epic: #168.
- **Song demos use OpenRouter, not the Gemini API.** This replaces "Google Lyria 3.5 through the Gemini API" (2026-12-14) as the first provider. The app adds no new host. The Gemini API host stays allowed by the 2026-12-14 decision, but nothing uses it yet.
- **A separate "Song demos" switch** in Settings, off by default. It uses the OpenRouter key saved for the helper. The gate is: the switch is on and an OpenRouter key is saved.
- **The default model is Lyria 3 Pro** ($0.08 for a song). Lyria 4 ($0.10) and Lyria 3 Clip ($0.04, 30 seconds) are the other choices.
- **One confirmed tap, one request.** The Sound tab shows the cost first. The app never retries a demo by itself. Stop ends the request, and nothing is saved.
- **Demos stay on the device** (`demos/<song id>/`), not in the iCloud Drive or Google Drive backup. The demos of a deleted song (a tombstone) go at the next launch, so Undo of a delete keeps them. A song that is only missing from the list (a damaged file, a file from a newer app) keeps its demos.
- **Play from the share sheet first.** An in-app player needs `expo-audio`, a native module, so it comes with the next native build. (Done: see "Play song demos in the app with expo-audio", 2026-12-16.)

### 2026-12-18: Automatic cloud backup ships in 1.0

Owner, 2026-12-18 (launch thread): "We should def have the iCloud backups." Version 1.0 does not launch until automatic iCloud Drive backup works on iPhone and iPad: epic #4 (#9, #10, #13 to #16). Owner, 2026-12-18: "Google cloud we can work on but I don't want to hold up the app in that." Google Drive backup for Android does not block 1.0: Android launches with songs on the device, the "Back up my songs" zip and Android's own device backup, and Google Drive follows in an update. The launch epic #203 waits on iCloud only.

### 2026-12-18: Free, with a one-time Pro unlock

Owner, 2026-12-18 (launch thread, decision card): "Free + one-time Pro ($9.99)". Core writing stays free. Pro is one purchase, no subscription, no ads, no server: the purchase goes through Apple or Google, and the device checks it. Backup is never in Pro. Defaults until the owner changes them: $6.99 in launch month; Pro = unlimited albums, full History, the helpers, themes; founders get Pro free. Reasons and the app changes: `docs/launch/business-model.md`. Work: #194, #195 (epic #203).

Purchases use `expo-iap` on the device: StoreKit on iOS and Play Billing on Android, through the OS. The app sends nothing to a purchase server of ours or of a third party (never IAPKit or RevenueCat). Spike: `docs/solutions/spikes/in-app-purchase.md` (#194).

### 2026-12-14: A music helper: demos with Google Lyria, the songwriter's own key
Owner, 2026-12-14: "I want to investigate if we could use ai music generation services to create the tracks for a song. ... I find myself trying the ideas in my Google flow music. I want to make this a feature. Configurable like the ai feature." The owner then chose "Yes, Google Lyria first" from four options (Lyria first, ElevenLabs first, phase 0 only, park it). Research: `docs/solutions/spikes/ai-music-demos-and-stems.md`. Epic: #168. Decision issue: #170.
- **The app gets a music helper.** It makes a demo of a song, then stems and a mix in later phases.
- **The first provider is Google Lyria 3.5** (Gemini API), with the songwriter's own Google API key. The app calls `generativelanguage.googleapis.com` only when the music helper is on and the songwriter taps to make a demo. ElevenLabs (`api.elevenlabs.io`) comes later, for stems, and needs no new decision when it follows the same rules.
- **The same rules as the song helper** (2026-12-10): off by default and invisible when off; the key in the device keychain (`music.key.google`), never in a backup, an export, a log or a song file; a request only on a tap; the cost shows before each paid request; no automatic retry of a paid request.
- **Default, until the owner says otherwise:** a separate "Music helper" switch in Settings, apart from the song helper switch.
- **Default, until the owner says otherwise:** audio stays on the device and is not in the backup. The songwriter shares it with the share sheet.
- `PRIVACY.md` and the store labels change in the PR that first sends a request to Google (#176), not before.

### 2026-12-12: Albums keep songs in order; Recent and New are fixed views
Owner, 2026-12-12: "we're going to need to make some concept of organizing the songs as the list gets longer … you need folders to keep songs, and then also maybe like a new or recent ones." The owner chose Albums from three concepts (Shelves, Albums, Labels): "Albums all the way."
- **A song can be on many albums.** Each album has a track order, so an album can also be a setlist. Deleting an album never deletes a song.
- **Recent** is songs edited in the last 14 days. **New** is songs made in the last 14 days.
- **One file per album** (`albums/<id>.json`). Albums are in every backup and come back on restore.
- **No "Add album" button.** With the helper on, the songwriter asks for an album. With the helper off, "New album…" in a song's "Add to album" picker is the plain way.
- Plan: `docs/plans/2026-12-12-albums-and-app-helper.md`. Epic: #136.

### 2026-12-12: An app-wide helper that does what the app can do
Owner, 2026-12-12: "I really want to lean into the AI capabilities in the app, but not so much for the writing element, but basically just asking it to organize things and to create you a new song with a certain sound or chords. The AI should know how to do everything in the app that the app can do through the user interface, and then some." The owner approved the design on the concept canvas: "the help looks good."
- **One action catalog.** Every change the app can make is an action in `domain/`. The buttons and the helper use the same actions. A static check keeps it so.
- **The helper proposes; the songwriter decides.** Each proposed action is kept or skipped. Apply is one undo step. A delete starts as Skip.
- **The same hard lines as the song helper** (2026-12-10): off by default and invisible when off; only `api.anthropic.com`; only when the songwriter presses Ask.
- Plan: `docs/plans/2026-12-12-albums-and-app-helper.md`. Epic: #137.

### 2026-12-12: A Sound tab in the editor; the app keeps its look
Owner, 2026-12-12: "those new look and feel ideas, I don't like any of them … let's just stick with the way it looks right now." And: "the tabs for the chords and lyrics, so there's an extra sound one, I want to put that in … I want to make that accessible with just like in the prototype."
- **The look stays.** The "bold new looks" exploration stops. The work refines the current look with the prototype's small details (epic #133).
- **The Sound tab is in version 1.** It is the third tab after Lyrics and Chords (prototype `soundHTML`): the sound text, tempo, key, Instrumental, and the live prompt with Copy prompt and Copy full brief. The prompt and the brief are the same text as in Export (`domain/src/sound.ts`).
- **Artist profiles stay parked.**
- **No "Ideas" button yet.** It comes when the song helper has a Sound tool (epic #59).
- This replaces "Sound page parked for version 1" in `docs/concept-v0.3.md` and in the 2026-12-06 Sound prompt decision below.

### 2026-12-10: The song helper: optional AI, off by default, with the songwriter's own Anthropic key
Owner, 2026-12-05: "I know I said that was deprioritized, because Nava didn't want it, but I think I need to override her. We can have the ability to turn it off. But I really like having a chat bot to flesh out the guts of a song. Then we can edit and tweak." Owner, 2026-12-05, on model access (one of three options): the songwriter's own Anthropic API key. Owner, 2026-12-10: "I really want to get to the ai features."
- **The helper is optional, off by default and invisible when off.** When it is off, the app has no AI button, no AI screen and no AI request.
- **Model access is the songwriter's own Anthropic API key.** The key stays in the device keychain (`expo-secure-store`). It is never in a backup, an export or a log.
- **The app calls `api.anthropic.com` directly.** It sends the song and the request only when the songwriter asks the helper. Anthropic is the only host the app adds, and only with the helper on.
- **We run no server.**
- **Rejected:** a server with the owner's key. That is a server of ours.
- **Not now:** on-device models (Apple Foundation Models, Gemini Nano). They are private and free, but they are too weak for full songs and many devices do not have them. They can come later as a second option.
- **Not decided:** OpenAI as a second provider (#66). It adds a second host, so it needs an owner decision and a hard-line change first.
- **Still before launch:** the review of store rules for young users.
- Epic: #59. This replaces 2026-11-29 "No AI in version 1".

### 2026-12-10: Song helper settings
Decided in #61, as part of the song helper decision above.
- **Settings are one small file.** The file is `settings.json` in the store folder: `{ "version": 1, "helper": { "enabled": false, "provider": "anthropic" } }`. It is not a song file. No backup, export or song list reads it. A missing or damaged file gives the defaults: the helper is off.
- **The key has its own place.** The key is saved for each provider in the device keychain (`expo-secure-store`), under the name `helper.key.anthropic`. The key is never in `settings.json`, a log, a backup, an export or a song file. The web build (tests only) keeps the key in memory.
- **The "Test" button costs nothing.** It asks Anthropic for a list of one model (`GET /v1/models?limit=1`). It runs no model. The app calls Anthropic only when the helper is on and the songwriter presses Test.
- **One gate.** `useHelperEnabled()` is true only when the switch is on and a key is saved. Every AI entry point uses it and shows nothing otherwise. Turning the switch off keeps the key and hides every entry point.

### 2026-12-10: Song chat
Decided in #63, as part of the song helper decision above.
- **The model.** The chat uses `claude-sonnet-5-5` with effort `medium`. The request asks for the server-side fallback, so a busy model does not stop the chat.
- **The chat sends the last 6 turns.** That is 3 requests and 3 answers. Older turns stay on the device and are not sent.
- **The chat stays on the device.** It is saved in `helper-chats/<song id>.json` in the store folder. It is not in a backup, an export or a song file. The app removes the chat when the songwriter deletes the song.
- **The SDK.** The app uses the official Anthropic SDK (`@anthropic-ai/sdk`) in `app/` only. The domain package does not use it.
- **Apply is one undo step.** The songwriter keeps or skips each change. Apply puts all kept changes in with one Undo step.

### 2026-12-10: Song helper tools
Decided in #64, as part of the song helper decision above.
- **Four tools.** Feedback, Rhymes, Line check and Chord ideas. They sit in tabs next to Ask. The Sound tab stays parked.
- **Models.** Rhymes uses `claude-haiku-5-5` with effort `low`. It sends no fallback, because Haiku has none. Feedback, Line check and Chord ideas use `claude-sonnet-5-5`, as the chat does. Thinking tokens count toward the limit, so each tool asks for at most 16000 tokens on Sonnet and 8000 on Haiku.
- **Results are checked and capped.** The app takes the first JSON object in the answer. It cuts lists, words and notes to the prototype limits. It drops chord names that do not look like chords. An answer with no JSON shows the error copy.
- **Rhymes are cached in memory only.** The cache has one answer for each word. It ignores case. It is lost when the app closes.
- **Tools never write lyric lines.** They only show results. The songwriter places a chord from Helper ideas in the chord picker.

### 2026-12-11: Over-the-air updates publish on their own, one PR on preview at a time
Owner, 2026-12-11: "really need to figure out how to get these over-the-air updates out there automatically."
- **The runtime check finds uploaded builds.** `.github/scripts/check-runtime-version.sh` takes the newest finished build of the variant's app id, from a cloud build of that profile or a build sent with `eas upload` (whose `fingerprint.hash` is its runtime version). Before this, it read only cloud builds, so every publish failed after the owner moved to local Mac builds.
- **A preview lock replaces "the last PR pushed wins".** The PR with the `on-preview` label holds the preview channel. A push to another PR waits (`waiting-for-preview`) and publishes when the holder is merged or closed, or when someone removes its `on-preview` label. A label was chosen over "latest push wins" because a push to any PR could replace the build under test; it was chosen over a label the owner adds by hand because that is a step by hand.
- **Nobody publishes by hand,** and nobody pastes publish prompts on the owner's Mac. Publishing by hand to `preview` (2026-12-09 entry) stays only for when GitHub Actions is down.

### 2026-12-10: Google Docs export uses the monospace layout
Owner, 2026-12-10, after opening both samples in Google Docs: "Monospaced all the way."
- **Layout: a chord row over each lyric row, in a monospace font, wrapped at 68 columns** (`docsMonospaceHtml` in `domain/src/docsHtml.ts`). The two-row table layout is not used.
- **Upload: one Drive upload of the HTML, converted to a Google Doc**, in the songwriter's own Drive.
- **Scope: `drive.file` only, asked at the first export.**
- Investigation: `docs/solutions/spikes/google-docs-chord-layout.md` (#19).

### 2026-12-10: The update check tests iOS only, for now
Owner, 2026-12-10: "don't currently care about android", then "make the check iOS only for now".
- **The `publish` job checks only the iOS runtime version** (`CHECK_PLATFORMS: ios` in `.github/workflows/eas-update.yml`, read by `.github/scripts/check-runtime-version.sh`). A native PR no longer waits for an Android build.
- **Android updates still publish.** After a native change, they reach no Android app until a new Android build exists, and nothing says so.
- **To check Android again,** set `CHECK_PLATFORMS: ios android` in the workflow, or remove the line.

### 2026-12-09: Sessions publish to `preview` by hand; production stays with the owner
Owner, 2026-12-09, when a session could not publish a test update for PR #74: "We need to change the repo rules. That is not supposed to be for previews. Just production." Then: "Only to preview".
- **Sessions can publish to `preview` by hand,** with `npm run update:preview` from `app/`. `main` gets updates only from the workflow. The workflow still publishes merges and PR pushes; this is for the cases it can't do. This replaces "sessions no longer publish by hand" in the 2026-12-02 entry.
- **Production is the owner's:** `production` builds, `eas submit`, and any change to credentials, secrets, channels or updates for the store app.

### 2026-12-09: A calm History sheet, and a record with a V as the app icon
Owner, 2026-12-06: the record crate "sticks out like a sore thumb". Owner, 2026-12-09: "this history screen looks ridiculous … make it look like it belongs in the app", and "use that record as an icon for the app … cut out of V in it on the right side up".
- **The calm History sheet replaces the record crate** (#89, the demo's "Native" History). It uses the app's colours and the same sheet as Key & tempo. The header is the title "History" and a ✕. The name field and a "Save" button are on one row. One white card lists "Saved versions · N". Each row has a small record (30 pt) in the version's label colour, the name, "You · time", and a chevron. The whole row opens Compare. The version that matches the song has a "Now" tag and does not open Compare. Nothing moves on its own. When a version is saved, its row slides in (14 pt, 380 ms) and its record makes one half turn (600 ms, `cubic-bezier(0.2, 0.8, 0.2, 1)`), with the success haptic. Reduce Motion stops both. Checks: `app/src/editor/__tests__/historyCalm.test.ts` (no colour outside the theme, no repeating animation or bounce, the motion values).
- **The app icon is a vinyl record with a V cut out of its label, point down** (#102). Ink disc, pink label, on the page colour; the preview app has an orange label on a light orange background. `app/scripts/make-icons.mjs` draws every icon file; `app/src/build/__tests__/appIcon.test.ts` checks that the V is right side up. An icon change is native: it needs new `preview` and `main` builds.

### 2026-12-05: Tablet layout: two panes in landscape, a wider column in portrait

- **The owner chose two panes in landscape** (2026-12-05, #36). At a window width of 1000 pt or more, My Songs is on the left (320 pt) and the open song is on the right. From 700 pt to 999 pt, one pane with a 680 pt song column. Less than 700 pt, the phone layout.
- The layout comes from the window width, not the device, so Split View and Slide Over get the correct layout.
- In two panes, "‹ My Songs" is hidden in the editor. With no song open, the right pane says "Pick a song, or start a new one."
- Plan: `docs/plans/2026-12-05-phone-and-tablet-layouts.md`.

### 2026-12-05: Arrange is an in-page sheet held to the song's column; its delete toast sits on top
Decided by the session in #30, on the issue's defaults; the owner can overrule on the V&V Preview build.
- **The delete toast's Undo works on Android.** While Arrange is open, the toast renders at the editor's root, after the sheet, pinned near the top on the scrim (the sheet is at most 80% high, so that band is always clear). Its Undo is inside its parent's bounds, so Android delivers the tap; the Lyrics-mode toast in the bar's slot sits outside its parent and couldn't take one. Once the sheet closes, toasts go back to their usual places. The prototype's editor toast also sits high on the screen (`.toast`, `top: 222px`).
- **On a tablet the sheet is held to the song's column** (560 pt, `COLUMN`), as Key & tempo; the prototype says nothing for tablets. #36 may change both.
- **The section bar hides while Arrange is open** (prototype `barHTML`) by turning invisible and untappable, not by unmounting: the bar sits in the page's layout, so removing it would move the song under the scrim.
- **A move clears a delete's toast.** The prototype left "Deleted Bridge" up after a move, so its Undo would have taken back the move instead. Undo in the header still steps back through both.
- **Haptics:** a move ticks (`haptic.tick`), a delete is the soft `haptic.remove`, as for a removed chord.

### 2026-12-06: Export has a Sound prompt and a Sound brief; Share does the copying on devices
Owner, 2026-12-06: "I want to … get the export song brief that I can feed into Google flow music. So the other pr is fast tracked and I want a sound prompt as well."
- **Sound and Brief tabs** in the Export sheet, ported from the prototype's `soundPrompt` and `soundBrief` (`domain/src/sound.ts`), without artist profiles (still parked). The prompt is one line for the Sound box of Flow Music; the brief spells out the title, vocals, tempo, key, structure and chords, then the prompt.
- **A prompt made from the song.** Version 1 has no sound page, so when no sound is typed the prompt is made by fixed rules: the tempo gives the feel and a band to suit it, the key's mode gives the mood, the chords give the harmony, the sections give the shape, and the words per line give the vocal delivery. Then the key and the tempo. No AI and nothing leaves the device; the songwriter can edit the prompt in the music app.
- **One-tap Copy on every tab, with no new build** (owner, 2026-12-06 and 07: "Can we get a copy button on this screen", "All of the tabs please", "Put it by the top right of the text", "Can't we just copy when we tap copy"). Copy sits on the top right corner of the text, as on a code block, and shows a tick and "Copied". On a device it uses React Native's own Clipboard module (deprecated in JavaScript, still built into 0.88, so the installed test apps have it), looked up with `TurboModuleRegistry.get` (`app/src/editor/clipboard.ts`). If a later React Native drops it, Copy falls back to the share sheet, and `expo-clipboard` replaces it (#98).

### 2026-12-06: The History sheet is a record crate (replaced on 2026-12-09); chord pills never overlap
Owner, 2026-12-06, after testing PR 85 on an iPhone: "Overall this screen is weak. I don't like the way it animates in and the style is lame. I want this to feel cool and fun to use. Discard all standards and make something fun to use", and "note the problems with the screen format".
- **A record crate** (`app/src/editor/HistorySheet.tsx`, `app/src/ui/Vinyl.tsx`). The sheet is dark, like a record shop, and comes up on the shared sheet spring (drag down to close). A big record drops into the header with a spin and keeps turning. Each version is a record in a coloured sleeve (the colour comes from the version's id). Save version squashes under the thumb, gives a success haptic and throws a burst of notes; the new record drops into the crate with a bounce. Compare slides the record out of its sleeve and spins it, then the compare view opens. The version that matches the song now spins on its own, next to a small level meter. On a phone, Compare is a round play button, so a long name has room. Reduce Motion stops the spins, the burst and the bounces.
- **Layout fixes, with checks** (`e2e/smoke.spec.ts`, "the History sheet has room for everything"): the name field has a fixed height and no vertical padding, so iOS can't cut off its placeholder; the title is one line and clear of the close button; the sheet is at least 60% of the screen (up to 600 pt), so it is not a short strip.
- **Chord pills never overlap** (`spreadSpots` in `app/src/editor/chordLayout.ts`). On each visual line, a pill that would touch the one before it moves right just enough to clear it; a pill with room stays over its letter. Checked in "chords on letters side by side never overlap, in either mode".

### 2026-12-05: Saved versions: when they are kept, and how a restore works

- **"Your edits" is kept on its own** when a song opens, when the songwriter leaves it after a change, and before a restore, unless the newest version already has the same words. The prototype kept it only before a restore; the issue's default added opening and leaving (#35), so a session's work can always be compared later. A blank song gets none.
- **"Save version"** in the History sheet keeps the song now, with an optional name ("Saved version" when empty).
- **Compare and restore** follow the prototype's review: each change (title, key, tempo, song order, a section's name, a line edited, added or removed) can be kept or skipped; Restore applies what is kept as one Undo step and notes it as `Restored from “<name>”`. Nothing kept changes nothing. The change-by-change playback animation is left out for now.
- **The latest 60 versions** are kept, named or not, as in the prototype. If named versions get pushed out in real use, we keep named ones first.

### 2026-12-05: The chord picker is a popover at the letter; softer motion; the chord flies to its letter
Decided by the session in #79, on the issue's defaults; the owner judges the feel on the V&V Preview build and can overrule. Owner, 2026-12-05, after testing #57 on an iPhone: "my biggest complaint is just this bottom sheet for chords. When I tap, it's just really abrupt and it's big … a little floating window with an arrow from where you tapped"; "anytime we're animating the keyboard in or anything like that, it just needs to be a little slower"; "a game and how everything's kind of animated from one thing to the next we kind of want that feel".
- **A popover, not a sheet** (`app/src/ui/Popover.tsx`, placement rules in `popoverLayout.ts`). It opens below the tapped letter if it fits, else above it, else on the side with more room (it then scrolls). Above the letter, the arrow points at the chord row, so it never covers the place where the chord lands. 380 pt wide at most, and never wider than the screen less 12 pt each side: almost full width on a phone, narrow on a tablet. It grows out of its arrow on a soft spring with a small overshoot (`spring.popover`), and shrinks back into it as it closes. This replaces the 55% sheet of the #57 entry above.
- **No scrim; the song stays still.** The header doesn't fold and the song doesn't scroll when it opens. A tap on another letter moves it there on a glide; a tap on empty space in the song, a drag of the song, its ✕ or Android back closes it.
- **First view:** "In this song", the key's chords and a "Build your own ›" button. Build your own slides in as a second page of the same popover (‹ goes back), so the popover never grows.
- **The chord flies to its letter** (`ChordFlight.tsx`): a chip-sized pill flies from where the finger pressed to the chord's place, on a small arc, shrinking to pill size; the real pill pops in as it lands, with the haptic. A light tick when the popover opens.
- **Slower, softer motion:** the sheet spring about 0.5 s (was 0.38 s), the quick fade 200 ms (was 160), the base timing 320 ms (was 240), and softer `pop` and `glide` springs. The system keyboard's own speed is set by iOS and Android and the app can't change it; the bar and the header still follow it frame by frame.
- The chord edit sheet (nudge, swap, delete) stays at the bottom for now.

### 2026-12-05: The editor moves with the keyboard; our own sheets; one motion vocabulary
Decided by the session in #57, on the issue's defaults; the owner judges the feel on the V&V Preview build and can overrule. Owner, 2026-12-05, after using #56 on an iPhone: "the feel for the app, and how the keyboard UI animate together needs alot of work. It's feels very clunky. … It should be smooth and focused, and optimize entry of chords and lyrics."
- **Four libraries, all on the device.** None makes a network request, adds a host, or collects anything.
  - `react-native-keyboard-controller` (native, iOS and Android): the keyboard's position frame by frame on both platforms, including Android's edge-to-edge layout, where the window no longer shrinks for the keyboard. It gives the bar that rides on the keyboard, the scroll view that keeps the caret line clear, and swipe-down dismissal on Android. Without it the app only hears "will show" and "did show" and has to guess the rest, which is what felt clunky. No network code (checked).
  - `react-native-reanimated` with `react-native-worklets` (native): animation on the UI thread. The header fold, the sheets and the song's scroll follow the keyboard's or the sheet's own frames instead of waiting on the JS thread, so they can't stutter while typing. Worklets ships an optional `fetch` for code that runs inside worklets, and in development it loads the bundle from the Metro server; the app uses neither.
  - `react-native-gesture-handler` (native): dragging a sheet down to close it, alongside the scroll inside it. No network code.
  - `expo-haptics` (native, Expo SDK): the light taps below. No network code; silent in the web build.
- **Our own sheet** (`app/src/ui/Sheet.tsx`), not `@gorhom/bottom-sheet`, for the chord picker, Key & tempo and #30's Arrange sheet. It is a small component on Reanimated and Gesture Handler: the scrim fades, the sheet springs up, a drag down (or a fling) closes it, and its position is a shared value, so the header fold and the song's scroll move with it on the same spring. The chord picker is drawn in the page rather than in a separate window, so while it slides away the next letter can already be tapped; Key & tempo, which opens from inside the header, uses a Modal window. `@gorhom/bottom-sheet` would be one more dependency that isn't in the Expo SDK's list, with its own keyboard handling competing with keyboard-controller's.
- **The chord picker opens at most about half the window** (55%), sized to its content; "Build your own" scrolls into view inside it. The song scrolls the tapped letter near the top, so the letter and a few lines around it stay in sight. The prototype showed the whole picker at once; on a phone that covered about 60% of the screen.
- **Dismissing the keyboard:** drag down through the bar and the keyboard follows the finger away (iOS's interactive mode; keyboard-controller's gesture area on Android). Scrolling the song to reread a verse leaves the keyboard up; only a drag that carries on down into the bar and the keyboard takes it away, as in Messages. The "Hide keyboard" key stays at the end of the bar: a drag is invisible until you know it.
- **The bar rides on the keyboard, and the header folds with it,** in the keyboard's own frames on both platforms. This replaces the keyboard-avoiding view of the 2026-12-04 entry, and Android no longer depends on the window resizing. Dragging the keyboard away unfolds the header under the finger.
- **The caret line stays at least 24 pt above the bar** while typing, after Enter, after a join and when a section is added.
- **One motion vocabulary** in `app/src/ui/motion.ts`: a few durations, three springs (`sheet`, `pop`, `glide`) and two curves. Anything that moves with the keyboard follows the system's own curve. With Reduce Motion on, animations jump to their end and sheets fade in place instead of sliding.
- **Haptics, each a light touch** (`app/src/ui/haptics.ts`): a chord lands, each letter of a nudge, a nudge that can't go, a chord removed, a section added, repeated or made unique.

### 2026-12-05: Print and PDF: system dialog, system monospace font, printer page size, wrap long lines

- **Print through the system print dialog** (`expo-print`), from "Print chord sheet" in the Export sheet. The dialog also saves a PDF, so there is no separate PDF button.
- **A system monospace font** (Menlo on iOS, `monospace` on Android), not a bundled font. Any monospace font keeps chords over their letters, and a bundled font only makes the app bigger.
- **The printer's page size**, with 16 mm margins. The same sheet fits US Letter and A4; there is no page-size picker.
- **Long lines wrap at 72 characters**, the width that fits A4 at 11 pt, and each chord moves with its letter. The font does not shrink.
- Investigation: `docs/solutions/spikes/print-and-pdf-with-expo-print.md`. Pending: the owner's PDFs from iPhone, iPad and Android.

### 2026-12-04: The section bar, linked copies and Make unique
Decided by the session in #29, on the issue's defaults; the owner can overrule.
- **A dark bar at the bottom in Lyrics mode** with + Verse, Chorus and + Bridge, as in the prototype. Chorus repeats the song's first chorus as a linked copy ("Chorus repeated. It stays linked."), or adds a chorus when there is none. There is no button for a second, separate chorus: Make unique makes one from a copy. Chords mode keeps its hint in the same place.
- **With the keyboard up, the bar sits just above it**, as the prototype intends. It is part of the page's layout under the song, not laid over it, so the keyboard pushes it up (on iOS the keyboard-avoiding view does it; on Android it relies on the window resizing for the keyboard, which the owner checks on a device; if it doesn't, the editor needs a keyboard behaviour on Android too). It costs about 75 pt of a phone screen while typing; the song scrolls above it. The toasts in Lyrics mode sit just above the bar.
- **While the keyboard is up for a lyric line, the header folds to its top row** (back, Undo, Redo). The title, key and tempo, the save line and the Lyrics/Chords switch come back when the keyboard goes down; typing the title or the tempo doesn't fold it. Owner, 2026-12-04, on an iPhone: "there's not a whole lot of room to work with the keyboard up." The header took about a third of the screen and the song had one line; folding it about doubles the song's room. The prototype never met a keyboard, so this is ours. Tapping Chords closes the keyboard anyway, so hiding the switch costs no extra tap. The header also folds while the chord picker is open (owner, 2026-12-04: "In chord mode too"): with the full header, the picker left about 70 pt of song and the line being chorded sat half under it. The smaller edit sheet leaves room, so it doesn't fold the header.
- **A "Hide keyboard" key at the right end of the section bar while the keyboard is up** (a down chevron). Owner, 2026-12-05: "we don't really have a great way of dismissing the keyboard other than tapping off of it." It sits just above the keyboard, under the thumb, where the concept wants one-handed actions; a Done button in the header's top row would be out of reach. Enter makes a new line, so the return key can't put the keyboard away. The three section buttons give it room.
- **Linked copies:** a section played more than once has a dashed card and a "Linked ×2" button. The button opens "Edits here change all 2 copies of this chorus." with Make unique, which gives that copy its own section: "Chorus (variation)", or "Last Chorus" for the last copy ("Unique now. Edits here stay here.").
- Each add, repeat and Make unique is one Undo step. Moving and deleting parts (the prototype's "⋯" button) is #30.

### 2026-12-03: Undo and Redo: the prototype's stack, for as long as the song is open
Decided by the session in #28, on the issue's defaults; the owner can overrule.
- **Undo and Redo in the editor header**, faded when there is nothing to undo or redo, as in the prototype. They take back and redo any change to the song, and keep the last 80 steps.
- **What counts as one step** (the prototype's `lastKey`): a run of typing in one lyric line, a run of typing in the title, a run of tempo keys, a run of key changes in Details, and a run of nudges of one chord each undo in one go. Enter, joining two lines, a paste of several lines, and placing, swapping or removing a chord are steps of their own. Any other change, or an Undo, ends a run. Key changes join like the prototype's key menu did: try three keys and one Undo goes back to the key before.
- **The stack ends when the song is closed**, as the prototype's `resetEditor` does. An Undo is saved like any edit. Saved versions that last across sessions are #35.
- **The "Chord removed" toast keeps its own Undo** (#34), and the header Undo also brings the chord back. Undo or Redo in the header closes the toast, the picker and the edit sheet, as the prototype's `setSong` closes the picker and sheet.

### 2026-12-02: Bring songs back in: from the menu and from other apps' share sheet
Decided by the session in #49, on the issue's defaults; the owner can overrule.
- **"Bring songs back in"** sits in the library menu under "Back up my songs" and opens the system file picker for a backup zip or one or more song `.json` files (also songs saved from the prototype, which have no id: they get a new one, and are skipped when a song with the same words is already here).
- **Send to the app from Files, Mail or Drive** (the owner, 2026-12-02: "Any way we can use iOS send to functionality to receive the file?"): `expo-sharing`'s share extension on iOS and a share intent on Android, for zips and JSON files only. Each test app has its own extension and App Group (`app.versesandvinyl.ShareExtension` / `group.app.versesandvinyl`, and the `.preview` ones), so a backup moves from Verses & Vinyl to V&V Preview this way. A shared file closes the open song (saving it), opens My Songs and shows the same line as the menu. EAS makes the extension's credentials on one interactive iOS build per profile from the owner's Mac (done for both, #50), so the fallback of document types ("Open in") with no extension wasn't needed.
- **The same song already here** (same id): whichever copy has the newer edit time becomes the song and the other is saved as a version, so no words are lost. A newer copy coming in keeps the device's copy as "Your edits"; an older copy is kept as "From a backup". Same words count as already here, so importing a backup twice changes nothing. A song on the device from a newer app is never touched.
- **A song deleted on this device comes back** when a backup that has it is brought in: bringing songs back in is how a songwriter undoes a delete after the toast has gone. One import runs at a time.
- **What it says:** "Added 3 songs, updated 1", "kept 1 older copy as a version", "Every song was already here"; files that aren't songs ("Couldn't read 2 files") and songs from a newer app ("1 song needs a newer version of the app") are skipped and counted.

### 2026-12-02: Back up my songs: one zip through the share sheet; import in a follow-up
Decided by the session in #27, on the issue's defaults; the owner can overrule.
- **A zip, not a folder.** The share sheet (`expo-sharing`) takes one file, and Android cannot share a folder at all; a zip is one file the songwriter can save to Files, iCloud Drive, Google Drive or attach to an email, and a laptop opens with a double-click. It is made by `fflate`, a small pure-JavaScript zip library with no native code.
- **What is in it:** a folder `My Songs <date>/` with one `<title>.json` per song (the store's own song format, so it can be brought back in), named so it opens on macOS, Windows and Drive, and numbered when two songs share a title. Deleted songs and version history are left out; a song from a newer app is copied as it is.
- **"Back up my songs" lives in a menu** (☰ beside the "My Songs" heading), not as a button on the page. The owner, on testing it on the iPad (2026-12-02): "just having that button down at the bottom like that seems kind of amateur. We need a hamburger menu that has like backup songs in there", and the page should not turn into everything thrown on it. Library-wide actions (backup now, bringing songs back in with #49) go in that menu; the page keeps New song and the songs. Nothing leaves the device until the songwriter picks a place in the system sheet.
- **Importing the files back** (and prototype songs): #49, above.

### 2026-12-02: Two test apps, one per channel, updated by GitHub Actions
The owner wants each merge to `main` on their devices without anyone starting an update, and PR work kept apart from it ("we don't necessarily want main to overwrite preview"). Their answers to the options put to them (#46):
- **Two apps side by side**, not one app that switches channel. **"Verses & Vinyl"** (`APP_VARIANT=main`, build profile `main`) keeps the base id `app.versesandvinyl` and follows the `main` channel; installed over the earlier preview build it upgrades in place and keeps the songs, and at release it becomes the store app with the same id. **"V&V Preview"** (`APP_VARIANT=preview`) is `app.versesandvinyl.preview`, with an orange icon, on the `preview` channel; it is a separate, empty app.
- **GitHub Actions publish the updates** (`.github/workflows/eas-update.yml`), not sessions (changed 2026-12-09: sessions can publish to `preview` by hand too). A push to `main` publishes to `main` with the commit's first line; a push to a PR from this repository publishes to `preview` as `PR #<n>: <title> (<sha>)`, and the last PR pushed wins. Both only after `verify` passes, one at a time per channel. The job fails loudly when the commit's runtime version doesn't match the latest build of that profile: a native change needs a build first.
- **Defaults taken:** no PR comment with the update link (the check and its summary are enough); sessions no longer publish by hand (changed 2026-12-09); both profiles use the EAS `preview` environment.
- **Later:** V&V Preview's own id and scheme will need their own Google OAuth client and redirect when Google sign-in arrives (Phase 1), and its own iCloud container if it backs up.
- Production is unchanged: updates off, no URL, no channel. Turning updates on for the store build at release is a separate owner decision that changes `PRIVACY.md`.

### 2026-12-01: Chords over wrapped lyrics: measure a copy of the line (spike #33), pending the owner's iPad check
Decided by the session on the evidence a cloud session can get (the web export at four widths, and the React Native 0.88 and react-native-web sources); the owner could not run the device check that night, so this is the default the work proceeds on until they have.
- **Approach: `ChordLine` (`app/src/editor/ChordLine.tsx`, rules in `chordLayout.ts`).** A `Text` copy of the line with the same type and width lies on the editable field. Its `onTextLayout` gives where each visual line starts and its baseline, and a hidden `Text` that never wraps measures each chord's x. The type lives in one place (`lyricText.ts`), so the field and the copy can't drift. Chosen over one view per letter (the prototype's Chords mode), which can't wrap a long word at its hyphens like the field does and splits emoji such as ❤️.
- **Chords mode swaps the field for that same `Text`, made visible**, as the prototype swaps modes. Nothing reflows between modes, because it is the same layout. A tap becomes an offset in our code (`offsetAtPoint`) from the measured letter edges, not from a per-letter nested `Text`. Android resolves a tap on a nested `Text` to the nearest gap between letters, so it would pick the wrong letter on half of all taps. A tap never lands inside an accented letter or a joined emoji.
- **Chords sit 3 px above the capitals of their letter**, at the letter's left edge less 3 px (the prototype's `left: -3px`). Soft pills in Lyrics mode, bold in Chords mode, as in the prototype.
- **What the owner checks on the iPad** (long-press "My Songs" to open the comparison screen; PR #44 says how to install it): in Lyrics mode with "Show mirror" on, the red copy sits exactly on the black words of every line, including the long line, the accents, the emoji and the long hyphenated word, in portrait and landscape; each pill sits over its letter; typing in a line keeps its chords on their letters. In Chords mode, a tap on a letter puts a C on that letter, including on an emoji and on the first letter of a wrapped line. Then the "60-line song" timing for A. If the copy doesn't match the field on iOS, #34 does not start on this approach; the fallbacks are in the investigation.
Details and numbers: `docs/solutions/spikes/chords-over-wrapped-lyrics.md`.

### 2026-12-01: Over-the-air updates in test builds only, and a build identifier
The owner wants to push a JavaScript-only change to their devices without a new build ("I want to be able to push to a preview channel … we need a build identifier as well"), and chose, of the options put to them:
- **Test builds only.** `preview` builds (and, since 2026-12-02, `main` builds) take over-the-air updates from Expo's update service, each on its own channel (`preview`, and `main` for main builds). The production build has updates turned off, so the app songwriters install still talks only to their own iCloud Drive and Google Drive, and `PRIVACY.md` doesn't change. This is the one exception to the hard line on third-party hosts, and it covers test builds only.
- **A build identifier at the foot of My Songs**, on every build: app version and build number, the short git SHA of the running code, the channel, and `built-in` or the date of the running update (for example `v0.1.0 (12) · 47dfe35 · preview · update Dec 1`). The owner asked for the commit rather than the update id. A device check names the code it checked.
- **Updates are fetched on their own and offered in the version line, not forced.** A preview build checks when it comes to the foreground; on My Songs the footer gains "New version ready · Install". Ignored, the update installs on the next cold start. A long-press on the footer line checks at once. (Tried and dropped: a toast with Update and ✕, which "doesn't look like it's part of the app", owner, 2026-12-01.)

### 2026-11-30: Local features first, cloud backup after
The owner, on seeing the first build on their iPad: "I want to get to as much local functionality as we can." The editor epic (#38: line-by-line lyrics, undo, sections and arrange, chords, key and tempo, sharing, version history, tablet layouts) now runs before the cloud-backup half of Phase 1 (#9, #10, #13–#17), which also waits on the owner's developer accounts (#6). Songs are still saved on the device first and crash-safe (#11). Until automatic backup lands, a full-library export (#27) lets the songwriter keep a copy of every song wherever they choose. Print and PDF (#20) may follow the editor before backup. The roadmap's phases keep their content; only their order changes.

### 2026-11-29: Version 1 scope (concept v0.3)
From [`concept-v0.3.md`](concept-v0.3.md), after Nava's feedback on the prototype:
- **No AI in version 1.** (Replaced on 2026-12-10 by "The song helper: optional AI, off by default", above.) Songs are written by people. The prototype's AI helper, sound prompts and artist profiles are parked; their fields stay optional in the schema so prototype data imports.
- **Protected automatically.** Every change saves on the device first and backs up to the songwriter's own iCloud Drive or Google Drive within seconds, with nothing to press. Backup is in the very first phase.
- **Several devices, one at a time.** Each device pulls the latest copy on open; editing one song on two devices at once is version 2.
- **Print and Google Docs** in version 1; plain lyrics and ChordPro through the share sheet.
- **No central server.** We never hold anyone's songs.
- **Platform:** Expo (React Native, TypeScript) for iPhone, iPad, Android phones and tablets, as a development build from day one (cloud storage needs native modules). The web build exists for automated tests only.

### 2026-11-30: Deletes leave a tombstone, saves keep the previous copy, unplayed sections stay
Three store decisions left open by #8, made in #11:
- **Tombstone.** Deleting a song replaces `songs/<id>.json` with `{ id, deleted: true, updatedAt, schemaVersion }`, so another device does not bring it back. The library index leaves it out. The song's versions stay, so Undo (which saves the song again over the tombstone) brings back its history too.
- **A `.bak` of the previous copy.** A save writes `<path>.tmp`, moves the old file to `<path>.bak`, then moves the temp file into place. The old copy is never removed before the new one is in place, and it stays until the next good save. Neither platform fsyncs, so a power cut can leave a just-saved file empty. When a song file won't parse, the store quarantines it and falls back to the `.bak`, then to the song's newest version. It costs one extra move per save and one extra small file per song.
- **When in doubt, words win over a delete.** If a song file is damaged and its `.bak` is the song, the store restores the song, even though the damaged file may have been a tombstone (a power cut right after a delete). The store can't tell which it was, and a deleted song that comes back can be deleted again; lost words can't be brought back.
- **Sections no longer played are kept**, not garbage-collected on save. Naming counts them so "Verse 2" never repeats after a delete, and they are small. We revisit if songs grow noticeably.

### 2026-11-30: Songs are stored as one JSON file per song, with a library index
Spike #8 measured three local stores with 200 songs: one JSON file per song (scanning every file for the library list), the same files plus an `index.json` for the library list, and SQLite. In the sandbox every operation a songwriter waits on took a few milliseconds or less in all three (SQLite saves faster, the index loads the library faster). The only cost that grows with the library is scanning every file, and the index removes it. JSON files win because they mirror the cloud layout, so backup and restore copy files as they are. They also need no extra native module, and a damaged file costs one song, not the library. Writes go through one queue, to a temp file that is then swapped in. A check at launch finishes or discards any swap the app was killed in the middle of, and a file that won't parse is quarantined, never deleted. Details and numbers: `docs/solutions/spikes/local-store-json-files-vs-sqlite.md`. Phone numbers are still to come from the owner. We revisit if, on either phone, loading the library with the index takes more than 100 ms, a save more than 50 ms, or opening history more than 150 ms (p95).

### 2026-11-30: One chord per letter, even after a delete or a join
The prototype could end up with two chords on one letter: delete a letter that had a chord and the chord collapses onto the next letter's chord; join a line ending in a chord after its last letter onto a line starting with a chord. It then showed both in Lyrics mode but could select only one in Chords mode. The domain now keeps one: the chord that moved with a surviving letter wins, and Undo brings the other back. Shows in `domain/src/anchors.ts` (`oneChordPerLetter`); owner may override on #3.

### 2026-12-09: The domain is stricter than the prototype on a lone line break and inside an emoji
The differential tests (#75) found three places where the domain and the prototype differ. Two of them protect the songwriter's words, so the domain keeps them. First, a paste splits on a lone `\r` (old Mac line endings). It also splits on `\n` and `\r\n`. The prototype left the `\r` in the text. Second, a cursor or a selection edge inside an emoji (a surrogate pair) snaps to a whole character. So no chord sits inside an emoji. The prototype did not snap. A real text field cannot put the cursor inside an emoji. The same holds when you replace one emoji with another that shares its first half, for example 🎵🎵 with 🎶🎶. The prototype finds the edit by a common prefix. That scan stops inside the pair. The prototype then puts a chord inside an emoji. The domain widens the edit to whole characters. Third, the prototype never shows Make Unique on a part that plays once. The domain returns the song as it is. The tests skip that case. The code is in `domain/src/anchors.ts` and its tests. The differential tests leave these inputs out or adjust them narrowly (`domain/src/__tests__/prototype/allowedDifferences.ts`). Owner may override on #3.

### 2026-12-12: The deleteSong action takes the song off every album
The action catalog (#145) has one `deleteSong` action. It deletes the song and takes its id off every album that has it. Before this, a deleted song's id stayed on its albums until the track was removed, and the album screen hid it. The action is cleaner: an album never points at a song that is gone. Undo of a delete must bring back the song and its places on albums. So `runAction` (#146) records the songs and the albums as one undo step, and it writes the tombstones for the deleted song. Chords and line splits from an action go only where a tap can put them (`tapStops` in `domain/src/anchors.ts`), the same as in the editor.

### 2026-12-12: The helper's changes that remove words start as Skip
The helper's review list (#147) starts some rows as Skip, not Keep. These are deletes, a change to a line that already has words (`setLineText`), and removing a chord. The songwriter owns every word. A change that takes words away must be a choice, not a default. The songwriter can still turn each row on before they tap Apply. Adding lines, chords, titles and other changes start as Keep. Owner may override on #3.

### 2026-12-13: The app-wide Ask shows only outside a song
The owner tested the Ask helper on an iPhone. Two AI buttons in the song editor felt odd. So the app-wide Ask shows only on My Songs and its album row. Inside a song, only the song helper shows. The owner also asked for replies that stream in as they arrive (#158).

### 2026-12-14: OpenRouter is the second AI provider, and only when the songwriter picks it
The owner wants to use models from more than one company (epic #162). Settings now has a provider choice: Anthropic (the default) or OpenRouter. Each provider has its own key in the device keychain. OpenRouter also needs a model, picked from OpenRouter's list of models that can use tools. The app sends to `openrouter.ai` only when the helper is on, OpenRouter is picked, and the songwriter asks the helper or opens the model list. It never sends to both. OpenRouter passes the song on to the company that runs the picked model. The app sends no app name or site header to OpenRouter. The provider uses plain `fetch`, with no new package (spike #163). Under the key field, a "Get an … key" link opens the picked provider's key page in the browser (owner, 2026-12-14). The app sends nothing to that page; the browser opens it.

### 2026-12-14: Ask writes lyrics when the songwriter asks for them
Owner, 2026-12-14: an Ask for a song "with lyrics" gave a song with empty lines. The Ask prompt and the `newSong` tool said to write only words that the songwriter gave. Now Ask writes words when the songwriter asks for them ("write a verse", "with lyrics"), and leaves lines empty when they do not. Ask still never rewrites a line that has words unless the songwriter asks, and a change to such a line still starts as Skip in the review. The four song tools (2026-12-10) still never write lyric lines.

## In force by default (open on #3)

Each has a default the work proceeds on. Answer on #3 and the answer moves up into "Decided".

- **App name:** "Verses & Vinyl", the repo name, until one is picked (needed before store listings).
- **Bundle ID / package name:** `app.versesandvinyl`, set in `app/app.json`. It is baked into the iCloud container and the Google OAuth client ids, so it must be final before the developer accounts (#6), and it can't change after the first store build.
- **iPhone users on Google Drive:** iOS offers both iCloud Drive and Google Drive, iCloud first, so mixed households can share a library.
- **Cloud folder:** the hidden app folder (iCloud container not shown in Files; Google Drive `appDataFolder`), confirmed or changed after #9.
- **Offline edits on two devices:** newest edit wins per song; the other copy is kept as a "From another device" version.
- **Google sign-in for iCloud users:** only at the first Google Docs export, asking for app-created files only (`drive.file`).
- **A minimal library in Phase 1:** a plain song list and plain-text editor (#12), so the Phase 1 gate has songs to back up.
- **Young users:** no data collection, no accounts of ours, no AI unless the songwriter turns on the helper (2026-12-10); store rules for teen users reviewed before launch.
- **Version 2 live editing:** decided once version 1 is in daily use.
