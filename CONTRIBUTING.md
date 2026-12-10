# Contributing

Thanks for helping make Verses & Vinyl better. Please read the [code of conduct](CODE_OF_CONDUCT.md) first.

## Run it

From the repo root:

```sh
npm install -g npm@11.21.2 && npm install
npm run verify              # run all checks
npm start -w app            # the app (Expo)
```

Once cloud backup lands, the app runs as an Expo development build rather than in Expo Go; the README will say how to build one.

## Tests

```sh
npm test -w domain          # the song model and its rules
npm test -w app             # pure modules in the app
```

The song model and every editing rule live in [`domain/`](domain/), in plain TypeScript with Vitest tests next to them in `src/__tests__/`. If a change could be wrong without anyone seeing it (a chord drifting off its letter, a lost line, a bad export), it belongs there with a test. The domain may not import React, React Native or Expo; lint enforces it.

The behaviour reference is [`prototype/index.html`](prototype/index.html). When the app and the prototype disagree, the prototype wins unless [`docs/decisions.md`](docs/decisions.md) says otherwise.

## Every dependency must justify itself

A new dependency needs one sentence in the pull request: why the platform or the Expo SDK can't do the job, and what native code it adds.

Add Expo packages with `npx expo install` from `app/`, so the versions match the SDK.

## Your songs are yours. Always.

This is a hard line. Pull requests that add any of the following are closed:

- AI outside the opt-in song helper (epic #59), or any AI that is on by default
- a server, or anything that needs one
- analytics, crash reporters or ad SDKs
- cookies, device IDs or fingerprinting
- third-party fonts, scripts or CDNs
- any request to a host other than the songwriter's own iCloud Drive or Google Drive/Docs
- asking for more cloud access than the feature needs

Songs stay on the device and in the songwriter's own cloud account. See [PRIVACY.md](PRIVACY.md).

## Issues

Bugs and features go in as issues; the templates set the title prefix and label. Prefixes are the conventional-commit words: `feat`, `fix`, `chore`, `docs`, and `epic` for a goal that takes several issues. Investigations are `chore(spike): …` with the `spike` label. Title it the way you would title the commit: `fix(editor): chords drift on wrapped lines`.

## Pull requests

- Keep them small and focused.
- Use conventional commit messages: `feat`, `fix`, `docs`, `ci`, `chore`, `refactor` or `test`.
- Say `Closes #N` in the description. Work is tracked in GitHub issues; the conventions are in [`.github/dev-process.md`](.github/dev-process.md).
- `npm run verify` must be green.
- Describe how you tested the change. Use the template that opens with each pull request.

## How agents work here

Agents follow the process in [`.github/dev-process.md`](.github/dev-process.md), starting from [`AGENTS.md`](AGENTS.md).
