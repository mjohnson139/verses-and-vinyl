# Verses & Vinyl

A cosy songwriting app for iPhone, iPad and Android. Lyrics, chords and reusable sections, kept safe in your own cloud. Optional AI features, off until you turn them on. No accounts, no servers.

[![CI](https://github.com/mjohnson139/verses-and-vinyl/actions/workflows/ci.yml/badge.svg)](https://github.com/mjohnson139/verses-and-vinyl/actions/workflows/ci.yml)

> **Status:** early. The repo has the song model and its rules, with tests; the editor and backup are being built in the open, one GitHub issue at a time. "Verses & Vinyl" is a working name.

## What it will be

- **Write songs.** Type lyrics that wrap like normal text, tap a letter to put a chord over it, and nudge it letter by letter. Chords stay on their letters as you type, split lines, join them or paste a draft from Notes.
- **Sections that repeat.** Verse, chorus, bridge. Repeat a chorus and it stays linked: fix a word once and every copy changes. Make Unique when the last chorus needs to be different. Move or delete parts, and Undo brings anything back.
- **Protected automatically.** Every change saves on your device first, then backs up within seconds to your own iCloud Drive or Google Drive. Nothing to press. A new phone signs in and the whole library comes back.
- **History.** Saved versions of every song, to compare and roll back.
- **Print and share.** Print a chord sheet, export to a Google Doc, or share plain lyrics and ChordPro.

Optional AI features are off by default. The song helper can chat about a song with your own Anthropic or OpenRouter key. Song demos can make a short demo of a song with Google's Lyria model, through your OpenRouter key, or with your own Suno account, when you ask and confirm the cost. When these features are off, the app shows no AI. What it won't have: accounts, ads, analytics, or a server of ours. See [the concept](docs/concept-v0.3.md) for the full picture and the roadmap.

## Privacy, in plain words

Your songs live on your device and in **your own** iCloud Drive or Google Drive. We run no server and never see them. The app talks to nothing else, except the AI provider you pick when you turn on an optional AI feature and use it. No analytics, no crash reporters, no trackers. Full details: [PRIVACY.md](PRIVACY.md).

## How it's built

| Path | What's there |
| --- | --- |
| [`app/`](app/) | The Expo app (React Native, TypeScript). Runs as an Expo development build because cloud storage needs native modules. A web build exists for automated tests only. |
| [`domain/`](domain/) | The song model and its rules in plain TypeScript, with unit tests: chord anchors, line splits and joins, paste, linked sections, Make Unique, arrange, version history, and the lyrics and ChordPro exports. No React, no Expo. |
| [`prototype/index.html`](prototype/index.html) | The single-file prototype that proved the editor. It is the behaviour reference; its AI helper is ported under epic #59; its sound page is parked. |
| [`docs/`](docs/) | The [concept](docs/concept-v0.3.md), [decisions](docs/decisions.md), [engineering notes](docs/engineering-notes.md) and [solved problems](docs/solutions/README.md). |

## Run it locally

```bash
npm install -g npm@11.21.2 && npm install
npm run verify              # typecheck, lint, unit tests, web export
npm test -w domain          # just the song rules
```

The app needs an Expo development build to run on a device once cloud backup lands (iCloud and Google Drive need native modules that Expo Go can't load). Until then, `npm start -w app` runs the placeholder in Expo Go or a browser.

## How work happens here

Work is tracked in GitHub issues: one epic per roadmap phase, sub-issues in the order they'll be done, and a spike in front of every risky decision. Most of the code is written by AI coding agents (Claude Code), each session picking up one issue and finishing it with a reviewed pull request; the owner decides scope, tests on real devices and merges. The process is written down in [`.github/dev-process.md`](.github/dev-process.md), and the agents' instructions are in [`AGENTS.md`](AGENTS.md).

## Licence

[PolyForm Shield 1.0.0](LICENSE). You can read, use, change and share the code, but not to make a product that competes with Verses & Vinyl. This is a source-available licence, not an OSI open-source licence. Versions published before 2026-12-18 were under MIT. Contributions welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).
