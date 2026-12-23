# Marketing plan

Draft, 2026-12-17. The plan respects the app's hard lines: no trackers in the app, no analytics script on the website. We count results with the stores' own reports and campaign links.

## Who it is for

1. **Hobby and gigging songwriters on guitar or piano** (the core). They now write in Notes, paper or a voice memo, and lose versions. They want chords on the words and a song that is easy to play from.
2. **Worship leaders and cover players** who keep chord sheets and set lists (albums are set lists).
3. **Privacy-minded creators** who do not want a subscription app that reads their lyrics.
4. **Builders and the AI-curious**: people who follow how apps are made with AI agents. They do not all write songs, but they share, and some do.

Later, with themes: a wider, less "cute" look brings in older and male songwriters, who are a large part of group 1.

## Positioning

- One line: **"A songwriting notebook where the chords stay on the words."**
- Proof points: chords on the syllable, reusable sections, history that never loses a line, private (no account, no ads, no trackers), works offline.
- Against competitors: most songwriting apps are subscriptions (about $4–$12 a month, or $40 a year). Verses & Vinyl is free, with one purchase for Pro. "No subscription" is a headline.

## Story angles

### 1. "Write a song, hear it back"

The hook for short video. One take, 30–60 seconds:

1. Empty song. Type a first verse (sped up).
2. Tap letters to drop G, C, D on the words.
3. Copy the chorus as a linked section, change one word, every copy follows.
4. Sound tab: pick a style, tap Make demo, see the cost, confirm.
5. The demo plays. Cut to the songwriter singing along.

Formats: TikTok, Instagram Reels, YouTube Shorts (vertical); a 3–5 minute YouTube "from idea to demo" version. Series idea: "One song a week with Verses & Vinyl", each a different genre.

Rights: a Lyria demo is the songwriter's own output, but check OpenRouter's and Google's terms for commercial use of generated audio before we post demos in ads.

### 2. "Built by one person and a team of AI agents"

The hook for builders. The repo is public, so the story is checkable:

- GitHub issues as the queue, epics with success rubrics, AI agents on cheaper models for well-scoped units, a smart model as the orchestrator and reviewer, the owner only merging and testing on a phone.
- Over-the-air preview updates on every PR, one PR on the preview channel at a time.
- Numbers to show: issues closed, PRs, tests, days from first commit to the store.

Formats: a long blog post ("How I shipped an iPhone and Android app without writing the code"), a thread on X and Bluesky, a Show HN post, a talk-style YouTube video with the screen, a dev.to and Hashnode cross-post. The concrete artifacts (rubrics, `dev-process.md`, the preview lock) make it more than an "AI built my app" post.

### 3. "Your lyrics are not training data"

The hook for privacy communities: no account, no server, AI off by default, and only with your own key. Short, factual, link to `PRIVACY.md` and the source.

## Channels

| Channel | What we post | Notes |
|---|---|---|
| r/Songwriting, r/WeAreTheMusicMakers, r/songwriters | A "I made this for myself" post with a short video; ask for feedback | Read each subreddit's self-promotion rules first; most allow it in set threads |
| r/iOSApps, r/androidapps, r/apple (app Saturday) | Launch post | Weekly promo threads |
| Hacker News | Show HN, the "how it was built" angle, link to the repo | Tuesday–Thursday morning US time |
| Product Hunt | Launch day page with the demo video | Line up a few supporters to comment, not to vote-ring |
| TikTok / Reels / Shorts | "Write a song, hear it back" series | 3 posts a week for the first month |
| YouTube songwriting educators | Free Pro codes, an honest review ask | Small channels (5k–50k) answer more often |
| Worship leader communities and Facebook songwriter groups | Set lists as albums, print chord sheets | Ask admins first |
| Songwriting organizations (NSAI chapters, local open mics) | A one-page PDF for workshops | Low cost, high trust |
| Apple "Get featured" nomination | Submit 2–3 weeks before launch | App Store Connect → Featuring Nominations |
| Google Play | Ask for a "Pre-registration" campaign after the closed test | Builds a launch-day install list |
| Press: 9to5Mac, MacStories, Android Police, music-tech blogs (MusicRadar, Ask.Audio) | Press kit + a short personal pitch | Press kit on the website: icon, screenshots, video, facts |

## Launch sequence

| When | What |
|---|---|
| Weeks 1–2 (Play closed test) | Recruit 14+ testers from friends and songwriting communities; they are also the first reviews. Website up. Record the demo video. Write the "how it was built" post. |
| Week 3 | Apple featuring nomination. Press kit ready. Pre-registration on Play. Schedule posts. |
| Launch day (a Tuesday) | Both stores live. Show HN + the blog post. Product Hunt. Reddit posts. First short video. Email to testers asking for an honest review. |
| Launch week | One short video a day. Answer every comment and review. |
| Month 1 | Weekly "song of the week" video. Ask happy users for a review (the in-app review prompt from the OS, after 3 saved songs, at most once). |
| Month 2+ | Themes release ("new look") as a second launch moment. Each big feature is a new story. |

## Measuring with no trackers

- App Store Connect Analytics and Play Console statistics: store views, installs, conversion, retention. These come from the stores, with users' own opt-in, and need no SDK.
- Campaign links: App Store `?pt=…&ct=<campaign>`, Play `&referrer=utm_source%3D…`. One link per channel. The store reports count them; the app reads nothing.
- Pro purchases per channel (store reports).
- Website: no analytics. Count GitHub stars and traffic (GitHub's own insights) for the builder story.

## Assets to make (each is a sub-issue)

1. Store screenshots and the feature graphic (store-listing.md).
2. The website: home, privacy, support, press kit (`docs/site/`).
3. The "write a song, hear it back" video script and shot list; the owner records on a phone.
4. The "how it was built" blog post draft, with numbers from the repo.
5. Launch posts for each channel, in a file the owner can copy from.
