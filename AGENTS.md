# Agent instructions

Verses & Vinyl (working name): a cosy, local-first songwriting app. Lyrics, chords and reusable sections; songs save on the device first and back up on their own to the songwriter's own iCloud Drive or Google Drive. One Expo app (iPhone, iPad, Android phones and tablets) in `app/`, one plain-TypeScript domain package in `domain/`. No AI, no accounts, no servers of ours, no trackers.

- **The queue is GitHub issues.** Epics hold sub-issues; the sub-issue order is the order of work. Issue titles and labels use the conventional-commit words (`epic`, `feat`, `fix`, `chore`, `docs`), plus `spike` on investigations. Details: `.github/dev-process.md`, "Issues are the queue".
- **Every session starts with a prompt that names one issue:** `Work on mjohnson139/verses-and-vinyl#<n>: check out main, read the issue and AGENTS.md, and do it.`
- **When pointing the owner to the next session:** give that prompt with the next issue's number in a copyable code block, and say whether a PR needs merging first or the next issue is the owner's.
- **End every issue by handing it off:** `.claude/skills/write-handoff/SKILL.md` (a comment on the issue, the next issue made ready, the prompt for the owner).
- **Scope:** the issue and its epic. The source of truth for version 1 is `docs/concept-v0.3.md`; the behaviour reference for the editor is `prototype/index.html` (port its logic, not its `window.claude` plumbing; its AI helper, sound page and artist profiles are parked); product decisions and their defaults are in `docs/decisions.md`.
- **How to work:** `.github/dev-process.md` (roles, issues, run contract, delegation, review, hard lines, Compound Engineering). **How the app works:** `docs/engineering-notes.md`. Past investigations: `docs/solutions/`.
- **Delegate:** the orchestrator is always a smart model (Opus at high effort, or better) and owns design, planning, judgment calls and review; well-scoped units go to the cheaper models pinned in `.claude/agents/` (`implementer` on sonnet, `mechanic` on haiku, `reviewer` on sonnet) with a brief from `.claude/skills/delegate/SKILL.md`.
- **Run hands-off:** pick up the named issue, implement, review, open the PR and babysit CI without asking for approval. The owner steps in only to merge, to run things on real devices, and for decisions only they can make.
- **Before every push:** `npm run verify` at the repo root. Every PR body says `Closes #<n>`.
- **Expo changes every SDK:** check the versioned docs for the SDK in `app/package.json` before using an Expo API; add packages with `npx expo install` from `app/` (in a cloud session, `EXPO_OFFLINE=1 npx expo install`: `docs/solutions/build-issues/expo-install-offline-in-cloud-sessions.md`).
- **Never:** merge, push to `main`, add a secret, add AI features, add a server, or send anything to a host other than the songwriter's own iCloud Drive and Google Drive/Docs.
