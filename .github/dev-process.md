# How to work in this repo

Every session starts from a prompt that names one GitHub issue, and should be able to finish it without asking the owner anything that is not a product decision. This file is the shape of that work.

## Roles

- **The owner** is the product manager. They decide scope and answer open questions, test feel on real phones and tablets, hold every account and identifier (Apple, Google Cloud, Expo), and are the only one who merges. An owner comment on an issue or a PR beats this file and the issue body.
- **The orchestrator** is the session's main model, and it is always a smart one: Opus at high effort, or better. It owns design, planning, every judgment call and review. It reads the issue, splits it into units, writes briefs, delegates, reviews what comes back, integrates, runs the checks and hands the issue off. It writes code itself only when a brief would take longer than the code, when the unit is the judgment (a tricky port, a sync rule), or when a delegated attempt failed twice.
- **Delegates** are cheaper models (Sonnet, Haiku) defined in `.claude/agents/`, which pin their models. They get clearly defined, well-scoped work: implementing a specified unit, mechanical edits, inventories, running `gh` and CI commands. One unit each. See "Delegation" below.

## Issues are the queue

Work lives in GitHub issues, not in a file. Changing the plan or the order is an edit on GitHub, never a PR.

**Types.** An issue's type is a conventional-commit word, used twice: as the title prefix and as the label. The issue, its branch, its commits and its PR then share one word.

| Type | Label | Use for |
|---|---|---|
| `epic` | `epic` | A goal that takes several issues. Its sub-issues are the work. One epic per roadmap phase in `docs/concept-v0.3.md`, each in the matching milestone. |
| `feat` | `feat` | New or changed behaviour a songwriter or the owner can see. |
| `fix` | `fix` | Something is wrong. Bug reports from the template get this. |
| `chore` | `chore` | Upkeep with no user-visible change: CI, tooling, an owner task, a deferred review finding. A `ci:`, `refactor:` or `test:` commit closes a `chore` issue. |
| `docs` | `docs` | Documentation only. |

**Spikes.** An open decision or risk from `docs/concept-v0.3.md` is a time-boxed `chore(spike): …` issue that also carries the `spike` label. It ends in a written decision (`docs/decisions.md`) and an investigation (`docs/solutions/`), not in shipped features. Throwaway code stays out of `app/src` unless the issue says it becomes the basis of the real thing. A spike comes before the work it de-risks in the epic's order.

Titles read like the commit that will close them, scope optional: `feat(backup): backup status on every screen`, `fix(editor): chords drift on wrapped lines`, `chore(spike): local store, SQLite or one JSON file per song`, `epic: foundation and backup`.

**Epics and order.** An epic is an issue with the `epic` label whose children are GitHub sub-issues (`gh issue create --parent <epic>`). The order of the sub-issues, top first, is the queue; drag to reorder. A hard dependency is a `blocked by` relation (`gh issue create --blocked-by <n>`), and a session does not start a blocked issue. Milestones mirror the roadmap phases (`Phase 1: Foundation and backup` … `Phase 5: Launch`); every issue sits in one.

**Owner work.** Something only the owner can do (accounts, identifiers, a build on a real device, a phone test) is a `chore` assigned to the owner. A session stops at it and says so. A non-blocking "have a look" is the same thing without anything blocked by it.

**Decisions.** Open product questions sit in one `chore` issue assigned to the owner, each with the default the work proceeds on. An answer gets written into `docs/decisions.md` in the next PR that touches the area, and the item is ticked.

**The body of a work issue** is the brief a cold session needs: `Goal` (what is true when it is done), `Context` (owner quotes with dates, what already exists, links), `Decide in this issue`, `Units` (what to delegate and to whom), `Definition of done` (a checklist that ends with verify green, review answered, and a PR that closes the issue), `Not this issue`. A work issue also names the epic's rubric rows it serves (`Rubric: R2, R4`), and its definition of done holds the checks for those rows (see "Verification and success rubrics"). An epic's body holds the goal, the success rubric, the gate from the roadmap, the shipped PRs, the order and any decisions. Durable reasoning does not live in issues: architecture and invariants go in `docs/engineering-notes.md`, investigations in `docs/solutions/`, product decisions in `docs/decisions.md`. An epic that needs more design than its body carries gets a plan in `docs/plans/`, written with `ce-plan` and linked from the epic; the plan holds architecture and contracts, never the step list.

## The shape of a session

1. Read the issue named in the prompt and its comments, then its epic (if any), `AGENTS.md`, this file and `docs/engineering-notes.md`. Search `docs/solutions/` for the area you are touching. Check open PRs and the latest owner comments; if the previous session's PR for this issue is still unmerged, build on its branch rather than redoing its work, and say so in your PR.
2. Set up: `npm install -g npm@11.21.2 && npm install` at the root (the version in `packageManager`).
3. Work on the branch the session was given; if none, `git switch -c <type>/<issue-number>-<slug>` from an up-to-date `main`. Nothing is ever committed on `main`.
4. **Do the issue**, delegating units per `.claude/skills/delegate/SKILL.md`. Commit small, push after every unit, open one draft PR into `main` whose body says `Closes #<n>`.
5. Before the PR leaves draft: `npm run verify` green (and the e2e smoke, once there are screens), a code review run and answered (see "Review").
6. **Hand off** with `.claude/skills/write-handoff/SKILL.md`: comment on the issue with what landed and what was decided, make sure the next issue in the epic's order can be done cold, and tell the owner the prompt for it. If the context allows and the next issue is neither blocked (by yours or anything else) nor the owner's, carry on with it on a new branch and a new PR: one PR closes one issue.
7. **Stop** at an issue assigned to the owner, when a product decision blocks you, or when the same failure survives two honest fixes. Say why on the issue and in the PR.
8. **Devices.** Cloud sessions never run `expo prebuild`, `expo run:*`, Xcode or an emulator. They write the code, the config and a device checklist; the owner installs the build and runs the checklist on real devices. The screen check a session can do itself is the web export driven by Playwright (Chromium is preinstalled; do not run `playwright install` in the sandbox). The web build exists for automated tests only and is never shipped.
9. **EAS builds and updates from a cloud session.** A session on the `verses-and-vinyl` cloud environment can run `eas`: that environment installs `eas-cli`, allows the Expo hosts (`api.expo.dev`, `expo.dev`, `storage.googleapis.com`) and its proxy adds the owner's Expo token to requests to `api.expo.dev`. No variable holds the token, so give the CLI a placeholder: `EXPO_TOKEN=proxy-injected eas <command>` from `app/`. Check first with `EXPO_TOKEN=proxy-injected eas whoami`; if it is refused, the session is on another environment, so skip the build and say so in the PR. Within that:
   - **Two test apps, updated by GitHub Actions, with no step by hand** (owner, 2026-12-11). "Verses & Vinyl" (build profile and channel `main`, the base id `app.versesandvinyl`) and "V&V Preview" (`preview`, `app.versesandvinyl.preview`, orange icon) sit side by side on the owner's devices. `.github/workflows/eas-update.yml` publishes every merge to `main` to the `main` channel, and pushes to PRs from this repository to `preview`, after `verify`. Only a PR that changes `app/`, `domain/`, the root `package.json` or lockfile, or the update tooling publishes; a PR that changes only docs, tests, issue forms or process files does not. Nobody publishes by hand, and nobody pastes a publish prompt on the owner's Mac. The footer of My Songs names the channel and commit each app runs; a long-press checks at once.
   - **After a native change, build first.** An update only reaches builds with the same `fingerprint` runtime version (`app/app.config.ts`), which hashes the native side, the app config (so each variant has its own) and the `package.json` scripts. When a PR changes any of these (a new native dependency or config plugin, `app.json`, `app.config.ts`, a script), the workflow's check fails with "Native change: build … first" until a matching build exists. The check takes the newest finished build of the variant's app id: a cloud build of that profile, or a build sent with `eas upload` (its `fingerprint.hash` is its runtime version). For now the check tests iOS only (`CHECK_PLATFORMS` in the workflow; `docs/decisions.md`, 2026-12-10). Then start `eas build --profile preview --platform all --non-interactive --no-wait` from the PR branch, re-run the failed job once the builds finish, and put the build links in the PR; after merge, `--profile main` the same way from `main`'s merge commit (or ask the owner). JS-only changes need no build. A new iOS extension, App Group or capability needs one interactive iOS build per profile on the owner's Mac first (EAS can't make those credentials without Apple sign-in); check every build's `appIdentifier` and `runtime.version` with `eas build:view <id> --json` before the owner installs it ([solution](../docs/solutions/build-issues/eas-ios-builds-wrong-app-credentials-runtime.md)).
   - **One PR on the preview channel at a time: the preview lock** (owner, 2026-12-05 and 2026-12-11). The workflow's `decide` job keeps it (`.github/scripts/preview-lock-lib.mjs`, tested in `.github/scripts/__tests__/`):
     - The PR with the `on-preview` label holds the preview channel. Each push to that PR publishes again.
     - A push to a PR when no PR holds the channel publishes, and the PR gets `on-preview`.
     - A push to another PR publishes nothing. That PR gets `waiting-for-preview`, and its run is green with the note "PR #<n> holds the preview channel".
     - When the holder is merged or closed, the oldest waiting PR (lowest number) gets `on-preview` and publishes its newest commit. No push and no person is needed.
     - A preview publishes only a PR that has every commit on `main`. If the PR is behind, the run fails with "This PR does not have every commit on main", and the update on the channel stays. Merge `main` into the PR branch and push. The push publishes. This happens to the next waiting PR each time the holder is merged, because the merge changes `main`.
     - To hand the channel on without a merge (for example, the owner stops a test), remove `on-preview` from the holder. The oldest waiting PR publishes. Never add `on-preview` by hand: two holders would publish over each other.
     - Don't push to the holder while the owner tests it, unless it is the fix they asked for: each push replaces the update under test. Keep docs and other commits until the test ends.
     - A session can open and push other PRs while the owner tests the holder. The test stays on its PR branch until the owner says it passes. Then merge it, and the next PR goes to preview.
     - If the holder's publish fails (for example, a native change needs a build), the PR keeps the channel. Make the build, then re-run the failed job.
     - Before you give the owner a hash to test, wait until the publish run on the PR has finished, then confirm on EAS which update is live on the `preview` channel (`EXPO_TOKEN=proxy-injected eas update:list --branch preview --limit 1 --json` from `app/`, or the run's summary). Give that hash, and the test steps with it. A waiting PR has no hash to give yet: tell the owner it waits for the PR on preview.
   - **The preview message comes from the rubric** (#78). After the check above confirms the live hash, send the owner one message in Simplified Technical English with this template. Make one test step for each tier C row that the PR names, with its pass bar. Every step carries its row number. If a change needs a device check that no row covers, add a tier C row to the epic first. If the PR names no tier C row, send the hash with no test list. The handoff comment writes the owner's answers into the epic scorecard: pass, fail, or "not yet" for a step with no answer.

     ```
     Preview ready: PR <n>, <title>. Commit <hash> is live on "V&V Preview".

     Get the update:
     1. Open "V&V Preview".
     2. Long-press the footer of My Songs.
     3. If it shows "New version ready", tap Install.
     4. Make sure the footer shows <hash>.

     Test (rubric rows <Rn, Rm>):
     - [ ] <one action>. Pass: <what you see when it is correct>. (R<n>)
     - [ ] <one action>. Pass: <...>. (R<m>)

     Tick each box that passes. For a step that fails, tell me what you saw.
     ```

     Write each test step as a checkbox (`- [ ]`), so that the owner can tick it off (owner, 2026-12-13). Use checkboxes in the "Test on a device" section of a PR body too.
   - **Publish by hand only when the workflow is down** (owner, 2026-12-09: "Only to preview"; 2026-12-11: automatic). The workflow now finds builds sent with `eas upload` from the owner's Mac, so a local build no longer blocks it. If GitHub Actions can't run at all, a session on the `verses-and-vinyl` environment may publish the preview lock's holder: `EXPO_TOKEN=proxy-injected npm run update:preview -- --platform ios --message "PR #<n>: <title> (<short sha>)"` in `app/`, never a bare `eas update`, and never to `main`. First compare the commit's runtime version with the build the owner runs (`npx expo-updates runtimeversion:resolve`). Put the update group id in the PR.
   - **Production is the owner's.** The owner alone starts `production` builds, `eas submit`, and any change to EAS credentials, secrets or channels. Updates are on only when `APP_VARIANT` is `main` or `preview` (`app/app.config.ts`); every other build, production included, has no update URL, so there is no update channel real users get; turning one on is an owner decision that changes `PRIVACY.md`.
   - Builds spend the owner's EAS quota: one build per platform per PR unless a failed build needs a retry, and never a build just to see whether it works.
   - This is tooling, not the app: the hard line on third-party hosts is about what the app sends, and still holds, with the one exception for test builds under "Hard lines".

### Run contract (minimal owner intervention)

- Sessions run almost automatically. A session picks up the named issue, implements it, reviews the diff, opens the PR and babysits CI to green, without asking for approval along the way. It asks only for a genuinely owner-only decision, and even then it proceeds on a stated default when it can.
- The owner merges a session's PR, then starts the next session with the prompt the last session gave them, which names the next issue. Merging, device checks and owner-only decisions are the only interventions.
- Sessions never wait on a non-blocking owner issue; they note what the owner might look at and move on.
- Owner decisions that are not blocking get a sensible default, recorded on the decisions issue and in `docs/decisions.md`, and the work continues on that default.
- A PR that the owner must test on a device stays open until the owner says that it passes (step 8 of "Verification and success rubrics").
- Never merge, never push to `main`, never create accounts, never add secrets, never start a production build or a store submission. Preview builds and updates follow step 9 of "The shape of a session".

## Delegation

The subscription lasts longer when the expensive model thinks and the cheaper models type. The orchestrator (Opus at high effort or better) keeps design, planning, judgment calls and review; everything that can be specified completely in a brief goes to a delegate. The agent definitions in `.claude/agents/` pin the delegate models; do not raise them to work around a weak brief, sharpen the brief.

| Agent | Model | Use for |
|---|---|---|
| `implementer` | sonnet | One unit of code with its tests: a pure module, a component, a store adapter, a CI workflow. |
| `mechanic` | haiku | Mechanical work with no design judgment: boilerplate docs from a template, data transforms, renames, lint fixes, copying copy from the prototype. |
| `reviewer` | sonnet | A focused review of a diff against the issue, the concept and these rules. |

How to delegate well (`.claude/skills/delegate/SKILL.md` has the brief template):

- **One unit, one owner, disjoint files.** Two delegates never edit the same file. Run independent units in parallel with `isolation: "worktree"` and merge their branches yourself; run a unit that touches `package.json`, the lockfile or `app.json` alone.
- **The brief carries the context.** Delegates start cold. Give them the files they own, the exact contract (types and signatures), the prototype functions to port (by name; the prototype is one file), the tests to write and the command that must pass. Never "see the conversation above".
- **Ask for a short report**, not file contents: files changed, commands run with results, anything they could not do. Then read the diff yourself (`git diff`), not their summary.
- **Escalate, don't loop.** If a delegate fails the same check twice, take the unit back or rewrite the brief; do not send it a third time unchanged.
- Research questions (an Expo API, a cloud-storage quirk, Google OAuth scopes) go to a delegate with web access, and the answer goes into the brief or `docs/solutions/`, not just the conversation.

## Review

Review is where the expensive model earns its cost. After an issue's units are integrated:

1. Run the checks. A red check is fixed before anyone reviews.
2. Do not let a PR grade itself. The reviewer and the `ce-code-review` personas grade by the rules on `main`, not by the copies on the branch. The rule files are: `AGENTS.md`, `CLAUDE.md`, `.github/dev-process.md`, `.github/pull_request_template.md`, `.claude/agents/reviewer.md`, `.claude/skills/`, `docs/verification/`, `docs/engineering-notes.md` and `docs/decisions.md`. If the diff changes one of them, put this line in the brief: "Read the rule files from `main`: run `git fetch origin main`, then `git show origin/main:<path>`." Do not trust `reviewer.md` on the branch: give the reviewer the text of `git show origin/main:.claude/agents/reviewer.md` in the brief. A rule change applies to a PR only after the PR that changes it is merged to `main`.
3. Spawn one `reviewer` (or the `ce-code-review` skill's personas on sonnet) over the diff. Give it the issue, the epic's rubric rows and the diff, not the implementer's reasoning; it returns a verdict for each row as well as its findings. Stop after two review rounds that find no new real problem. For anything touching backup, sign-in or files on disk add a privacy and data-integrity pass; for a UI change, look at the Playwright screenshots yourself.
4. The orchestrator decides which findings are real, fixes or delegates them, and lists the rest with a reason in the PR. A finding worth keeping but not fixing now becomes a `chore` issue.

## Verification and success rubrics

Agents make output cheap. Output has value only when a check proves it. Write the check before the work. Every claim of "done" has evidence that a program, a separate reviewer or the owner can repeat. Start with the largest version of the work that you can check. You can skip steps, but you cannot skip checks. (Owner, 2026-12-05. Sources: the "Loops & Graphs" course; Addy Osmani, "Your Ambition is your Agent's Bottleneck".)

**1. Every epic has a success rubric.** Write it before the first sub-issue starts, in the epic body under "Success rubric":

| # | Criterion (true when the epic is done) | How it is checked | Tier | Pass bar |
|---|---|---|---|---|
| R1 | One observable outcome for the songwriter or the owner | The test, e2e scenario, review or device step that checks it | A, B or C | A number or a yes/no that a second person gets the same way |

- **Tier A:** a program can fail it: a unit, property or e2e test, or a static check, in `npm run verify` or CI.
- **Tier B:** a separate reviewer, or a screenshot against a baseline, compares the work with the rubric. The reviewer is not the worker.
- **Tier C:** the owner on a real device. Use it only for feel, hardware and store behaviour.
- Most rows are tier A, and every row has a pass bar. "It looks right", "no errors" and "the agent says it is done" are not checks.
- The epic's gate issue passes when every row passes.
- To change a rubric, edit the epic and add one line with the date and the reason. A change that lowers a pass bar or removes a row needs the owner.

**2. Every work issue names its rows.** The body says `Rubric: R2, R4`, and the definition of done holds the checks for those rows. When possible, write the tier A check first and see it fail.

**3. The PR shows the evidence.** "How it was tested" has one line for each row the PR touches: the row, the check, the result (a test name and a pass, a screenshot, a review verdict). A row with no evidence says "not verified". The handoff comment on the epic updates its scorecard: each row, pass, not yet, or fail.

**4. Rank the evidence.**
- Strong evidence: a test or typecheck that exits 0, an e2e assertion, a diff that stays inside the issue's files.
- Medium evidence: a screenshot that matches a baseline, a verdict from an independent reviewer who has the rubric.
- Weak evidence: a verdict from a reviewer who has no rubric.
- No evidence: the model says it is confident, or the error log is empty.

**5. The worker never grades its own exam.**
- The `reviewer` gets the rubric rows, the issue and the diff, not the implementer's reasoning, and returns a verdict for each row.
- A PR that deletes, skips or loosens a test, or lowers a pass bar, says why. The orchestrator reviews that change first.
- Never retry, sleep or skip a flaky test. The orchestrator finds the cause. If it cannot, it removes the test and writes the reason in the PR.

**6. Every loop has a stop condition.** A delegate that fails the same check two times goes back to the orchestrator (see "Delegation"). A review loop stops after two rounds that find no new real problem. When an issue grows to more than two times its expected size, the session stops and splits it.

**7. Return only the unit that failed.** Do not return the units that passed. Give the failing check, the evidence and the files in scope (`.claude/skills/delegate/SKILL.md`, "When it comes back").

**8. Sort changes by how hard they are to undo.** Do not use the model's confidence.
- Easy to undo (docs, tests, CI, a change inside one screen): green checks are enough.
- Harder to undo (`domain/` rules, the song format, the backup queue): strong evidence for each rubric row first.
- Hard to undo (anything that can lose a songwriter's words, a native change, a store release, a new host): the PR says so in its first line, and only the owner merges it, after the device check.
- Something the owner tests on a device (a screen, a control, an icon, motion, anything the owner sees or touches): keep the PR open on its branch until the owner says that it passes (owner, 2026-12-10). Publish that branch to V&V Preview, give the owner the commit hash and the test steps, and fix what the owner finds on the same branch. Merge only after the owner's pass. This rule also applies when the owner has given a session permission to merge. Changes with no device test (docs, process, CI, `domain/` logic with full tests) can merge on green checks. [Why](../docs/solutions/workflow-issues/merge-device-tested-work-after-the-owner-passes-it.md).

**9. Add a check for each bug that the checks did not find.** A bug that got past the checks (the owner finds it on a device, or a change is reverted) goes through the Compound Engineering feedback loop (owner, 2026-12-05):
- Its `fix` issue adds a test that fails before the fix.
- After the fix is verified, run the `ce-compound` skill on it. It records the cause, why the checks missed it and the fix in `docs/solutions/` (see "Capture and reuse learnings").
- Add one line to [`docs/verification/checklist.md`](../docs/verification/checklist.md): the trigger in a diff, the check, and a link to the `docs/solutions/` document or the bug.
- Run `ce-compound-refresh` on the checklist and `docs/solutions/` when an epic closes. Remove a line when its cause is gone.

**10. Measure the checks.** The epic scorecard counts escaped bugs (bugs found on a device after merge), reverts, and the days from evidence to decision (PR ready to merge or device check). When escaped bugs or reverts go up, the next issue adds the missing checks before more features. A task that failed because no check or no model could do it goes in `docs/verification/impossible.md` with the brief, the context and the check that failed. Try it again when a new model comes out.

Run `node .github/scripts/epic-scorecard.mjs <epic>` to print the scorecard line for an epic. The script counts each `fix` issue tied to the epic that was opened after its first merge as an escaped bug. It cannot tell a device bug from a CI bug, so read the list (`--json`) before you act on the count.

## Checks

```bash
npm run verify          # root: domain (typecheck, lint, unit tests) + app (typecheck, lint, unit tests, web export)
npm test -w domain      # just the domain's unit tests
```

Run `npm run verify` before every push. Reproduce a failure before fixing it. CI runs the same command on every pull request (`.github/workflows/ci.yml`).

## What belongs in a unit test

The unit runner is node and cannot render a component, on purpose: it keeps rules out of screens. Anything that could be wrong goes in a pure module with a test: chord offsets, line splits and joins, paste, linked sections, Make Unique, arrange, exports, version pruning, sync and merge rules, the backup queue, status text. The song model and its rules live in `domain/`, which may not import React, React Native, Expo or any platform API (lint-enforced) and must run on Hermes. Platform code (file system, cloud storage, sign-in) sits behind small adapters in `app/src/` so the rules around it can be tested with fakes. Screens are checked by the e2e smoke in a real browser and by the owner on devices.

## Hard lines

These are rejected in review no matter who wrote them:

- **AI outside the opt-in song helper** (epic #59) **and the opt-in music helper** (epic #168). No AI unless the songwriter turns on a helper. The song helper sends data only to the provider picked in Settings: Anthropic (the default) or OpenRouter (epic #162). Song demos (the music helper) send data only to OpenRouter for Google Lyria (`docs/decisions.md`, 2026-12-16), or to Google's Gemini API, to the songwriter's own Suno account (epic #266, 2027-01-01), and later to ElevenLabs for stems (2026-12-14). Each helper is off by default and invisible when off: no AI button, no AI screen, no model call. The key or sign-in is the songwriter's own, kept in the device keychain. Any other AI is rejected.
- **A server of ours**, or any feature that needs one. Backup, sync and sharing work through the songwriter's own iCloud Drive or Google Drive.
- **Any request to a host other than these.** Apple and Google: the songwriter's own iCloud and Google Drive/Docs, through their official APIs, signed in as the songwriter. Anthropic (`api.anthropic.com`) or OpenRouter (`openrouter.ai`): only the one picked in Settings, and only as the song helper rule above says. Song demos (epic #168): OpenRouter (`openrouter.ai`, for Google Lyria), or Google's Gemini API (`generativelanguage.googleapis.com`, not used yet), only with Song demos on, off by default and invisible when off, with the songwriter's own key, and only when the songwriter taps Make demo and confirms the cost (`docs/decisions.md`, 2026-12-14 and 2026-12-16). With Song demos on and Suno connected, the app talks to Suno (`api.suno.com`, `studio-api-prod.suno.com`, and the file hosts of `suno.com` and `suno.ai`), signed in as the songwriter, and sends a song only when the songwriter taps Make demo and confirms the cost (epic #266; `docs/decisions.md`, 2027-01-01). Never an unofficial Suno API. That rules out analytics, crash reporters, remote config, ad SDKs, fonts or scripts from a CDN, cookies, device IDs and fingerprinting. One exception, for test builds only (owner, 2026-12-01): `main` and `preview` builds (2026-12-02) ask Expo's update service (`u.expo.dev`) for over-the-air updates. Production builds have updates off and never contact it (`docs/decisions.md`).
- **Broader cloud access than needed.** Backup uses the hidden app folder by default (Google scope `drive.appdata`); Google Docs export asks only for files the app creates (`drive.file`). Never a full-Drive scope.
- **A secret in the repo.** OAuth client ids for installed apps are public by design and may live in `app.json`; anything secret lives in EAS secrets or GitHub Actions secrets, and the repo has `app/.env.example` at most.
- **Losing a songwriter's words.** Saves are local first and crash-safe; a conflict keeps the other copy as a version; a delete leaves a tombstone. A change that can drop data without a test proving it doesn't is rejected.
- **A new dependency** without a sentence in the PR saying why it is needed and what native code it adds. Prefer the platform and the Expo SDK.
- **Custom native code** (a local Expo module, edits to generated `ios/` or `android/`) without an owner decision. Config plugins and community modules that a spike chose are fine. Native folders are generated and never committed.

## Expo moves fast

Expo ships breaking changes every SDK. Before writing code against an Expo or React Native API, read the major version in `app/package.json` and check `https://docs.expo.dev/versions/v<major>.0.0/` (or `https://docs.expo.dev/llms.txt`). Install packages with `npx expo install <pkg>` from `app/`, never a bare `npm install`, so versions match the SDK. In a cloud session the Expo API host may be blocked; use `EXPO_OFFLINE=1 npx expo install <pkg>`, which resolves the same versions from the SDK's bundled list (`docs/solutions/build-issues/expo-install-offline-in-cloud-sessions.md`).

## Capture and reuse learnings (Compound Engineering)

Before changing an area, read its entry in `docs/engineering-notes.md` and search `docs/solutions/` by module, symptom and tags. Read matching documents before repeating an investigation.

After a problem is solved and verified, use the `ce-compound` skill to judge whether it deserves a learning. Capture reasoning that is not recoverable from the code, tests or existing docs and whose loss would cause a repeat, real risk or a long rediscovery. Effort and diff size alone do not qualify. If nothing qualifies, write nothing and say so in the PR.

For each qualifying learning:

1. **One solved problem per document**, in `docs/solutions/<category>/<descriptive-name>.md` with YAML `title`, `module`, `date`, `problem_type`, `component`, `severity`, `tags` (bugs also `symptoms`, `root_cause`, `resolution_type`). Update an existing document that covers the same problem rather than adding a competing one.
2. **Preserve the investigation:** symptom, what failed and why, the cause, the verified fix, how to prevent it. Cite files and tests.
3. **Make it findable:** add a row to `docs/solutions/README.md` and, where useful, a link from the engineering notes topic.

Spikes always write one: the options tried, the numbers, and why the decision went the way it did.

Use `ce-compound-refresh` to audit old learnings for drift. Agents without skills read the installed `ce-compound/SKILL.md` and follow it.

Document responsibilities stay small: engineering notes hold the current architecture and invariants; solutions hold durable investigations; `docs/decisions.md` holds product decisions and their reasons; issues hold scope, order and definitions of done; PRs hold delivery evidence. Never append a diary of completed work to the engineering notes.

## Commits and PRs

- Conventional commits (`feat(editor): …`, `fix(backup): …`, `docs: …`, `ci: …`, `chore: …`), small and focused, each leaving verify green. The type matches the issue's type where one exists.
- PR titles in the same style. The PR body follows `.github/pull_request_template.md`: `Closes #<n>`, what changed, how it was verified (commands and results, screenshots for UI, the owner's device results where the issue asks for them), what was delegated, review findings and their disposition, open questions.
- UI copy comes from the prototype verbatim where the prototype has it. New copy matches its voice: short, warm, plain, US spelling.
